# Ààlà supplier policy

A 5 XLM spending cap still lets a worker send 3 XLM to a different vendor. This Soroban contract makes the owner's choice of recipient part of the worker's authorization on Stellar.

## How the rule works

Install this contract and OpenZeppelin's spending limit on the **same** smart-account rule. The account authenticates the worker and requires every policy on that rule to pass. A failed call rolls back the whole authorization, including any spending recorded earlier in the call.

- Scope the rule to the network's native XLM asset contract, with one external worker signer and a finite expiry ledger. Use an Ed25519 verifier for the worker.
- Pass the supplier's Stellar account (`G…`) as a single Soroban `Address` in this policy's entry in the installation map. There is no constructor. Use the separate spending policy's parameters to set the amount and window.
- The account must authorize `install`, `enforce` and `uninstall`. The policy stores the supplier and original worker under the pair of smart account and rule ID. It accepts only `transfer(smart_account, supplier, positive_i128)` on native XLM, up to and including the expiry ledger.
- Read the installed destination with `get_supplier(context_rule_id: u32, smart_account: Address) -> Address`. Revoke the rule and create a fresh one to change suppliers. Expired rules can still be removed.

The policy checks an address. The owner must verify who controls it. It excludes the worker's own signing key as a supplier, but cannot identify additional accounts controlled by that worker. Other smart-account rules remain independent. The contract is a Testnet prototype and has not been audited.

## How to run

From this directory, with Rust and Stellar CLI installed, run the following commands. No wallet or credentials are needed.

```sh
rustup target add wasm32v1-none
cargo test --locked
stellar contract build --locked
sha256sum target/wasm32v1-none/release/aala_supplier.wasm
```

The [Testnet deployment record](testnet.json) contains the contract ID, transaction references and deployed Wasm hash. The build used Rust 1.100.1 and Stellar CLI 26.1.0. Compiler and CLI versions can affect the hash. The locked dependencies include Soroban SDK 28.0.0 and OpenZeppelin `stellar-accounts` 0.8.0.

The [tests](src/test.rs) cover recipient substitution, account and rule isolation, malformed transfers, authorization, signer changes, expiry and revocation. A local harness calls both policies through OpenZeppelin's client after the authentication step. It tests rollback and cumulative spending without submitting payments.

## Check or repeat the deployment

From the repository root, after `npm ci`, use `npm run verify:supplier` for a read-only live check. After building the contract, `npm run verify:supplier -- --local` compares the local Wasm to the deployed bytes.

A new deployment is optional. The app already uses the published Testnet contract. To create a separate instance, run `node scripts/deploy-supplier.mjs` from the project root after building. It uses a throwaway Friendbot account, submits a Wasm upload and a contract creation on Testnet, and prints the resulting public deployment record. Set `VITE_SUPPLIER_POLICY_ADDRESS` in `.env.local` to that contract ID before starting Vite. This affects the live workspace only. The archived evidence and verification script refer to the original deployment.

## Errors

| Code | Meaning                                                    |
| ---- | ---------------------------------------------------------- |
| 4101 | The destination differs from the approved supplier.        |
| 4102 | Wrong asset, function, arguments, source or amount.        |
| 4103 | Incorrect rule scope, expiry or worker configuration.      |
| 4104 | Supplier is ineligible or matches the worker's public key. |
| 4105 | This account and rule already have an approval.            |
| 4106 | No approval exists for this account and rule.              |
| 4107 | Authenticated signers do not match the original worker.    |
| 3221 | OpenZeppelin's spending limit would be exceeded.           |
