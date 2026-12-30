# Ààlà demo guide

## Ten seconds

“Ààlà means ‘limit’ in Yorùbá. Choose who your worker can pay, how much they can spend and when access ends.”

## Original 55-second Testnet video

The [walkthrough](https://code-kaybee.github.io/SiteSpend/Aala-demo.mp4?v=2) pairs a generated English voiceover with screens captured during one live run on 27 December 2026. It covers the original spending limit. Use the interactive demo below to show the new supplier check.

| Time   | Screen           | Narration                                                                                               |
| ------ | ---------------- | ------------------------------------------------------------------------------------------------------- |
| 0–5s   | Yaba Heights     | “A pipe bursts in Lagos. Tunde needs fittings, but his boss is across town.”                            |
| 5–11s  | Owner approval   | “With Ààlà, she uses her passkey to set a limit of five XLM for one hour.”                              |
| 11–17s | Worker’s browser | “Tunde gets his own key. The money stays in the business account until he pays.”                        |
| 17–22s | Purchase         | “At the counter, he signs a payment for three XLM.”                                                     |
| 22–27s | Payment receipt  | “Stellar confirms it. Two left. What if he tries another three?”                                        |
| 27–34s | Rejection        | “Blocked. That would bring the total to six. The spending policy stops it before any more money moves.” |
| 34–39s | Owner view       | “His boss sees just one payment, confirmed on Stellar Testnet.”                                         |
| 39–44s | Revocation       | “The repair finishes early, so she revokes his access with her passkey.”                                |
| 44–49s | Worker view      | “The payment button disappears. There’s no unused cash to collect.”                                     |
| 49–55s | Testnet proof    | “Open Testnet proof to check all five transactions yourself. No wallet required.”                       |

## One-minute interactive demo

Start with the sample job open in [demo mode](https://site-spend-three.vercel.app/). Keep the simulation label visible.

| Time   | Show                                      | Say                                                                                                                                               |
| ------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–10s  | Yaba Heights                              | “Tunde needs pipe fittings. His boss is across town. She approves five XLM at one shop for one hour. Let’s try three purchases in the simulator.” |
| 10–20s | Try other supplier → Check supplier       | “Three XLM fits the budget. Can he send it somewhere else? Blocked. All five are still available.”                                                |
| 20–30s | Make payment → Simulate payment           | “Same amount, approved shop. The business pays directly. Tunde never fronts the money.”                                                           |
| 30–40s | Try over limit → Check spending limit     | “Same shop, same price. This time it would bring spending to six. Blocked again.”                                                                 |
| 40–48s | Revoke access                             | “The repair is done. Access ends early. The owner keeps the remaining two.”                                                                       |
| 48–60s | Testnet proof → Check receipts on Stellar | “Here’s the run on Stellar Testnet. Our contract checks who gets paid. OpenZeppelin checks how much. Only one worker payment settled.”            |

## Show the Stellar evidence

The [five transactions](TESTNET.md) cover account creation, funding, authorization, payment and revocation. The [worker report](supplier-run/worker.json) records two signed simulations. Error 4101 came from the Ààlà supplier policy and error 3221 came from OpenZeppelin’s spending policy. Neither attempt went to settlement.

For a live run, follow the [two-session walkthrough](../README.md#run-a-fresh-two-session-demo). Authorize the 5 XLM job in advance if stage time is short. Keep the worker page open because the worker’s Ed25519 key lives only in memory. Choose **Send Testnet XLM** for the approved purchase. Refresh the owner’s view to show that only one transfer settled. Revoke access, refresh the worker’s view and finish with the [report](../public/Aala-supplier-report.pdf).

## Questions judges may ask

**Why Stellar?** The owner’s smart account can recognize a separate worker signer. A Soroban rule scopes that signer to the XLM token contract, and both the approved destination and the cumulative budget are enforced by contracts. The owner can remove the rule without rotating the owner key.

**Can a worker pay themselves?** The supplier policy rejects the worker’s signing address at setup. The owner must verify the address belongs to the intended supplier. A worker could control another address, and a transfer cannot prove delivery. If a supplier runs out of stock, the owner can revoke access and authorize a different shop.

**What if the phone disappears?** The owner can revoke the rule. Its expiry is a ledger number, so the displayed duration is an estimate. Closing the worker page loses the in-memory key and leaves the on-chain rule in place until revocation or expiry.

**Who would adopt this first?** Our first hypothesis is a small contractor with crews buying urgent materials from suppliers willing to accept Stellar payments. Testnet XLM demonstrates the workflow. Supplier acceptance and the preferred payment asset still need validation.

## Validate before the next rehearsal

Use the [pilot guide](PILOT.md) to record what happened and any unresolved obstacles.

| Ask                                    | Question                                                                                                             | Evidence to capture                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Field worker                           | “Walk me through your last urgent parts run. Who paid, how long did you wait, and how did you account for change?”   | A real timeline and any amount paid out of pocket.                                 |
| Contractor                             | “Which purchase would you let someone make without calling you? What would make you refuse?”                         | A real limit, any supplier restrictions and the receipt required to close the job. |
| Stellar or OpenZeppelin representative | “Which Testnet evidence would convince you the worker signed independently and Soroban rejected the second payment?” | Their recommended contract read or diagnostic and any gap in our demo.             |

## Rehearsal fallback

Keep the video, PDF and demo tab open locally. Reset the sample job before each take and rehearse with a timer. If the passkey, faucet or network stalls, switch to the labeled demo. Introduce the captured receipts as the earlier Testnet run. If the app can only check archived hashes, explain that the saved envelopes show the transaction contents and live settlement confirmation requires network history.
