# 💸 Cobro — payment links & buyer-protected escrow on Stellar

**Get paid in USDC (or XLM, EURC, any Stellar asset) with a link.** Create an invoice, share the link or QR on WhatsApp / Instagram / email, and the buyer pays from any Stellar wallet in seconds. Turn on **buyer protection** and the money waits in a Soroban escrow until the buyer confirms delivery — or the review window ends and the seller claims it. Add a **trusted arbiter** and the buyer can open a dispute; the arbiter splits the escrow. No USDC? The buyer swaps XLM→USDC on the Stellar DEX right on the pay page. UI in **Spanish and English**.

- **Live app (testnet):** https://mikelson2611.github.io/cobro-stellar/
- **Contract v2 (Stellar testnet):** [CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC](https://stellar.expert/explorer/testnet/contract/CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC) (v1 without arbiter, kept for history: `CAY4CBB54OCSEYCQH6W6ESBEMAJ6X27HJKCVMHYORAQEEMK5QA5XUNVH`)
- **Demo video (83 s, recorded headless against the live app, real testnet txs):** [docs/cobro-demo.mp4](docs/cobro-demo.mp4) — USDC escrow link with arbiter → buyer enables USDC → swaps XLM→USDC on the DEX → pays → opens dispute → arbiter resolves 50/50 → seller dashboard in EN and ES.

## Who it is for

Freelancers, creators and small online sellers — especially in Latin America — who sell through social media and chat, and get paid today with bank transfers, PayPal (high fees, frozen funds) or by pasting a raw crypto address into WhatsApp. We built Cobro because we are those people: we sell a digital course and freelance dev gigs from the Dominican Republic and want one link that says *what* is being paid, *how much*, *in which asset*, and shows a verifiable on-chain receipt.

Escrow mode solves the "who pays first?" problem between strangers on social commerce: the buyer pays, the seller sees the funds are locked on-chain, delivers, and the buyer releases. If the buyer disappears, the seller can claim after the review window; if the seller can't deliver, they refund in one click.

## What works today (all verifiable on testnet)

| Feature | Status |
|---|---|
| Soroban contract: `create / pay / release / claim / refund / cancel / dispute / resolve / get / count / by_merchant / by_payer / by_arbiter` | ✅ deployed, 8 unit tests |
| Optional arbiter: buyer opens a dispute inside the review window, funds freeze (seller can't claim), arbiter splits 0–100% | ✅ |
| Pay with XLM when the invoice is in USDC: in-app swap through the Stellar DEX (`pathPaymentStrictReceive`, 2% max slippage) | ✅ (testnet DEX) |
| Seller automatically gets the USDC trustline when creating a USDC link (otherwise payments would fail) | ✅ |
| Payment notifications: while the app is open the seller's invoices are re-read from the contract every 20 s; new payments, escrow deposits, disputes and settlements trigger an in-app alert, a counter on the nav, highlighted rows and (opt-in) a browser notification | ✅ unit tests + testnet e2e (`web/e2e/notify-check.mjs`) |
| Spanish / English UI (auto-detects browser language, toggle in header) | ✅ |
| Arbitrate page: every invoice where you are the arbiter | ✅ |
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

### Verifiable transactions (testnet)
- Contract v2 deploy: [63dff89c…](https://stellar.expert/explorer/testnet/tx/63dff89cda29ac08dc54dd5d51832099fb255590f46e4bda61a0df3aa68fc9e4)
- Invoice #3 (5 USDC, escrow + arbiter) paid from the live app: [f0b88246…](https://stellar.expert/explorer/testnet/tx/f0b88246c5ab3cc154471253243f5e93ef1eef0051f755fdffe01aa4dccde7b2)
- Invoice #3 dispute resolved 50/50 by the arbiter: [05417926…](https://stellar.expert/explorer/testnet/tx/054179262299fdf8b8ce92a580dfc0c8039a72e71e501641067da98847b65280)
- Invoice #2 same flow from the local e2e run: pay [82a9547e…](https://stellar.expert/explorer/testnet/tx/82a9547edf747f1f574894372a01d4298625abb35a37026df1a9e455a35f87d6), resolve [362cbb1c…](https://stellar.expert/explorer/testnet/tx/362cbb1cfddc5f0d0e3583f7a79c103fabbf1262114772b85d6fa4cb6a0976a3)
- v1 contract deploy: [f58f64c1…](https://stellar.expert/explorer/testnet/tx/f58f64c1141a3a692506b35930b0d4dd0436df893590563b54c2b822d51addd1)

## How it works

```
Seller ──create(token, amount, memo, review_secs, expires_at)──► Cobro contract ──► invoice #id
                                                                    │
Buyer opens  …/#/pay/<id>  ──pay(id, payer)──►  review_secs == 0 ──► token.transfer(buyer → seller)      status=Paid
                                               review_secs  > 0 ──► token.transfer(buyer → contract)    status=Escrowed
Escrowed:  buyer.release(id)            → seller gets funds     status=Released
           seller.refund(id)            → buyer gets funds back status=Refunded
           seller.claim(id) after window→ seller gets funds     status=Released
           buyer.dispute(id) inside window (needs arbiter) → status=Disputed (claim blocked)
Disputed:  arbiter.resolve(id, refund_bps) → split buyer/seller status=Resolved
           buyer.release / seller.refund still allowed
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
# 1. Contract tests + web unit tests
cargo test
(cd web && npm install && npm test)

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

- **Testnet only — not on mainnet.** Deploying needs a funded Stellar mainnet account and we don't hold any XLM; we chose not to spend money before judging. The contract has no admin and no network-specific code, so mainnet = same wasm + env vars (see below). The contract is **not audited**.
- The XLM→USDC swap uses Circle's testnet USDC and the testnet DEX order book; on mainnet the same path-payment code uses real liquidity.
- Real browser-extension wallets (Varial/Freighter etc.) are integrated through Stellar Wallets Kit following its docs, but our automated e2e can't drive an extension, so only the built-in **testnet test-wallet** path is tested end-to-end.
- The arbiter is a person the seller names (a partner, a marketplace, a friend both sides trust). The buyer sees the arbiter on the pay page *before* paying. There is no decentralized arbitration; if there is no arbiter, disputes are off-chain and the seller can claim after the window.
- The UI loads the newest 50 invoices per wallet (contract supports pagination; UI paging not built).
- Notifications only work while a Cobro tab is open (no push server / service worker yet, by design: no backend). Telegram/email alerts are on the roadmap.

## Roadmap

Telegram/email notifications from contract events · fiat on/off-ramp links (SEP-24 anchors) · x402 so AI agents can pay Cobro invoices · recurring invoices · mainnet launch.

## License

MIT
