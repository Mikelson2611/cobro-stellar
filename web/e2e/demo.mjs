// End-to-end demo against a live Cobro deployment on Stellar testnet, recorded with Chrome screencast.
// Flow: seller creates a USDC escrow link with an arbiter -> buyer enables USDC, swaps XLM->USDC on the DEX, pays,
// opens a dispute -> arbiter resolves 50/50 -> seller dashboard (EN + ES).
// Usage: APP_URL=https://mikelson2611.github.io/cobro-stellar/ OUT=../video CHROME=/usr/bin/google-chrome node e2e/demo.mjs
import puppeteer from "puppeteer-core";
import fs from "node:fs";
const APP = process.env.APP_URL ?? "http://localhost:4173/";
const OUT = process.env.OUT ?? "./video";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true,
  args: ["--no-sandbox", "--window-size=1280,800", "--hide-scrollbars", "--lang=en-US"], defaultViewport: { width: 1280, height: 800 },
});
async function newPage() {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.confirm = () => true; if (!localStorage.getItem("cobro.lang")) localStorage.setItem("cobro.lang", "en"); });
  p.on("console", (m) => m.type() === "error" && log("console:", m.text().slice(0, 200)));
  return p;
}
async function type(p, sel, text, delay = 40) { await p.click(sel, { clickCount: 3 }); await p.type(sel, text, { delay }); }
async function caption(p, text) {
  await p.evaluate((t) => {
    let el = document.getElementById("demo-cap");
    if (!el) { el = document.createElement("div"); el.id = "demo-cap"; el.style.cssText = "position:fixed;bottom:24px;left:24px;z-index:99;background:#7c5cff;color:#fff;padding:12px 18px;border-radius:12px;font:600 17px Inter,system-ui;box-shadow:0 8px 30px rgba(0,0,0,.5);max-width:520px"; document.body.appendChild(el); }
    el.textContent = t;
  }, text);
}
const segs = [];
async function rec(p, name) { const r = await p.screencast({ path: OUT + "/" + name + ".webm" }); segs.push(name); return r; }
const badge = (p, txt) => p.waitForFunction((t) => document.querySelector(".pay .badge")?.textContent === t, { timeout: 120000 }, txt);

// Arbiter wallet (a friend / partner both sides trust)
const arb = await newPage();
await arb.goto(APP + "#/arbitrate", { waitUntil: "networkidle2" });
await arb.click("#burner");
await arb.waitForSelector("#arb-addr", { timeout: 60000 });
const arbAddr = await arb.$eval("#arb-addr", (e) => e.textContent.trim());
log("arbiter", arbAddr);

// Seller
const seller = await newPage();
let r = await rec(seller, "1-seller");
await seller.goto(APP, { waitUntil: "networkidle2" });
await caption(seller, "Cobro: get paid in USDC with a link — Spanish & English");
await sleep(2000);
await seller.click("#lang"); await sleep(2200); await seller.click("#lang"); await sleep(800);
await seller.click("#burner");
await seller.waitForSelector("#me", { timeout: 60000 });
await caption(seller, "Seller: USDC invoice with buyer protection + a trusted arbiter");
await type(seller, "input[name=memo]", "Landing page - 50% deposit");
await type(seller, "input[name=amount]", "5");
await seller.select("select[name=token]", await seller.$$eval("select[name=token] option", (o) => o.find((x) => x.textContent === "USDC").value));
await seller.click("input[name=escrow]");
await type(seller, "input[name=arbiter]", arbAddr, 5);
await sleep(1200);
await seller.click("#create-btn");
await seller.waitForSelector("#created .share", { timeout: 150000 });
const link = await seller.$eval("#link", (e) => e.value);
log("link", link);
await caption(seller, "Link + QR ready for WhatsApp (seller's USDC trustline was added automatically)");
await sleep(4000);
await r.stop();

// Buyer
const buyer = await newPage();
r = await rec(buyer, "2-buyer");
await buyer.goto(link, { waitUntil: "networkidle2" });
await buyer.waitForSelector(".amount");
await caption(buyer, "Buyer opens the link: escrow + arbiter shown up front");
await sleep(2500);
await buyer.click("#pay-burner");
await buyer.waitForSelector("#trust", { timeout: 60000 });
await caption(buyer, "New wallet can't hold USDC yet -> one click to enable it");
await sleep(1500);
await buyer.click("#trust");
await buyer.waitForSelector("#swap", { timeout: 90000 });
await caption(buyer, "No USDC? Swap XLM -> USDC on the Stellar DEX, in-app");
await sleep(2000);
await buyer.click("#swap");
await buyer.waitForFunction(() => !document.querySelector("#swap") && /5(\.0+)? USDC/.test(document.querySelector("#bal")?.textContent ?? ""), { timeout: 90000 });
await sleep(1500);
await caption(buyer, "Pay 5 USDC into the Soroban escrow");
await buyer.click("#pay");
await buyer.waitForSelector(".ok-box", { timeout: 90000 });
const payTx = await buyer.$eval(".ok-box a", (a) => a.href);
log("pay", payTx);
await sleep(3000);
await caption(buyer, "Delivery has a problem -> buyer opens a dispute (funds freeze)");
await sleep(1500);
await buyer.click("[data-act=dispute]");
await badge(buyer, "Disputed");
await sleep(3000);
await r.stop();

// Arbiter resolves
r = await rec(arb, "3-arbiter");
await arb.reload({ waitUntil: "networkidle2" });
await arb.waitForSelector("#lst .inv", { timeout: 60000 });
await caption(arb, "Arbiter sees the disputed invoice");
await sleep(2500);
await arb.goto(link, { waitUntil: "networkidle2" });
await arb.waitForSelector("#resolve", { timeout: 60000 });
await caption(arb, "Arbiter splits it: 50% back to buyer, 50% to seller");
await arb.select("#split", "5000");
await sleep(1500);
await arb.click("#resolve");
await badge(arb, "Resolved");
const resolveTx = await arb.$eval(".ok-box a", (a) => a.href).catch(() => "");
log("resolve", resolveTx);
await sleep(3500);
await r.stop();

// Seller dashboard
r = await rec(seller, "4-dashboard");
await seller.goto(APP, { waitUntil: "networkidle2" });
await seller.waitForSelector("#mine .inv", { timeout: 60000 });
await caption(seller, "Seller dashboard: received, escrow, disputes, CSV export");
await sleep(3500);
await seller.click("#lang");
await seller.waitForSelector("#mine .inv", { timeout: 60000 });
await caption(seller, "Todo en español para nuestros clientes en RD y LatAm");
await sleep(3500);
await r.stop();

fs.writeFileSync(OUT + "/run.json", JSON.stringify({ link, payTx, resolveTx, arbiter: arbAddr, segs, at: new Date().toISOString() }, null, 2));
await browser.close();
log("done");
