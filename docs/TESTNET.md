# Ààlà on Stellar Testnet

## One approved supplier · 30 December 2026, 10:18 UTC

The owner granted a 5 XLM budget for about one hour at Yaba Heights. A worker tried three 3 XLM transfers. Only the approved purchase settled. The job, people and shop are examples. The transfers used free Testnet XLM in two isolated Chromium sessions with a virtual owner passkey and a separate worker key.

[Check all five receipts in the app](https://site-spend-three.vercel.app/#proof) · [Owner report](supplier-run/owner.json) · [Worker report](supplier-run/worker.json) · [Printable PDF](../public/Aala-supplier-report.pdf)

### Contract deployment

The [Ààlà supplier policy](../contracts/supplier/src/lib.rs) is deployed at [`CBJLHBP62WX7EJL2WC4VHL5UALUTTRXBAAJFUNZFSQOLOMTKAE2LFEEN`](https://stellar.expert/explorer/testnet/contract/CBJLHBP62WX7EJL2WC4VHL5UALUTTRXBAAJFUNZFSQOLOMTKAE2LFEEN). Its [Wasm upload](https://stellar.expert/explorer/testnet/tx/0fde0754617cfdce69124f6b98b9150d3bc8820cc12db3b9cc3f772ab56604c1) and [deployment](https://stellar.expert/explorer/testnet/tx/89d9e8fa26c0f9a8d862b8b6b6806d46b79974b974932964a971535cd551f1aa) are two setup transactions separate from the five job receipts. See the [deployment record](../contracts/supplier/testnet.json) for the Wasm digest and ledgers.

The owner’s [smart account](https://stellar.expert/explorer/testnet/contract/CA2SE5EGIEDVKN53NMZLLP5HBFDPTJ7GG2B3YCGZD2HU2YBA2BBJBGO4) is `CA2SE5EGIEDVKN53NMZLLP5HBFDPTJ7GG2B3YCGZD2HU2YBA2BBJBGO4`. The approved Testnet supplier is `GCZFQVXWZRSKFXPRSOK5OXMVHIG3VWEK7KSWMHHTK44T2QLTQ7AYTSSO`.

| Action                                                                                                                                   |    Ledger | Result                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------: | ------------------------------------------------------------------------------------------------------------------------------------ |
| [Create account](https://stellar.expert/explorer/testnet/tx/968ee91a423d775245f935bdcaf96337d3e620b10f3987c2b0ca317870fcd881)            | 6,520,444 | The owner registered a WebAuthn signer.                                                                                              |
| [Fund account](https://stellar.expert/explorer/testnet/tx/f466ddfc2f061857b657e3039a6dda6e6a45f71d0defac84f10169dd36ec12a9)              | 6,520,446 | The smart account received Testnet XLM.                                                                                              |
| [Authorize the worker](https://stellar.expert/explorer/testnet/tx/66c24280dc2a072068647dbf3925b8daee38b7d117349566871c7f83a372f7c9)      | 6,520,450 | Rule 1 bound one worker to the native XLM contract, the supplier policy and the cumulative spending policy through ledger 6,521,168. |
| [Try another supplier](supplier-run/supplier-blocked.png)                                                                                | 6,520,452 | Signed simulation returned supplier error `4101`. All 5 XLM remained available.                                                      |
| [Pay the approved supplier](https://stellar.expert/explorer/testnet/tx/27c702c2c88bc73ffa2494da9ba7a867cd7fd32fd086b706fde13fb472013650) | 6,520,454 | The worker signed a 3 XLM payment from the smart account. The owner independently matched the transfer.                              |
| [Try another 3 XLM](supplier-run/blocked.png)                                                                                            | 6,520,454 | Signed simulation against the latest closed ledger returned spending error `3221`. Only 2 XLM remained.                              |
| [Revoke access](https://stellar.expert/explorer/testnet/tx/af33bf8d94ae82c9ce9e527e83db4a28b7f9db60f0576832c75fd8876037f4b8)             | 6,520,457 | The owner removed the worker rule. Both sessions showed revocation.                                                                  |

### What can be verified

- Stellar RPC returned `SUCCESS` for all [five job transactions](supplier-run/confirmed.json). Run `npm run verify:receipts` while RPC history is available. The [archived transaction envelopes](supplier-run/envelopes.json) let `npm test` check the hashes and the transaction contents offline. The archived hashes alone cannot establish settlement.
- The [browser test](../tests/testnet.mjs) counted submissions before and after each challenge. Neither challenge sent a transaction, so neither has a transaction hash. The [worker report](supplier-run/worker.json) includes the attempted invocation and returned diagnostic XDR. These are local records of simulated calls. To repeat both checks on Testnet, use `npm run verify:testnet` with Chromium installed.
- Run `npm run verify:supplier` to read the deployed Wasm. After [building from source](../contracts/supplier/README.md), add `-- --local` to check its bytes against the local build. The owner exported after revocation and the worker exported beforehand, so their status fields differ.

The [original video](https://youtu.be/26v5uTeDr4c) covers the earlier cap-only run below. Its own report and transaction links remain available.

## Video demonstration · 27 December 2026, 10:05 UTC

**5 XLM authorized, 3 XLM spent, 2 XLM unused.** At Yaba Heights, the worker paid 3 XLM for a supply run. A second purchase for the same amount would have taken total spending to 6 XLM, so the spending policy blocked it. The owner then revoked access.

### Five confirmed transactions

Stellar RPC `getTransaction` returned `SUCCESS` for all five transactions. The [confirmation record](run/confirmed.json) lists their ledger numbers. The [public transaction envelopes](run/envelopes.json) let you recalculate the hashes and inspect the signed operations offline. Transaction status and ledger inclusion come from the network.

| Receipt                                                                                                                         | UTC      |    Ledger | What the transaction shows                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------- | -------- | --------: | ----------------------------------------------------------------------------------------------- |
| [Create account](https://stellar.expert/explorer/testnet/tx/bb796e049c19663548838158d32c3e4884575ea178c947bfabfecf141b7dd32e)   | 10:05:00 | 6,468,448 | The owner created the smart account `CAMJXNU73OXHZH2ECFUCX5UBHNUAPXRRPUUIRXILOZIZA3GCKNW4YRMZ`. |
| [Fund account](https://stellar.expert/explorer/testnet/tx/a27557d887b0777392b510bf59b4a07a068b559d26a422ffaff41b389fb4e5a0)     | 10:05:10 | 6,468,450 | The account received 9,995 Testnet XLM.                                                         |
| [Authorize worker](https://stellar.expert/explorer/testnet/tx/21825bc77582d203cbb396ec3a6c2946ef1d467fa6ae8711802d1282d138fa5d) | 10:05:25 | 6,468,453 | Owner rule 0 authorized the worker's public key for a 5 XLM job through ledger 6,469,171.       |
| [Pay recipient](https://stellar.expert/explorer/testnet/tx/bb8ea08eac266c4d310ef789e8b99c07719af601df0ab90ecda5859c05b51ca0)    | 10:05:45 | 6,468,457 | Worker rule 1 authorized a 3 XLM transfer from the owner's account to the recipient.            |
| [Revoke worker](https://stellar.expert/explorer/testnet/tx/b0d4ac0415dce23c26801f5c9860e0de0ab1b3af2fe2c5b009b567c8fb19243d)    | 10:06:05 | 6,468,461 | Owner rule 0 removed worker rule 1 before its expiry.                                           |

### Why the second attempt has no transaction hash

The [worker report](run/worker.json) contains the [blocked attempt](run/blocked.png) and the diagnostic event from signed simulation at ledger **6,468,458**. Decoding `denial.diagnosticXdr` identifies the spending policy contract and error **3221**. The client stopped before submission.

The worker exported the report while access was still active. The [owner report](run/owner.json) records the subsequent revocation. Both reports identify the same worker by public key and show the same successful 3 XLM payment. The labels “Tunde Adeyemi” and “Field worker” are local to each session. The [printable job report](run/job-report.pdf) provides a copy for the job file.

The archived reports retain the original project name, SiteSpend.

### Earlier rehearsal · 27 December 2026, 09:57 UTC

A separate account completed the same payment and revocation flow. See the [owner report](run-0957/owner.json), [worker report](run-0957/worker.json) and [confirmed transactions](run-0957/confirmed.json) for that rehearsal.

## Yaba Heights · 26 December 2026

An owner authorized a **5 XLM** job. A worker paid **3 XLM** from the owner's smart account in a separate Chromium session. With **2 XLM** left, the spending policy rejected another 3 XLM purchase during signed simulation. The owner then revoked the worker's access.

The owner used a virtual WebAuthn authenticator. The worker used a temporary Ed25519 key generated in the second session. Both sessions used Testnet XLM.

### Confirmed transactions

On 27 December, we read each transaction with Stellar RPC `getTransaction`. All five returned `SUCCESS`. Each transaction envelope produced the linked hash when decoded and hashed for Stellar Testnet.

| Receipt                                                                                                                         | UTC      |    Ledger | What the transaction shows                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------- | -------- | --------: | ------------------------------------------------------------------------------------------------------------ |
| [Create account](https://stellar.expert/explorer/testnet/tx/5dbbd75de8089d1933bc3439de59143b10818abb15b6208d60d26b7279bda123)   | 16:10:25 | 6,455,553 | The new account's constructor registered a WebAuthn signer.                                                  |
| [Fund account](https://stellar.expert/explorer/testnet/tx/de88dfd4dcc2ba57400eaf9be8880fde82f37f34fe6c95cd94f3a6eca8db62c3)     | 16:10:35 | 6,455,555 | The account received 9,995 Testnet XLM.                                                                      |
| [Authorize worker](https://stellar.expert/explorer/testnet/tx/f03ccb9e9971b84260dab68a9723d35efdddb5dee37be6dbe55ed1695cada692) | 16:10:55 | 6,455,559 | Owner rule 0 added rule 1 with a 5 XLM cap and a 721-ledger spending window, valid through ledger 6,456,278. |
| [Pay recipient](https://stellar.expert/explorer/testnet/tx/9587ed371dd30623d94d1f541ad7c59a55e8c57400b31d2b63823b31d7d41280)    | 16:11:40 | 6,455,568 | The worker signed under rule 1. Both the policy and the XLM contract recorded 3 XLM.                         |
| [Revoke worker](https://stellar.expert/explorer/testnet/tx/4b6de5b6700c4fbc27a0ca99ed25bedc27243a30b29722f6479556026cc4482c)    | 16:12:25 | 6,455,577 | Owner rule 0 removed rule 1 before its scheduled expiry.                                                     |

The 5 XLM limit was spending permission. The worker never received an advance. At the last policy read, the worker had spent 3 XLM and left 2 XLM of that allowance unused.

### How to inspect the payment

In the payment transaction, inspect the smart account's authorization entry. Its `context_rule_ids` contains `1`. The transaction source pays the network fee. The XLM transfer debits the smart account.

The `spending_limit_enforced` event identifies rule 1 and reports both the amount and cumulative spending as 30,000,000 stroops. The native `transfer` event has the same sender, recipient and amount. The owner's browser discovered the worker's payment from these events. The receipt establishes the transfer. The purchase description is a local note.

| Identity            | Public address                                             |
| ------------------- | ---------------------------------------------------------- |
| Owner smart account | `CAYJA3SKLFJPPMLEZGTCYDP6KIXDGQTJXWBEFBYYL6XAPOZXJRJUYP3B` |
| Worker public key   | `GCNAAYCSUX6TKVKEY7YNIFHXTT5QRSRBUH6H4ZVI5QLNHHG3BAO5O53M` |
| Recipient           | `GBKVD76CNYEFX6WXBQVELBOU3NOIN7JQ5O6HKWUP3C6HRY4BUWB2VBF6` |
| Spending policy     | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` |
| Native XLM contract | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |

### Rejected purchase

The second 3 XLM purchase would have brought cumulative spending to 6 XLM. The worker's signed simulation at ledger **6,455,571** returned a generic authorization error. The spending policy's diagnostic event contained contract error **3221**. The client stopped before submission, so this attempt has no transaction hash.

The [regression test](../tests/diagnostics.test.mjs) includes the recorded diagnostic event. It checks the contract address and error code, and rejects unrelated or missing diagnostics. The captured simulation is local evidence. Only the five linked transactions above settled on Testnet.
