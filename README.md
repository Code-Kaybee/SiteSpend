# Ààlà — Spending limits for field workers

**Give a worker a temporary budget on Stellar.** The owner sets a spending limit and an end time with a passkey. The worker uses their own key to pay suppliers from the business account, without paying out of pocket or waiting for the owner to come online.

[Try the demo on Vercel](https://site-spend-three.vercel.app/) · [Watch the 55-second demo on YouTube](https://youtu.be/26v5uTeDr4c) · [Verify five Testnet transactions](https://site-spend-three.vercel.app/#proof)

You can explore the simulation and check the recorded transactions without a wallet. If Vercel is unavailable, [open the demo on GitHub Pages](https://code-kaybee.github.io/SiteSpend/).

## Why the first 3 XLM payment succeeds and the second fails

[Ààlà](https://www.yorubadeck.com/dictionary/%C3%A0%C3%A0l%C3%A0) means “limit” or “boundary” in Yorùbá. In our Testnet walkthrough, a pipe bursts at Yaba Heights in Lagos. Tunde needs fittings, but the owner is across town. She authorizes him to spend **up to 5 XLM for about an hour**.

Tunde’s first **3 XLM** payment settles. Another 3 XLM would bring the total to 6 XLM, so the Soroban spending policy rejects the second payment during signed simulation. The app submits no second transfer. The owner revokes access and keeps the unused **2 XLM** in the business account.

[Inspect the Testnet evidence](docs/TESTNET.md) · [Open the final report (PDF)](public/Aala-job-report.pdf) · [Watch the backup video (MP4)](https://code-kaybee.github.io/SiteSpend/Aala-demo.mp4?v=2)

The interactive demo shown below uses a separate simulated job with a **500 XLM** budget.

![Ààlà’s simulated Yaba Heights job with a remaining budget, worker controls and payment history](public/overview.png)

Built for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) · [Read the launch post on X](https://x.com/scholars_six/status/2137592410750546225)

## How to run

Use Node.js 22.12 or later and npm. The app includes public Testnet settings and needs no API keys.

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) in a browser. If Vite picks another port, use the address it prints.

| Mode                                              | What to try                                                                                                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Demo mode](http://localhost:5173/)               | Choose **Make payment** → **Simulate payment** for 75 XLM. **Try over limit** attempts 301 with 300 left. Revoke access and open **Job report**. The sample uses local data and works without connecting a wallet. |
| [Testnet proof](http://localhost:5173/#proof)     | Inspect the recorded run. Choose **Check receipts on Stellar** to compare each transaction’s hash, ledger and success status with Stellar RPC. On mobile, find the button in the demo footer.                      |
| [Stellar Testnet](http://localhost:5173/#testnet) | Authorize and spend free Testnet XLM with separate owner and worker keys. The live path publishes transactions and requires internet access.                                                                       |

### What settled on Testnet

The video follows two isolated Chromium sessions on 27 December 2026. The owner used a virtual WebAuthn authenticator. The worker signed with a separate Ed25519 key in a phone-sized browser window.

| Action               | Evidence                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Authorize one worker | The [owner added rule 1](https://stellar.expert/explorer/testnet/tx/21825bc77582d203cbb396ec3a6c2946ef1d467fa6ae8711802d1282d138fa5d) with a 5 XLM limit and an expiry ledger.                                           |
| Pay 3 XLM            | The [worker’s transfer](https://stellar.expert/explorer/testnet/tx/bb8ea08eac266c4d310ef789e8b99c07719af601df0ab90ecda5859c05b51ca0) settled from the smart account. The owner independently found the same transaction. |
| Try another 3 XLM    | Signed simulation returned spending policy error **3221**. The browser sent no second payment. The [worker report](docs/run/worker.json) contains the diagnostic XDR. A simulation has no settlement hash.               |
| End the job          | The [owner removed rule 1](https://stellar.expert/explorer/testnet/tx/b0d4ac0415dce23c26801f5c9860e0de0ab1b3af2fe2c5b009b567c8fb19243d). Both sessions showed revoked access and 2 XLM unused.                           |

RPC history can expire. If a record becomes unavailable, the proof view checks the saved transaction envelope against its hash and labels it as archived. Only the network can confirm settlement. The [Testnet evidence](docs/TESTNET.md) includes deployment, funding, public envelopes and earlier rehearsals.

## Run a fresh two-session demo

1. On **Stellar Testnet**, choose **Create owner passkey**. Use localhost or HTTPS in a passkey-enabled browser. Friendbot supplies free Testnet XLM.
2. Choose **New job** → **Worker phone**. On localhost, choose **Open worker tab**. On a shared HTTPS deployment, scan the invitation on a second device.
3. Copy the worker’s **public** key to the owner form. Check it with the worker, set a 5 XLM limit and choose **Authorize with passkey**. The job name is public. Use sample data.
4. Keep the worker page open. Choose **Find job** → **Make payment** → **Create Testnet recipient**. Pay 3 XLM. Save the receipt.
5. Choose **Try over limit** → **Check spending limit**. This action only simulates the signed request. Export the worker report to retain the failed attempt.
6. On the owner page, refresh from Stellar, review the payment and **Revoke access**. Export the final report as JSON or print it to PDF. Refresh the worker page to see access end.

For a one-browser rehearsal choose **This tab** at setup. The owner passkey and temporary worker signer still have separate roles.

## Who would use this first?

The first customer we want to test with is a small Lagos contractor who sends a crew member to buy materials while the owner is off site. A cash advance leaves change to collect. Paying out of pocket leaves the worker waiting for reimbursement. Ààlà gives the worker permission to spend up to a limit and lets the contractor see each settled transfer.

A [2017 study of Lagos construction projects](https://www.richtmann.org/journal/index.php/mjss/article/view/9958) ranked poor procurement third among the causes of delay it examined. That gives context for the problem. We still need to test whether the payment step is the bottleneck and whether suppliers would accept a Stellar payment.

For a first pilot, compare a recent supply run with a replay on Testnet. Record the time from request to payment, the amount the worker advanced and any change left to reconcile. Ask the supplier which asset they would actually accept and the contractor which purchases require a receipt or an approved vendor.

## Why Stellar

[Stellar Hacks Full Orbit](https://www.risein.com/programs/stellar-hacks-full-orbit) highlights delegated authorization and the Smart Account Kit. Ààlà uses these capabilities to give a person on an errand limited authority over one business account. The worker can complete a purchase while the owner is offline.

- **Owner control.** [Smart Account Kit](https://github.com/stellar/smart-account-kit) creates the account and submits owner-approved changes to its rules. A temporary fee account pays network fees.
- **Cumulative limit.** The worker’s signer is scoped to the native XLM contract. An [OpenZeppelin spending policy](https://docs.openzeppelin.com/stellar-contracts/accounts/policies) counts transfers across the entire job window. A ledger cutoff ends access even if the owner leaves the app.
- **Independent receipts.** The owner reads Stellar events and matches the rule, sender, recipient and amount against the native token transfer. The worker’s local purchase notes stay in the worker’s browser.
- **A specific reason for failure.** Ààlà checks the policy contract and error code in the simulation diagnostics. A timeout or generic authorization error cannot produce a verified budget denial.

The React and TypeScript app talks directly to Stellar RPC. It uses the existing smart account and policy contracts. Ààlà implements the job workflow, key handoff, payment checks, receipt matching and reporting in the client.

| Source                                                            | Responsibility                                                                    |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Stellar session](src/stellar.ts)                                 | Account setup, worker authorization, signed simulation, submission and revocation |
| [Receipts](src/evidence.ts) and [diagnostics](src/diagnostics.ts) | Settlement checks, policy event matching and over-limit evidence                  |
| [Job model](src/job.ts) and [workspace](src/use-workspace.ts)     | Budget arithmetic in stroops, role management, synchronization and exports        |
| [Browser flows](src/flows.tsx) and [proof view](src/proof.tsx)    | Owner setup, worker payments, receipts and recorded evidence                      |

## Verify the build

```sh
npm test
npm run build
npx playwright install chromium
npm run verify:demo
```

The tests check amount precision, expiry, revocation, report totals and the archived Testnet operations. The demo check runs the production build at desktop and mobile sizes with external traffic blocked. To reuse an installed Chromium binary, set `AALA_CHROMIUM` to its executable path.

For read-only live verification, `npm run verify:receipts` checks the five recorded transactions in Chromium. It requires the Testnet RPC server to still have those ledgers in its history.

The optional `npm run verify:testnet` creates temporary accounts, publicly submits five transactions using free Testnet XLM, checks that the over-limit action submits nothing, and saves fresh screenshots and receipts under `artifacts/testnet/`. It leaves the recorded video fixtures intact. Use [the environment example](.env.example) only to override public Testnet settings. Never put private keys in Vite variables.

## Static hosting

Run `npm run build` and serve the contents of `dist/` over HTTPS. Assets resolve relative to the app, including when it lives in a project subdirectory. Open `#proof` for a wallet-free receipt check or `#testnet` to set up a fresh job. The proof view also includes the video and the owner's final PDF.

## Prototype boundaries

- **Testnet only.** Physical phone passkeys, production custody and supplier adoption still need validation.
- **Any recipient.** A worker could pay themselves within the limit. A receipt proves a transfer. It cannot establish which goods arrived. Supplier restrictions and evidence of delivery are separate problems.
- **Temporary access.** Closing the worker tab loses the in-memory key. The on-chain permission lasts until the expiry ledger or owner revocation. Time estimates depend on ledger close times.
- **One active job per account in this interface.** A budget grants permission and does not reserve funds. Export reports before leaving the session. Local names, notes and failed simulations cannot be recovered from the public ledger.
