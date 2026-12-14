# DoraHacks BUIDL — Cobro (Stellar Hacks: Full Orbit)

## BUIDL name
Cobro

## Tagline
Get paid in USDC with a link. Buyer protection built in, settled on Stellar in seconds.

## Category / track
No tracks in this hackathon (open theme). Choose: Payments (or DeFi / Infrastructure if Payments is not offered).

## Links
- GitHub: https://github.com/Mikelson2611/cobro-stellar
- Live app (Stellar testnet): https://mikelson2611.github.io/cobro-stellar/
- Contract (testnet): CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC
  https://stellar.expert/explorer/testnet/contract/CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC
- Demo video: https://github.com/Mikelson2611/cobro-stellar/blob/master/docs/cobro-demo.mp4

## Description

**Cobro** (Spanish for "getting paid") helps freelancers, creators and small sellers turn a chat into a sale. You send a link, the customer pays in USDC, and you have the money in your wallet a few seconds later.

### The money problem
Freelancers and online sellers in Latin America sell through WhatsApp, Instagram and email, then lose money and time getting paid:
- Card processors and PayPal take fees and can hold funds.
- International bank transfers are slow.
- Pasting a raw crypto address into a chat gives no invoice, no amount check and no receipt.
- Between strangers nobody wants to pay first, so many sales never close.

### How Cobro helps you get paid
- **One link per sale.** Create an invoice (USDC, XLM or any Stellar asset, amount, description, optional expiry) and share the link, QR code or one-tap WhatsApp message.
- **Fast, cheap settlement.** Payments are Stellar transactions: they confirm in seconds and network fees are a fraction of a cent. Direct invoices go straight to the seller's wallet. Cobro has no platform fee and never holds your money: there is no backend, only an open-source Soroban contract.
- **Customers can pay even without USDC.** The pay page enables USDC in their wallet and swaps XLM to the exact USDC amount on the Stellar DEX in one click.
- **Buyer protection that closes more sales.** Turn on escrow and the customer's payment is locked in the contract, where both sides can see it. The buyer releases it on delivery. If the buyer goes silent, the seller claims it after the review window (1–14 days). The seller can refund at any time.
- **Disputes without chargebacks.** Optionally name a trusted arbiter, shown to the buyer before paying. The buyer can dispute inside the window, which freezes the funds, and the arbiter splits them 0–100%.
- **Know the moment you're paid.** The seller dashboard shows money received, escrows and disputes. With the app open it alerts you to new payments, escrow deposits, disputes and settlements (in-app alerts plus opt-in browser notifications). CSV export covers bookkeeping.
- **Spanish and English UI.**

### Who it's for
It's for us first: a small team in the Dominican Republic that sells a digital course and freelance dev gigs and wants to be paid in dollars quickly and safely. It fits any freelancer or social-commerce seller who wants USDC payments without a payment processor in the middle.

### What judges can verify
- Contract v2 is live on testnet with 8 Rust unit tests: create, pay, release, claim, refund, cancel, dispute, resolve, plus seller, buyer and arbiter indexes.
- The web app has unit tests for the notification logic.
- The demo video is an automated run against the live site with real testnet transactions: USDC escrow link with arbiter, trustline, XLM→USDC DEX swap, payment, dispute and 50/50 resolution. Transaction hashes are in the README.
- A second script (`web/e2e/notify-check.mjs`) checks that the dashboard alerts the seller when a payment lands.

### Honest status
- Testnet only. Not deployed to mainnet yet; it's the same wasm with env vars, but we haven't funded a mainnet account.
- Not audited.
- Extension wallets (Varial/Freighter, xBull, Lobstr, Albedo, Hana, Ledger, WalletConnect via Stellar Wallets Kit) are integrated, but our automated tests only cover the built-in testnet wallet.
- Notifications work while a Cobro tab is open. There is no push server, by design (no backend).

## How to run
```
cargo test                                          # contract tests
cd web && npm install && npm test && npm run dev    # open http://localhost:5173 → "Try with test wallet"
```

## Tech
Rust / soroban-sdk 30 with typed contract events · Stellar CLI 30 · TypeScript + Vite · @stellar/stellar-sdk 17 · Stellar Wallets Kit 2.8 · Stellar DEX path payments · Puppeteer + ffmpeg for recorded e2e.
