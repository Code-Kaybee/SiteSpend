# Ààlà

[Try the demo](https://code-kaybee.github.io/SiteSpend/) · [Watch the video](https://code-kaybee.github.io/SiteSpend/Aala-demo.mp4?v=2) · [View the source](https://github.com/Code-Kaybee/SiteSpend)

[Square logo for upload (1024 × 1024 PNG)](https://code-kaybee.github.io/SiteSpend/brand/aala-profile.png) · [Transparent logo for light backgrounds](../public/brand/aala-logo.png) · [Transparent logo for dark backgrounds](../public/brand/aala-logo-white.png)

## One line

Give a field worker a temporary spending limit on a business account, with every purchase checked by Stellar.

## What we built

A pipe bursts at a Lagos construction site. The plumber needs fittings and the owner is across town. With a cash advance, the contractor has to reconcile the change. If the plumber pays out of pocket, he has to wait for reimbursement.

Ààlà means “limit” in Yorùbá. With a passkey, the owner approves the worker’s public key, a spending cap and a time limit. The worker signs purchases independently. The business pays the recipient directly. The owner can end access early, reconcile the transfers and download a job report. Unused funds stay in the business account.

## Why this fits Full Orbit

We used Stellar’s delegated authorization for a human supply run. Smart Account Kit handles the owner passkey and rule changes. An OpenZeppelin Soroban spending policy caps the sum of the worker’s XLM transfers. Ààlà matches policy events to token transfers so the owner can independently see what settled, even when the worker uses a separate browser.

## What to watch

The same 3 XLM purchase gets two different answers. With a [5 XLM budget](https://stellar.expert/explorer/testnet/tx/21825bc77582d203cbb396ec3a6c2946ef1d467fa6ae8711802d1282d138fa5d), the [first transfer settles](https://stellar.expert/explorer/testnet/tx/bb8ea08eac266c4d310ef789e8b99c07719af601df0ab90ecda5859c05b51ca0). The second would bring total spending to 6 XLM. The policy rejects the signed simulation with error 3221, and the client submits nothing. The owner then [revokes access](https://stellar.expert/explorer/testnet/tx/b0d4ac0415dce23c26801f5c9860e0de0ab1b3af2fe2c5b009b567c8fb19243d) with 2 XLM unused.

Open [Testnet proof](https://code-kaybee.github.io/SiteSpend/#proof) to watch the 55-second walkthrough, inspect all five confirmed transactions and read the final job report without connecting a wallet. The Testnet smart account is `CAMJXNU73OXHZH2ECFUCX5UBHNUAPXRRPUUIRXILOZIZA3GCKNW4YRMZ`.

## What we tested and what comes next

We exercised the Testnet flow in separate Chromium sessions with a virtual owner authenticator and a temporary worker signer. The supplier and job are examples. The worker can pay any recipient within the cap. The app also offers a separate local simulation.

Our first target is a small contractor with crews buying materials across multiple sites. We plan to replay a recent supply run with a contractor and supplier, measure time to payment, worker out-of-pocket costs and unreconciled change, and check which payment asset the supplier would accept.
