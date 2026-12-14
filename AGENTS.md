# AGENTS.md

- Contract: `contracts/cobro` (Rust/Soroban). Test: `cargo test`. Build wasm: `stellar contract build`.
- Web: `cd web && npm install && npm run dev` (uses deployed testnet contract by default). Type-check + build: `npm run build`.
- E2E demo: `cd web && APP_URL=<url> node e2e/demo.mjs` (needs Chrome; set CHROME).
- Deployed testnet contract: CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC (v2)
- No secrets are required; never commit keys.
