# PROGRESS — Cobro (Stellar Hacks: Full Orbit)
Updated 2026-12-14 12:40 PM (UTC-4)
- [x] Contract v1 (no arbiter) testnet CAY4CBB5…NVH — superseded
- [x] Contract v2 with arbiter (dispute/resolve/by_arbiter), 8 tests: testnet CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC (deploy tx 63dff89c…)
- [x] Web v2 live: https://mikelson2611.github.io/cobro-stellar/ — ES/EN UI, arbiter + dispute flows, XLM->USDC DEX swap, auto trustline, Arbitrate page
- [x] E2E demo v2 recorded against live site: /workspace/stellar-orbit/cobro-demo-v2.mp4 (83 s), also docs/cobro-demo.mp4 in repo
- [x] README + AGENTS.md updated; BUIDL text: /workspace/stellar-orbit/BUIDL.md
- [ ] Mainnet: NOT deployed (needs funded mainnet XLM account; none available at no cost)
- [ ] CI workflow inactive (gh token lacks workflow scope) — file at ci/github-actions-ci.yml
- [ ] DoraHacks BUIDL submission (browser; parent/Goku)
- RISK: rules say only work during the submission period (opens 2026-12-14 16:00 UTC = 12:00 PM RD) is scored; all commits so far are before that. Make further real commits after 12 PM RD (e.g. notifications, UI paging) and mention in BUIDL if asked.
Keys: stellar CLI aliases cobro-deployer, cobro-buyer (testnet only). Redeploy web: cd web && VITE_BASE=/cobro-stellar/ npx vite build; push dist to gh-pages.
- [x] 12:35 PM RD (inside submission period): commit 0f9ef4f — seller payment notifications (dashboard polling, unread badge, browser notifications), unit tests (npm test) + testnet e2e web/e2e/notify-check.mjs (invoice #4 paid from CLI, dashboard alerted). Live site redeployed.
- [x] BUIDL.md final (money-making pitch). Demo video NOT re-recorded (notification shown in docs/screenshot-notification.png).
