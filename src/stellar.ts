import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  StrKey,
  TransactionBuilder,
  Operation,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';
import {
  Ed25519Signer,
  IndexedDBStorage,
  KNOWN_AUTH_DIGEST_SCHEMES,
  LEDGERS_PER_HOUR,
  SmartAccountKit,
  buildDirectTokenTransfer,
  createCallContractContext,
  createEd25519Signer,
  createSpendingLimitParams,
  decodeContractError,
  signAuthEntryWithSigners,
  stroopsToXlm,
  tokenAmountToRawUnits,
  validateContextRuleName,
  type ContextRule,
  type SpendingLimitData,
  type TransactionResult,
} from 'smart-account-kit';
import { Client } from 'smart-account-kit-bindings';
import { limitDiagnostic } from './diagnostics';

const env = import.meta.env;
const rpcUrl = env.VITE_RPC_URL || 'https://soroban-testnet.stellar.org';
const networkPassphrase = Networks.TESTNET;
export const nativeToken = Asset.native().contractId(networkPassphrase);
const accountWasmHash =
  env.VITE_ACCOUNT_WASM_HASH || 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1';
const webauthnVerifierAddress =
  env.VITE_WEBAUTHN_VERIFIER_ADDRESS || 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F';
const ed25519VerifierAddress =
  env.VITE_ED25519_VERIFIER_ADDRESS || 'CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4';
export const spendingPolicy =
  env.VITE_SPENDING_LIMIT_POLICY_ADDRESS ||
  'CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5';
export const server = new rpc.Server(rpcUrl, { timeout: 20_000 });
const txOptions = { rpc: server, networkPassphrase, timeoutInSeconds: 30 };

export interface LiveRule {
  id: number;
  name: string;
  budget: number;
  spent: number;
  worker: string;
  validUntil: number;
  ledger: number;
  expired: boolean;
  canSign: boolean;
}

interface JobInput {
  name: string;
  budget: number;
  durationMinutes: number;
  worker?: string;
}

export class BudgetExceededError extends Error {
  constructor(
    readonly ledger: number,
    readonly diagnostic: string,
  ) {
    super(
      'The spending policy rejected this amount during signed simulation. No payment was submitted.',
    );
    this.name = 'BudgetExceededError';
  }
}

/** A receipt may exist even if the RPC lost the response. Never automatically resubmit. */
export class ReceiptError extends Error {
  constructor(
    message: string,
    readonly hash: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = 'ReceiptError';
  }
}

function confirmedHash(result?: TransactionResult): string {
  if (!result) throw new Error('Stellar returned no submission result.');
  if (result.success) return result.hash;
  if (result.hash) throw new ReceiptError(result.error.message, result.hash, result.error);
  throw result.error;
}

