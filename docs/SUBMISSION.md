# SiteSpend

## One line

Give a field worker a temporary spending limit on a business account, with every purchase checked by Stellar.

## What we built

A pipe bursts at a Lagos construction site. The plumber needs fittings and the owner is across town. Who fronts the money? Who gets the change back?

SiteSpend lets the owner approve a worker’s public key, a budget and an expiry with a passkey. The worker signs purchases independently. The business pays the recipient directly. The owner can end access early, reconcile the transfers and download a job report. Unused funds stay in the business account.

## Why this fits Full Orbit

We used Stellar’s delegated authorization for a human supply run. Smart Account Kit handles the owner passkey and rule changes. An OpenZeppelin Soroban spending policy caps the sum of the worker’s XLM transfers. SiteSpend matches policy events to token transfers so the owner can independently see what settled, even when the worker uses a separate browser.

## What to watch

In the [55-second video](../public/SiteSpend-demo.mp4), the same 3 XLM purchase gets two different answers. With a 5 XLM budget, the first transfer settles. The second would bring total spending to 6 XLM. The policy rejects the signed simulation with error 3221, and the client submits nothing. The owner then revokes access with 2 XLM unused.

Open **Testnet proof** to inspect the five confirmed transactions without connecting a wallet. The [evidence](TESTNET.md) includes the public envelopes, the simulation diagnostic and both session reports.

## What we tested and what comes next

We exercised the Testnet flow in separate Chromium sessions with a virtual owner authenticator and a temporary worker signer. The supplier and job are examples. The worker can pay any recipient within the cap. Our next field test is to ask contractors and suppliers which payment asset they would accept and when a restricted supplier list or delivery receipt would be necessary.
