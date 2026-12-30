# Ààlà — Spending limits for field workers

**Choose who a worker can pay, how much they can spend and when access ends.** The worker signs with their own key. Your business pays the approved supplier directly, and unused money stays in your account.

[Try the demo](https://site-spend-three.vercel.app/) · [Check the Stellar receipts](https://site-spend-three.vercel.app/#proof) · [Read the supplier contract](contracts/supplier/src/lib.rs) · [Watch the original video](https://youtu.be/26v5uTeDr4c) · [GitHub Pages mirror](https://code-kaybee.github.io/SiteSpend/)

## Three attempts, one payment

[Ààlà](https://www.yorubadeck.com/dictionary/%C3%A0%C3%A0l%C3%A0) means “limit” or “boundary” in Yorùbá. A pipe bursts at Yaba Heights in Lagos. Tunde needs fittings, but the contractor is across town. She uses her passkey to approve **one supplier, 5 XLM and about an hour**. A spending cap alone would still let Tunde send the money elsewhere.

On 30 December 2026, we tested three 3 XLM purchases in separate owner and worker browsers on Stellar Testnet.

| Attempt                     | Result                                                                                                                                                                  | Budget left |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Pay a different supplier    | [Ààlà’s Soroban policy rejected the destination](docs/supplier-run/supplier-blocked.png) with error `4101`.                                                             | 5 XLM       |
| Pay the approved supplier   | [The worker’s transfer settled](https://stellar.expert/explorer/testnet/tx/27c702c2c88bc73ffa2494da9ba7a867cd7fd32fd086b706fde13fb472013650) from the business account. | 2 XLM       |
| Pay the same supplier again | [OpenZeppelin’s spending policy blocked the purchase](docs/supplier-run/blocked.png) with error `3221`. Total spending would have reached 6 XLM.                        | 2 XLM       |

Both refusals happened during signed simulation. Neither attempt was submitted. The owner [revoked access](https://stellar.expert/explorer/testnet/tx/af33bf8d94ae82c9ce9e527e83db4a28b7f9db60f0576832c75fd8876037f4b8), and both browsers showed the job had ended.

[Inspect the five transactions and both diagnostics](docs/TESTNET.md) · [Download the final report (PDF)](public/Aala-supplier-report.pdf) · [See the mobile proof view](docs/supplier-run/proof.png)

![Ààlà in demo mode with Tunde’s 5 XLM job and Yaba Plumbing Supply as the only approved supplier](public/overview.png)

Built for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) · [Read the launch post on X](https://x.com/scholars_six/status/2137592410750546225)

## How to run

Use Node.js 22.12 or later and npm. The app uses public Testnet defaults, including the deployed supplier policy. No environment file, API keys, Rust installation or wallet is required for the simulation.

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) or the local URL printed by Vite.

| Mode                                              | What to try                                                                                                                                                                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Demo mode](http://localhost:5173/)               | Choose **Try other supplier** → **Check supplier**, then **Make payment** → **Simulate payment**, then **Try over limit** → **Check spending limit**. Revoke access and open **Job report**. This replays the 5 XLM scenario locally with sample suppliers. |
| [Testnet proof](http://localhost:5173/#proof)     | Choose **Check receipts on Stellar** to compare each saved hash, ledger and success status with Stellar RPC. No wallet needed. Saved envelopes support offline hash checks when network history expires. Only the network can confirm settlement.           |
| [Stellar Testnet](http://localhost:5173/#testnet) | Use separate owner and worker keys with free Testnet XLM. This path needs internet access, a passkey and a working Testnet faucet. It publishes transactions.                                                                                               |

The [55-second video](https://youtu.be/26v5uTeDr4c) and [backup MP4](https://code-kaybee.github.io/SiteSpend/Aala-demo.mp4?v=2) show the [original spending-limit run](docs/run/) on 27 December. The supplier restriction was added afterwards. The live app and [latest receipts](docs/supplier-run/) cover both policies.

## Run a fresh two-session demo

1. On **Stellar Testnet**, choose **Create owner passkey**. Use localhost or HTTPS in a passkey-enabled browser. Friendbot supplies free Testnet XLM.
2. Choose **New job** → **Worker phone**. On localhost, choose **Open worker tab**. On a shared HTTPS deployment, scan the invitation on a second device.
3. Copy the worker’s **public** key to the owner form. Check it with the worker. Enter a funded supplier’s Testnet address or choose **Create Testnet supplier** for a throwaway account. Confirm the destination, set a 5 XLM limit and choose **Authorize with passkey**. Use sample data because the job name and addresses are public.
4. In the worker tab, choose **Find job**. Keep this tab open so the worker keeps their temporary key. Choose **Try other supplier** → **Check supplier**. Verify that 5 XLM remains.
5. Choose **Make payment** → **Send Testnet XLM** for 3 XLM. Then choose **Try over limit** → **Check spending limit**. Export the worker report to retain the two signed simulation diagnostics.
6. On the owner page, refresh from Stellar, review the transfer and **Revoke access**. Export the final report as JSON or print it to PDF. Refresh the worker page to see access end.

For a single-browser rehearsal choose **This tab** at setup. The owner passkey and temporary worker signer still have separate roles.

## Who would use this first?

The first customer we want to test with is a small Lagos contractor who sends a crew member to buy materials while the owner is off site. A cash advance leaves change to collect. Paying out of pocket leaves the worker waiting for reimbursement. Ààlà gives the worker permission to spend up to a limit and lets the contractor see each settled transfer.

A [2017 study of Lagos construction projects](https://www.richtmann.org/journal/index.php/mjss/article/view/9958) ranked poor procurement third among the causes of delay it examined. That gives context for the problem. We still need to test whether the payment step is the bottleneck and whether suppliers would accept a Stellar payment.

Our [pilot guide and blank interview sheet](docs/PILOT.md) explain how to compare a recent supply run with a simulated task. Record the time from request to payment, the amount the worker advanced and any change left to reconcile. Ask the supplier which asset they would actually accept and the contractor which purchases require a receipt or an approved vendor.

## Why Stellar

[Stellar Hacks Full Orbit](https://www.risein.com/programs/stellar-hacks-full-orbit) highlights delegated authorization and the Smart Account Kit. Ààlà uses these capabilities to give a person on an errand limited authority over one business account. The worker can complete a purchase while the owner is offline.

- **Owner control.** [Smart Account Kit](https://github.com/stellar/smart-account-kit) creates the account and submits owner-approved changes to its rules. A temporary fee account pays network fees.
- **Approved supplier.** Our [Rust policy](contracts/supplier/) runs on the same worker rule as the spending limit. It permits a positive, direct native XLM transfer from this smart account to the one approved address. The worker cannot redirect funds by changing the browser.
- **Cumulative limit.** The worker’s signer is scoped to the native XLM contract. An [OpenZeppelin spending policy](https://docs.openzeppelin.com/stellar-contracts/accounts/policies) counts transfers across the entire job window. A ledger cutoff ends access even if the owner leaves the app.
- **Independent receipts.** The owner reads Stellar events and matches the rule, sender, recipient and amount against the native token transfer. The worker’s local purchase notes stay in the worker’s browser.
- **A specific reason for failure.** Ààlà checks the policy contract and error code in the simulation diagnostics. A timeout or generic authorization error cannot produce a verified budget denial.

The React and TypeScript app talks directly to Stellar RPC. Smart Account Kit installs [both policies in one authorization](https://stellar.expert/explorer/testnet/tx/66c24280dc2a072068647dbf3925b8daee38b7d117349566871c7f83a372f7c9). The Testnet deployment of Ààlà’s supplier policy is [`CBJLHBP62WX7EJL2WC4VHL5UALUTTRXBAAJFUNZFSQOLOMTKAE2LFEEN`](https://stellar.expert/explorer/testnet/contract/CBJLHBP62WX7EJL2WC4VHL5UALUTTRXBAAJFUNZFSQOLOMTKAE2LFEEN).

| Source                                                                                       | Responsibility                                                                     |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Supplier policy](contracts/supplier/src/lib.rs) and [tests](contracts/supplier/src/test.rs) | Address approval, transfer checks, expiry, removal and spending policy composition |
| [Stellar session](src/stellar.ts)                                                            | Account setup, worker authorization, signed simulation, submission and revocation  |
| [Receipts](src/evidence.ts) and [diagnostics](src/diagnostics.ts)                            | Settlement checks, policy event matching and evidence for both denials             |
| [Job model](src/job.ts) and [workspace](src/use-workspace.ts)                                | Budget arithmetic in stroops, role management, synchronization and exports         |
| [Browser flows](src/flows.tsx) and [proof view](src/proof.tsx)                               | Owner setup, worker payments, receipts and recorded evidence                       |

## Verify the build

```sh
npm test
npm run build
npx playwright install chromium
npm run verify:demo
```

The tests check amount precision, expiry, revocation, report totals and the archived Testnet operations. The demo check runs the production build at desktop and mobile sizes with external traffic blocked. To reuse an installed Chromium binary, set `AALA_CHROMIUM` to its executable path.

Run `npm run verify:supplier` to fetch the deployed contract from Testnet and compare its SHA-256 hash with the [deployment record](contracts/supplier/testnet.json). To check the source, follow the [Rust build and test instructions](contracts/supplier/README.md), then run `npm run verify:supplier -- --local` from the project root for a byte-for-byte comparison.

For read-only live verification, `npm run verify:receipts` checks the five recorded transactions in Chromium. It requires the Testnet RPC server to still have those ledgers in its history.

The optional `npm run verify:testnet` creates temporary accounts, publicly submits five transactions using free Testnet XLM, checks that neither rejected attempt submits a transfer, and saves fresh screenshots and receipts under `artifacts/testnet/`. The owner uses a virtual WebAuthn authenticator and the worker uses a separate, phone-sized Chromium session. This leaves both archived runs intact. Use [the environment example](.env.example) only to override public Testnet settings. Never put private keys in Vite variables.

## Static hosting

Run `npm run build` and serve the contents of `dist/` over HTTPS. Assets resolve relative to the app, including when it lives in a project subdirectory. Open `#proof` for a wallet-free receipt check or `#testnet` to set up a fresh job. The proof view also includes the video and the owner's final PDF.

## Prototype boundaries

- **Testnet only.** This prototype has no independent audit or external supplier pilot. Physical phone passkeys, production custody and supplier adoption still need validation.
- **One approved address.** The owner must verify who controls it. The contract excludes the worker’s signing address, but cannot identify another account the worker controls or prove delivery. Changing suppliers requires a fresh rule. Older jobs created with only a spending cap retain their original permissions and display a warning.
- **Temporary access.** Closing the worker tab loses the in-memory key. The on-chain permission lasts until the expiry ledger or owner revocation. Time estimates depend on ledger close times.
- **One active job per account in this interface.** A budget grants permission and does not reserve funds. Export reports before leaving the session. Local names, notes and failed simulations cannot be recovered from the public ledger.