async function fundClassic(address: string): Promise<void> {
  const response = await fetch(`https://friendbot.stellar.org?addr=${address}`, {
    signal: AbortSignal.timeout(30_000),
  });
  // The faucet may have funded a prior request before a timeout. Confirm on RPC.
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      await server.getAccount(address);
      return;
    } catch {
      if (!response.ok)
        throw new Error(`Testnet faucet unavailable (HTTP ${response.status}). Try again shortly.`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error(
    'The funded Testnet account is still missing from Stellar RPC. Try again shortly.',
  );
}

function workerAddress(rule: ContextRule): string | null {
  const signer = rule.signers[0];
  if (
    rule.context_type.tag !== 'CallContract' ||
    rule.context_type.values[0] !== nativeToken ||
    rule.policies.length !== 1 ||
    rule.policies[0] !== spendingPolicy ||
    rule.signers.length !== 1 ||
    signer.tag !== 'External' ||
    signer.values[0] !== ed25519VerifierAddress ||
    signer.values[1].length !== 32 ||
    rule.valid_until == null
  )
    return null;
  return StrKey.encodeEd25519PublicKey(signer.values[1]);
}

async function accountInstance(owner: string) {
  const instance = await server.getContractInstance(owner);
  const code = instance.executable;
  if (
    code.type !== 'contractExecutableWasm' ||
    xdr.encodeBytes(code.wasmHash.toBytes(), 'hex') !== accountWasmHash
  ) {
    throw new Error('This contract does not run the expected SiteSpend smart account code.');
  }
  return instance;
}

async function getRule(owner: string, id: number): Promise<ContextRule | null> {
  const account = new Client({ contractId: owner, rpcUrl, networkPassphrase, server });
  const tx = await account.get_context_rule({ context_rule_id: id });
  if (tx.simulation && rpc.Api.isSimulationError(tx.simulation)) {
    const error = decodeContractError(tx.simulation.error);
    if (error?.contractCode === 3000) return null;
    throw error ?? new Error('Stellar could not read the job rule.');
  }
  return tx.result;
}

// In stellar-accounts v0.8.0, Count decreases after removal but NextId never does.
// Start with the newest ID and avoid probing gaps once all existing rules are seen.
async function discover(owner: string, worker?: string): Promise<ContextRule | null> {
  const { storage } = await accountInstance(owner);
  function counter(name: string): number {
    const key = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(name)]).toXdr('base64');
    const entry = storage?.find((item) => item.key.toXdr('base64') === key);
    if (entry?.val.type !== 'scvU32')
      throw new Error('This account has no readable rule registry.');
    return entry.val.u32;
  }
  const nextId = counter('NextId');
  let remaining = counter('Count') - 1; // The owner's passkey is rule zero.
  for (let id = nextId - 1; id > 0 && remaining > 0; id--) {
    if (nextId - id > 32) throw new Error('Enter the specific job rule ID for this account.');
    const rule = await getRule(owner, id);
    if (!rule) continue;
    remaining--;
    const address = workerAddress(rule);
    if (address && (!worker || address === worker)) return rule;
  }
  return null;
}

// Both devices can inspect a policy without establishing an owner session.
async function readPolicy(owner: string, id: number) {
  const read = new TransactionBuilder(
    new Account('GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF', '0'),
    {
      fee: BASE_FEE,
      networkPassphrase,
    },
  )
    .addOperation(
      new Contract(spendingPolicy).call(
        'get_spending_limit_data',
        xdr.ScVal.scvU32(id),
        Address.fromString(owner).toScVal(),
      ),
    )
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(read);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) {
    throw new Error('Could not read the Stellar spending policy. Refresh to try again.');
  }
  const data: SpendingLimitData = scValToNative(sim.result.retval);
  if (
    typeof data?.spending_limit !== 'bigint' ||
    typeof data.cached_total_spent !== 'bigint' ||
    data.spending_limit <= 0n ||
    data.spending_limit > BigInt(Number.MAX_SAFE_INTEGER) ||
    data.cached_total_spent < 0n ||
    !Number.isInteger(data.period_ledgers) ||
    data.period_ledgers < 1
  ) {
    throw new Error('The spending policy returned an unsupported balance format.');
  }
  return { data, ledger: sim.latestLedger };
}

function checkTransferAuth(
  entry: xdr.SorobanAuthorizationEntry,
  func: xdr.HostFunction,
  owner: string,
) {
  const { credentials, rootInvocation } = entry;
  const address =
    credentials.type === 'sorobanCredentialsAddress'
      ? credentials.address
      : credentials.type === 'sorobanCredentialsAddressV2'
        ? credentials.addressV2
        : null;
  const call = rootInvocation.function;
  if (
    !address ||
    Address.fromScAddress(address.address).toString() !== owner ||
    rootInvocation.subInvocations.length !== 0 ||
    call.type !== 'sorobanAuthorizedFunctionTypeContractFn' ||
    func.type !== 'hostFunctionTypeInvokeContract' ||
    call.contractFn.toXdr('base64') !== func.invokeContract.toXdr('base64')
  ) {
    throw new Error('The requested signature did not match this payment.');
  }
}

export class StellarSession {
  // The public demo relayer restricts origins. A temporary faucet-funded account
  // pays RPC fees and deploys wallets. It never receives authority over the job.
  private readonly feePayer = Keypair.random();
  private feeReady = false;
  private readonly kit: SmartAccountKit;
  private worker?: Ed25519Signer;
  private joinedOwner?: string;
  private ruleId?: number;

