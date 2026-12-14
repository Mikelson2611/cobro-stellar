# 💸 Cobro — payment links & buyer-protected escrow on Stellar

**Get paid in USDC (or XLM, EURC, any Stellar asset) with a link.** Create an invoice, share the link or QR on WhatsApp / Instagram / email, and the buyer pays from any Stellar wallet in seconds. Turn on **buyer protection** and the money waits in a Soroban escrow until the buyer confirms delivery — or the review window ends and the seller claims it.

- **Live app (testnet):** https://mikelson2611.github.io/cobro-stellar/
- **Contract (Stellar testnet):** [CAY4CBB54OCSEYCQH6W6ESBEMAJ6X27HJKCVMHYORAQEEMK5QA5XUNVH](https://stellar.expert/explorer/testnet/contract/CAY4CBB54OCSEYCQH6W6ESBEMAJ6X27HJKCVMHYORAQEEMK5QA5XUNVH)
- **Demo video (57 s, recorded headless against the live app):** [docs/cobro-demo.mp4](docs/cobro-demo.mp4)

## Who it is for

Freelancers, creators and small online sellers — especially in Latin America — who sell through social media and chat, and get paid today with bank transfers, PayPal (high fees, frozen funds) or by pasting a raw crypto address into WhatsApp. We built Cobro because we are those people: we sell a digital course and freelance dev gigs from the Dominican Republic and want one link that says *what* is being paid, *how much*, *in which asset*, and shows a verifiable on-chain receipt.

Escrow mode solves the "who pays first?" problem between strangers on social commerce: the buyer pays, the seller sees the funds are locked on-chain, delivers, and the buyer releases. If the buyer disappears, the seller can claim after the review window; if the seller can't deliver, they refund in one click.

## What works today (all verifiable on testnet)

| Feature | Status |
|---|---|
| Soroban contract: `create / pay / release / claim / refund / cancel / get / count / by_merchant / by_payer` | ✅ deployed, 6 unit tests |
| Direct payment links (funds go straight to seller) | ✅ |
| Escrow payment links with buyer review window (1–14 days in UI, max 90 days in contract) | ✅ |
| Link expiry | ✅ |
| Share link + QR code + one-tap WhatsApp share | ✅ |
| Seller dashboard (received totals, in escrow, open links) + CSV export for bookkeeping | ✅ |
| "My payments" for buyers to release escrow | ✅ |
| Any Stellar wallet via Stellar Wallets Kit (Varial/Freighter, xBull, Lobstr, Albedo, Hana, Ledger, WalletConnect…) | ✅ integrated (see limitations) |
| One-click USDC trustline when the payer's wallet can't hold USDC yet | ✅ |
| Testnet "test wallet" (browser key funded by Friendbot) so judges can try the full flow without an extension | ✅ testnet only |
| No backend, no database, no custody: the contract **is** the backend | ✅ |

### Verifiable transactions
- Contract deploy: [f58f64c1…](https://stellar.expert/explorer/testnet/tx/f58f64c1141a3a692506b35930b0d4dd0436df893590563b54c2b822d51addd1)
- Invoice #3 (escrow) paid from the live app: [7c2e4f08…](https://stellar.expert/explorer/testnet/tx/7c2e4f0862e41b51d67c5ff0b3686dee280c8b60d3f409e6ab2a374aa4b58ee3)
- Invoices #1 (direct) and #2 (escrow → released) were created/paid from the Stellar CLI; see the contract's history on stellar.expert.

## How it works

```
Seller ──create(token, amount, memo, review_secs, expires_at)──► Cobro contract ──► invoice #id
                                                                    │
Buyer opens  …/#/pay/<id>  ──pay(id, payer)──►  review_secs == 0 ──► token.transfer(buyer → seller)      status=Paid
                                               review_secs  > 0 ──► token.transfer(buyer → contract)    status=Escrowed
Escrowed:  buyer.release(id)            → seller gets funds     status=Released
           seller.refund(id)            → buyer gets funds back status=Refunded
           seller.claim(id) after window→ seller gets funds     status=Released
Open:      seller.cancel(id)                                    status=Cancelled
```

- Works with any Stellar Asset Contract (USDC, EURC, XLM…) or SEP-41 token.
- Typed events (`InvoiceCreated`, `InvoicePaid`, `InvoiceSettled`) via `#[contractevent]` so indexers / notifications can follow payments.
- Storage TTL is extended on every touch; per-merchant and per-payer indexes are paginated (newest first, max 50 per call).
- Errors are typed (`Error::NotOpen`, `Expired`, `SelfPayment`, `ReviewWindowActive`…) and mapped to human messages in the UI.

## Repo layout

```
contracts/cobro/   Soroban contract (Rust, soroban-sdk 30) + tests
web/               Vite + TypeScript front-end (no framework), @stellar/stellar-sdk, Stellar Wallets Kit
web/e2e/demo.mjs   Puppeteer end-to-end script that drives the live app (seller + buyer) and records the demo video
```

## How to run

Prereqs: Rust (rustup, target `wasm32v1-none`), [Stellar CLI](https://developers.stellar.org/docs/tools/cli) ≥ 23, Node ≥ 20.

```bash
# 1. Contract tests
cargo test

# 2. Front-end against the already-deployed testnet contract (the one command for the demo)
cd web && npm install && npm run dev        # open http://localhost:5173 and click "Try with test wallet"
```

Deploy your own contract (optional):

```bash
stellar contract build
stellar keys generate me --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/cobro.wasm --source-account me --network testnet
cd web && VITE_CONTRACT_ID=<your C... id> npm run dev
```

Environment variables (all optional, no secrets): `VITE_NETWORK` (testnet|mainnet), `VITE_CONTRACT_ID`, `VITE_RPC_URL`, `VITE_READ_ACCOUNT` (any existing account used as source for read-only simulations), `VITE_BASE` (build base path).

Re-run the recorded end-to-end demo against any deployment:

```bash
cd web && APP_URL=https://mikelson2611.github.io/cobro-stellar/ OUT=../video CHROME=/path/to/chrome node e2e/demo.mjs
```

## Path to mainnet

The contract has no admin and no network-specific code. Mainnet = deploy the same wasm, then build the web app with `VITE_NETWORK=mainnet VITE_CONTRACT_ID=… VITE_READ_ACCOUNT=…` (mainnet USDC/XLM SAC ids are already in `web/src/config.ts`). The test-wallet button is disabled on mainnet.

## Honest limitations / not done yet

- **Testnet only.** Not deployed to mainnet yet and the contract is **not audited**.
- The recorded demo pays in **XLM**, because the Friendbot-funded test wallet cannot get testnet USDC automatically. The USDC path (asset selector, trustline button, SAC transfer) is implemented and uses the same contract code, but was not exercised in the video.
- Real browser-extension wallets (Varial/Freighter etc.) are integrated through Stellar Wallets Kit following its docs, but our automated tests can't drive an extension, so that path was **not tested end-to-end in CI** — only the test-wallet path was.
- Escrow has no third-party arbitration: the buyer can release, the seller can refund, and the seller can claim after the review window. A buyer who never receives the goods must open a dispute *before* the window ends off-chain. Arbitration / dispute flag is on the roadmap.
- The UI loads the newest 50 invoices per wallet (contract supports pagination; UI paging not built).
- UI is English-only for now (Spanish next).

## Roadmap

Spanish UI · dispute flag + optional arbiter address · email/Telegram notifications from contract events · fiat on-ramp links · x402 so AI agents can pay Cobro invoices · mainnet launch.

## License

MIT
