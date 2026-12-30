# Ààlà

[Try the demo](https://site-spend-three.vercel.app/) · [Watch the video](https://code-kaybee.github.io/SiteSpend/Aala-demo.mp4?v=2) · [View the source](https://github.com/Code-Kaybee/SiteSpend)

[Square logo for upload (1024 × 1024 PNG)](https://code-kaybee.github.io/SiteSpend/brand/aala-profile.png) · [Transparent logo for light backgrounds](../public/brand/aala-logo.png) · [Transparent logo for dark backgrounds](../public/brand/aala-logo-white.png)

## One line

Ààlà means “limit” in Yorùbá. You decide which supplier a worker can pay from your account, how much they can spend and when access ends. You keep your key and any unused money.

## What we built

A pipe bursts at a Lagos construction site. Tunde needs fittings and the owner is across town. With a cash advance, the contractor has to reconcile the change. If Tunde pays out of pocket, he has to wait for reimbursement.

With Ààlà, the owner uses a passkey to approve one worker, one supplier, a spending cap and an expiry. Tunde signs with his own key. The supplier receives payment directly from the business account, even while the owner is offline. The owner can end access early and export a job report.

## Why this fits Full Orbit

Stellar Smart Account Kit handles the owner’s passkey and delegated authorization. We built a [Soroban policy in Rust](../contracts/supplier/) that checks the supplier’s address on each payment. It works alongside OpenZeppelin’s cumulative spending policy on the same worker rule. Both checks run on Stellar, even if someone changes the browser interface.

## What to watch

We tried the same 3 XLM purchase three times on Stellar Testnet with a [5 XLM budget](https://stellar.expert/explorer/testnet/tx/66c24280dc2a072068647dbf3925b8daee38b7d117349566871c7f83a372f7c9). A different supplier was blocked. The [approved supplier received 3 XLM](https://stellar.expert/explorer/testnet/tx/27c702c2c88bc73ffa2494da9ba7a867cd7fd32fd086b706fde13fb472013650). A repeat purchase would have brought total spending to 6 XLM, so the spending policy blocked it. Neither rejected simulation submitted a transfer. The owner [revoked access](https://stellar.expert/explorer/testnet/tx/af33bf8d94ae82c9ce9e527e83db4a28b7f9db60f0576832c75fd8876037f4b8) with 2 XLM unused.

[Verify the five receipts](https://site-spend-three.vercel.app/#proof) or [inspect the contract and both simulation diagnostics](TESTNET.md). The supplier policy is `CBJLHBP62WX7EJL2WC4VHL5UALUTTRXBAAJFUNZFSQOLOMTKAE2LFEEN` on Testnet. The [55-second YouTube walkthrough](https://youtu.be/26v5uTeDr4c) shows the earlier spending-limit demo. The interactive demo now includes the supplier check.

## What we tested and what comes next

We tested separate owner and worker browsers with a virtual WebAuthn authenticator and a temporary worker signer. The local simulation replays the same amounts. The shop and job are examples. No external pilot or independent audit has been completed.

Our [first pilot](PILOT.md) will examine how contractors handle a recent supply run, how long payment takes, who advances the money and which asset the supplier would accept.