  constructor() {
    if (
      (env.VITE_NETWORK_PASSPHRASE && env.VITE_NETWORK_PASSPHRASE !== networkPassphrase) ||
      (env.VITE_NATIVE_TOKEN_CONTRACT && env.VITE_NATIVE_TOKEN_CONTRACT !== nativeToken)
    ) {
      throw new Error('SiteSpend supports native XLM on Stellar Testnet only.');
    }
    this.kit = new SmartAccountKit({
      rpcUrl,
      networkPassphrase,
      accountWasmHash,
      webauthnVerifierAddress,
      ed25519VerifierAddress,
      deployerSecret: this.feePayer.secret(),
      rpName: 'SiteSpend',
      storage: new IndexedDBStorage(),
      indexerUrl: false,
    });
  }

  private async ensureFees() {
    if (this.feeReady) return;
    await fundClassic(this.feePayer.publicKey());
    this.feeReady = true;
  }

  private account(ownerOnly = false): string {
    if (!ownerOnly && this.joinedOwner) return this.joinedOwner;
    if (this.joinedOwner || !this.kit.contractId)
      throw new Error('Connect the owner passkey first.');
    return this.kit.contractId;
  }

  async restore(): Promise<string | null> {
    const session = await this.kit.connectWallet();
    return session?.contractId ?? null;
  }

  async createOwner() {
    if (!window.isSecureContext || !window.PublicKeyCredential) {
      throw new Error('Open SiteSpend on HTTPS or localhost with a passkey enabled browser.');
    }
    await this.ensureFees();
    const created = await this.kit.createWallet('SiteSpend', 'Job owner', {
      autoSubmit: true,
      autoFund: true,
      nativeTokenContract: nativeToken,
      authenticatorSelection: { residentKey: 'required' },
    });
    const hash = confirmedHash(created.submitResult);
    this.joinedOwner = undefined;
    this.ruleId = undefined;
    return {
      address: created.contractId,
      hash,
      fundingHash: created.fundResult?.success ? created.fundResult.hash : undefined,
      fundingError: created.fundResult?.success
        ? undefined
        : 'The account was created, but funding was not confirmed. Check the balance before funding again.',
    };
  }

  async connectOwner(): Promise<string> {
    const session = await this.kit.connectWallet({ fresh: true });
    if (!session) throw new Error('No matching owner passkey was found on this browser.');
    this.joinedOwner = undefined;
    this.ruleId = undefined;
    return session.contractId;
  }

  async disconnect(): Promise<void> {
    if (!this.joinedOwner && this.kit.contractId) await this.kit.disconnect();
    this.worker = undefined;
    this.joinedOwner = undefined;
    this.ruleId = undefined;
  }

  async balance(): Promise<number> {
    const { balanceEntry } = await server.getAssetBalance(
      this.account(),
      Asset.native(),
      networkPassphrase,
    );
    return stroopsToXlm(BigInt(balanceEntry?.amount ?? '0'));
  }

  async fund() {
    this.account(true);
    return { hash: confirmedHash(await this.kit.fundWallet(nativeToken)) };
  }

  async createWorker(): Promise<string> {
    this.worker ??= new Ed25519Signer(Keypair.random(), ed25519VerifierAddress);
    return this.worker.address;
  }

  async createRecipient(): Promise<string> {
    const address = Keypair.random().publicKey();
    await fundClassic(address);
    return address;
  }

  private async snapshot(owner: string, rule: ContextRule): Promise<LiveRule> {
    const worker = workerAddress(rule);
    const validUntil = rule.valid_until;
    if (!worker || validUntil == null)
      throw new Error('The job no longer has the required Stellar protections.');
    const { data, ledger } = await readPolicy(owner, rule.id);
    if (validUntil - ledger >= data.period_ledgers) {
      throw new Error('This spending policy can reset before the job ends.');
    }
    return {
      id: rule.id,
      name: rule.name,
      worker,
      ledger,
      validUntil,
      budget: stroopsToXlm(data.spending_limit),
      spent: stroopsToXlm(data.cached_total_spent),
      expired: validUntil < ledger,
      canSign: worker === this.worker?.address,
    };
  }

