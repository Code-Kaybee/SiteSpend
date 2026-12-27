# SiteSpend demo guide

## Ten seconds

“Give a crew member a budget for a supply run. They can pay from the business account, and you can stop access anytime.”

## Narrate the 55-second Testnet video

The [walkthrough](../public/SiteSpend-demo.mp4) uses screens captured during one live run on 27 December 2026. It is silent so you can present over it. The script below follows the screen changes.

| Time   | Screen           | Narration                                                                                                          |
| ------ | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| 0–5s   | Yaba Heights     | “A pipe bursts in Lagos. Tunde needs fittings. His boss is across town.”                                           |
| 5–11s  | Owner approval   | “With SiteSpend, she uses a passkey to give him five XLM of spending power for an hour.”                           |
| 11–17s | Worker’s browser | “Tunde has his own key. The money stays in the business account until he buys something.”                          |
| 17–22s | Purchase         | “At the counter, he enters the supplier’s address and signs for three XLM.”                                        |
| 22–27s | Payment receipt  | “Stellar settles that payment. Two remain. Now watch the same amount again.”                                       |
| 27–34s | Rejection        | “Three plus three would exceed five. The Soroban policy blocks the signed simulation. No second payment goes out.” |
| 34–39s | Owner view       | “His boss sees one settled transfer, straight from Stellar.”                                                       |
| 39–44s | Revocation       | “The repair finishes early. She revokes his access with her passkey.”                                              |
| 44–49s | Worker view      | “The payment button disappears. There’s no cash advance to chase down.”                                            |
| 49–55s | Testnet proof    | “Open Testnet proof to check all five transactions yourself. No wallet required.”                                  |

## One-minute interactive fallback

Start in demo mode with the seeded job open. Keep the mode label visible. The amounts below are illustrative.

| Time   | Show                       | Say                                                                                                                                                   |
| ------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–10s  | Yaba Heights               | “A plumber needs fittings now. The owner is across town. Here’s how they handle the supply run in our simulated job.”                                 |
| 10–20s | The 500 XLM limit          | “The owner authorized up to 500 XLM. The crew has spent 125, leaving 375. The money stays in the business account until a purchase.”                  |
| 20–30s | Pay 75 XLM as the worker   | “The plumber pays 75 for fittings with their own key. Now the job has 300 left.”                                                                      |
| 30–42s | Attempt 301 XLM            | “This purchase is smaller than the original limit. Watch what happens. It’s blocked by one XLM because every purchase counts toward the same budget.” |
| 42–51s | Revoke access as the owner | “The job ends early. The owner closes access. There’s no unused cash advance to chase down.”                                                          |
| 51–60s | Export the job report      | “The report shows 200 spent and 300 unused. The declined attempt never counts as an expense.”                                                         |

## Show the Stellar evidence

Open **Testnet proof** and choose **Check receipts on Stellar**. The [five transactions](TESTNET.md) cover deployment, funding, permission, payment and revocation. The declined attempt appears between payment and revocation. Its [saved policy diagnostic](run/worker.json) shows error 3221 during signed simulation. The browser sent no second transfer, so there is no sixth transaction.

For a live run, use a funded owner smart account with a passkey. Use a separate worker phone or a separate signer in the same tab. Keep the worker page open because its Ed25519 key lives only in memory.

1. Prepare the owner and worker sessions using the [two-session walkthrough](../README.md#run-a-fresh-two-session-demo). For a short live stage slot, authorize the **5 XLM** job in advance.
2. Pay **3 XLM** as the worker. Keep the receipt visible, then ask, “Can he spend the same amount again?”
3. Use **Try over limit**. Point to the diagnostic and the unchanged **2 XLM**. An outage or generic error cannot establish that the policy blocked the request.
4. Refresh the owner view and revoke access. Refresh the worker view and show the missing payment controls. Finish with the [report](run/job-report.pdf) from the video or the new session’s downloaded report.

## Questions judges may ask

**Why Stellar?** The owner’s smart account can recognize a separate worker signer. A Soroban rule scopes that signer to the XLM token contract, and the spending policy checks cumulative transfers. The owner can remove the rule without rotating the owner key.

**Can a worker pay themselves?** Yes. Any supported recipient is eligible. The limit bounds exposure. A payment record proves where XLM went, but only a supplier receipt or other evidence can establish what was bought.

**What if the phone disappears?** The owner can revoke the rule. Its expiry is a ledger number, so the displayed duration is an estimate. Closing the worker page loses the in-memory key and leaves the on-chain rule in place until revocation or expiry.

**Who would adopt this first?** Our first hypothesis is a small contractor with crews buying urgent materials from suppliers willing to accept Stellar payments. Testnet XLM demonstrates the workflow. Supplier acceptance and the preferred payment asset still need validation.

## Validate before the next rehearsal

| Ask                                    | Question                                                                                                             | Evidence to capture                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Field worker                           | “Walk me through your last urgent parts run. Who paid, how long did you wait, and how did you account for change?”   | A real timeline and any amount paid out of pocket.                                 |
| Contractor                             | “Which purchase would you let someone make without calling you? What would make you refuse?”                         | A real limit, any supplier restrictions and the receipt required to close the job. |
| Stellar or OpenZeppelin representative | “Which Testnet evidence would convince you the worker signed independently and Soroban rejected the second payment?” | Their recommended contract read or diagnostic and any gap in our demo.             |

## Rehearsal fallback

Keep the video, PDF and demo tab open locally. Reset the sample job before each take and rehearse with a timer. If the passkey, faucet or network stalls, switch to the labeled demo. Introduce the captured receipts as the earlier Testnet run. If the app can only check archived hashes, explain that the saved envelopes show the transaction contents and live settlement confirmation requires network history.
