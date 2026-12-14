# DoraHacks BUIDL — Cobro (Stellar Hacks: Full Orbit)

## BUIDL name
Cobro

## Tagline (short)
Get paid in USDC with a link — with on-chain buyer protection and a trusted arbiter.

## Track / category
No tracks in this hackathon (open theme). If asked: Payments.

## Links
- GitHub (required): https://github.com/Mikelson2611/cobro-stellar
- Live demo (testnet): https://mikelson2611.github.io/cobro-stellar/
- Contract (testnet): CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC — https://stellar.expert/explorer/testnet/contract/CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC
- Demo video: https://github.com/Mikelson2611/cobro-stellar/blob/master/docs/cobro-demo.mp4 (upload /workspace/stellar-orbit/cobro-demo-v2.mp4 to YouTube if the form wants a video URL)

## Description

**Cobro** ("to get paid" in Spanish) turns any Stellar wallet into a checkout for people who sell through WhatsApp, Instagram and email.

**Problem.** Freelancers, creators and small sellers in Latin America get paid with bank transfers, PayPal (high fees, frozen funds) or by pasting a raw crypto address into a chat. Neither side knows what the payment is for, and between strangers nobody wants to pay first.

**What Cobro does.**
- A seller creates an invoice on a Soroban contract (USDC, XLM or any Stellar asset, amount, memo, optional expiry) and gets a permanent link and QR, with one-tap WhatsApp sharing.
- The buyer pays from any Stellar wallet through Stellar Wallets Kit (Varial/Freighter, xBull, Lobstr, Albedo, Hana, Ledger, WalletConnect). If they don't hold USDC, the pay page enables the trustline and swaps XLM to USDC on the Stellar DEX in one click.
- **Buyer protection:** funds sit in contract escrow until the buyer releases them. The seller can refund, or claim after the review window if the buyer goes silent.
- **Arbiter:** the seller can name a trusted third party, shown to the buyer before paying. The buyer can open a dispute inside the window, which freezes the funds, and the arbiter splits the escrow from 0 to 100%.
- Seller dashboard with totals, escrow and dispute counts, and CSV export for bookkeeping. Pages for "My payments" and "Arbitrate".
- Spanish and English UI.
- No backend, no database, no custody: the contract is the backend.

**Who it's for.** It's for us first: a small team in the Dominican Republic that sells a digital course and freelance dev gigs and wants one link that says what is paid, how much, in which asset, with a verifiable receipt. The same applies to any LatAm seller doing social commerce.

**What's verifiable.** 8 contract unit tests. Contract v2 is live on testnet. The demo video is an automated end-to-end run against the live site, with real testnet transactions for the USDC escrow, the DEX swap, the dispute and the arbiter resolution (hashes in the README).

**Honest status.** Testnet only. Not on mainnet yet because we hold no XLM to deploy, though it's the same wasm with env vars. Not audited. Extension wallets are integrated but only the built-in testnet wallet is covered by our automated e2e.

## How to run (for judges)
```
cargo test                                   # contract tests
cd web && npm install && npm run dev         # open http://localhost:5173, click "Try with test wallet"
```

## Tech
Rust / soroban-sdk 30, typed #[contractevent] events, Stellar CLI 30, TypeScript + Vite, @stellar/stellar-sdk 17, Stellar Wallets Kit 2.8, Stellar DEX path payments, Puppeteer + ffmpeg for the recorded e2e.