  async join(ownerContract: string, ruleId?: number): Promise<LiveRule> {
    const owner = ownerContract.trim();
    if (!this.worker) throw new Error('Create a worker key on this device first.');
    if (!StrKey.isValidContract(owner))
      throw new Error('Enter the owner’s Stellar contract address starting with C.');
    if (ruleId !== undefined) {
      if (!Number.isInteger(ruleId) || ruleId < 1 || ruleId > 0xffffffff)
        throw new Error('Enter a valid job rule ID.');
      await accountInstance(owner);
    }
    const rule =
      ruleId === undefined
        ? await discover(owner, this.worker.address)
        : await getRule(owner, ruleId);
    if (!rule || workerAddress(rule) !== this.worker.address) {
      throw new Error('No matching job found. Check that the owner activated this worker key.');
    }
    const live = await this.snapshot(owner, rule);
    if (live.expired) throw new Error('This job has expired. Request a new job from the owner.');
    this.joinedOwner = owner;
    this.ruleId = live.id;
    return live;
  }

  async refresh(): Promise<LiveRule | null> {
    const owner = this.account();
    let rule = this.ruleId === undefined ? null : await getRule(owner, this.ruleId);
    // An owner may have issued a replacement from another tab. A worker must
    // never switch to a different job without an explicit join.
    if (!rule && !this.joinedOwner) rule = await discover(owner);
    if (!rule) return null;
    let live = await this.snapshot(owner, rule);
    // Expired rules can still be read. Check for a newer job issued in another
    // owner tab even if the original rule has not been removed.
    if (!this.joinedOwner && live.expired) {
      const latest = await discover(owner);
      if (latest && latest.id > live.id) live = await this.snapshot(owner, latest);
    }
    this.ruleId = live.id;
    return live;
  }

  async activate(input: JobInput) {
    const owner = this.account(true);
    const worker = input.worker?.trim() || this.worker?.address;
    const name = input.name.trim();
    validateContextRuleName(name);
    if (!worker || !StrKey.isValidEd25519PublicKey(worker))
      throw new Error('Enter a valid Stellar worker public key.');
    if (
      !Number.isInteger(input.durationMinutes) ||
      input.durationMinutes < 1 ||
      input.durationMinutes > 1440
    ) {
      throw new Error('Choose a window from 1 to 1,440 minutes.');
    }
    const budget = tokenAmountToRawUnits(input.budget, 7);
    const [existing, balance] = await Promise.all([discover(owner), this.balance()]);
    if (
      existing &&
      existing.valid_until != null &&
      existing.valid_until >= (await server.getLatestLedger()).sequence
    ) {
      throw new Error(
        'This account has an active job. Refresh and revoke it before creating another.',
      );
    }
    if (input.budget > balance)
      throw new Error('The budget exceeds the account balance. Fund the account first.');
    await this.ensureFees();
    const { sequence } = await server.getLatestLedger();
    const window = Math.ceil((input.durationMinutes * LEDGERS_PER_HOUR) / 60);
    // valid_until is inclusive. Keep even the first purchase in the rolling
    // spending history for the entire lifetime of this job.
    const validUntil = sequence + window;
    const params = this.kit.convertPolicyParams(
      'spending_limit',
      createSpendingLimitParams(budget, window + 1),
    );
    const signer = createEd25519Signer(
      ed25519VerifierAddress,
      StrKey.decodeEd25519PublicKey(worker),
    );
    const tx = await this.kit.rules.add(
      createCallContractContext(nativeToken),
      name,
      [signer],
      new Map([[spendingPolicy, params]]),
      validUntil,
    );
    const proposedId = tx.result.id;
    const hash = confirmedHash(
      await this.kit.signAndSubmitAdmin(tx, { resolveContextRuleIds: () => [0] }),
    );
    try {
      const rule = await getRule(owner, proposedId);
      if (
        !rule ||
        rule.name !== name ||
        workerAddress(rule) !== worker ||
        rule.valid_until !== validUntil
      ) {
        throw new Error('Rule details changed during authorization.');
      }
      const live = await this.snapshot(owner, rule);
      if (live.budget !== input.budget)
        throw new Error('The budget on Stellar differs from the requested budget.');
      this.ruleId = rule.id;
      return { rule: live, hash };
    } catch (error) {
      this.ruleId = undefined;
      throw new ReceiptError(
        'The rule transaction settled. Refresh to read the job before trying again.',
        hash,
        error,
      );
    }
  }

  async revoke(id: number) {
    this.account(true);
    if (!id || id !== this.ruleId) throw new Error('Refresh the job before revoking access.');
    await this.ensureFees();
    const tx = await this.kit.rules.remove(id);
    const hash = confirmedHash(
      await this.kit.signAndSubmitAdmin(tx, { resolveContextRuleIds: () => [0] }),
    );
    this.ruleId = undefined;
    this.worker = undefined;
    return { hash };
  }

  async transfer(ruleId: number, recipient: string, amount: number, simulationOnly = false) {
    const owner = this.account();
    const worker = this.worker;
    if (!worker || !ruleId || this.ruleId !== ruleId)
      throw new Error('Join the job with its worker key first.');
    const destination = recipient.trim();
    if (!StrKey.isValidEd25519PublicKey(destination))
      throw new Error('Enter a valid Stellar recipient address starting with G.');
    const raw = tokenAmountToRawUnits(amount, 7);
    await this.ensureFees();
    const [live, source] = await Promise.all([
      this.refresh(),
      server.getAccount(this.feePayer.publicKey()),
    ]);
    if (!live || live.id !== ruleId || live.expired || !live.canSign) {
      throw new Error('This worker no longer has active access to the job.');
    }
    await accountInstance(owner);
    const transfer = await buildDirectTokenTransfer(
      txOptions,
      nativeToken,
      owner,
      destination,
      raw,
    );
    const operation = transfer.built?.operations[0];
    if (operation?.type !== 'invokeHostFunction' || operation.auth?.length !== 1) {
      throw new Error('The payment did not produce a single authorization request.');
    }
    const entry = operation.auth[0];
    checkTransferAuth(entry, operation.func, owner);
    const signed = await signAuthEntryWithSigners(entry, [worker], {
      networkPassphrase,
      contextRuleIds: [live.id],
      authDigestScheme: KNOWN_AUTH_DIGEST_SCHEMES[accountWasmHash],
      expiration: Math.min(live.validUntil, live.ledger + 60),
    });
    // A rejected signed simulation proves the contract enforced the cap. A
    // faucet failure, timeout or unrelated contract failure proves nothing.
    const proposed = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase })
      .addOperation(Operation.invokeHostFunction({ func: operation.func, auth: [signed] }))
      .setTimeout(txOptions.timeoutInSeconds)
      .build();
    const simulation = await server.simulateTransaction(proposed);
    if (rpc.Api.isSimulationError(simulation)) {
      const denial = limitDiagnostic(simulation.events, spendingPolicy);
      if (denial) throw new BudgetExceededError(simulation.latestLedger, denial.toXdr('base64'));
      throw (
        decodeContractError(simulation.error) ??
        new Error(
          'Stellar could not authorize this payment. Refresh the job before retrying. ' +
            simulation.error,
        )
      );
    }
    if (simulationOnly) {
      throw new Error(
        'Stellar allowed the simulated payment. Nothing was submitted. Refresh the job to review its limits.',
      );
    }
    const tx = rpc
      .assembleTransaction(
        TransactionBuilder.fromXdr(proposed.toXdr(), networkPassphrase),
        simulation,
      )
      .build();
    tx.sign(this.feePayer);
    const hash = xdr.encodeBytes(tx.hash(), 'hex');
    let settledAt: number;
    try {
      const sent = await server.sendTransaction(tx);
      if (sent.status === 'ERROR' || sent.status === 'TRY_AGAIN_LATER') {
        throw new ReceiptError(
          'Stellar did not accept the payment. Refresh the job before retrying.',
          hash,
        );
      }
      const receipt = await server.pollTransaction(hash, { attempts: 10 });
      if (receipt.status === 'FAILED')
        throw new ReceiptError('This payment failed on Stellar Testnet.', hash);
      if (receipt.status !== 'SUCCESS') throw new Error('Confirmation timed out.');
      settledAt = Number(receipt.createdAt) * 1000;
    } catch (error) {
      if (error instanceof ReceiptError) throw error;
      throw new ReceiptError(
        'Payment status is unknown. Check this transaction before retrying.',
        hash,
        error,
      );
    }
    try {
      const updated = await this.refresh();
      return {
        hash,
        settledAt,
        rule: updated?.id === ruleId ? updated : null,
        refreshError: undefined,
      };
    } catch {
      return {
        hash,
        settledAt,
        rule: null,
        refreshError: 'Payment confirmed. Refresh to load the new balance.',
      };
    }
  }
}
