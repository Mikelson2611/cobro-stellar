// End-to-end demo against the live app on Stellar testnet, recorded with Chrome screencast.
// Usage: APP_URL=https://mikelson2611.github.io/cobro-stellar/ OUT=../video node e2e/demo.mjs
import puppeteer from "puppeteer-core";
import fs from "node:fs";
const APP = process.env.APP_URL ?? "http://localhost:4173/";
const OUT = process.env.OUT ?? "./video";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--window-size=1280,800", "--hide-scrollbars"],
  defaultViewport: { width: 1280, height: 800 },
});
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
async function newPage() {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.confirm = () => true; });
  p.on("console", (m) => m.type() === "error" && log("console:", m.text()));
  return p;
}
async function type(p, sel, text) { await p.click(sel, { clickCount: 3 }); await p.type(sel, text, { delay: 45 }); }
async function caption(p, text) {
  await p.evaluate((t) => {
    let el = document.getElementById("demo-cap");
    if (!el) { el = document.createElement("div"); el.id = "demo-cap"; el.style.cssText = "position:fixed;top:70px;right:20px;z-index:99;background:#7c5cff;color:#fff;padding:10px 16px;border-radius:12px;font:600 16px Inter,system-ui;box-shadow:0 8px 30px rgba(0,0,0,.5);max-width:420px"; document.body.appendChild(el); }
    el.textContent = t;
  }, text);
}

// ---- Seller ----
const seller = await newPage();
const rec1 = await seller.screencast({ path: OUT + "/1-seller.webm" });
await seller.goto(APP, { waitUntil: "networkidle2" });
await caption(seller, "Seller: create a payment link on Stellar");
await sleep(2500);
await seller.click("#burner");
await seller.waitForSelector(".pill", { timeout: 60000 });
const sellerAddr = await seller.$eval(".pill", (e) => e.textContent);
log("seller", sellerAddr);
await sleep(1200);
await type(seller, "input[name=memo]", "Trading course - lifetime access");
await type(seller, "input[name=amount]", "12.5");
await seller.select("select[name=token]", (await seller.$$eval("select[name=token] option", (o) => o.find((x) => x.textContent === "XLM").value)));
await seller.click("input[name=escrow]");
await caption(seller, "Buyer protection ON: funds wait in a Soroban escrow");
await sleep(1500);
await seller.click("#create-btn");
await seller.waitForSelector("#created .share", { timeout: 90000 });
const link = await seller.$eval("#link", (e) => e.value);
log("link", link);
await caption(seller, "Link + QR ready to share on WhatsApp / Instagram");
await sleep(4000);
await seller.evaluate(() => document.querySelector("#mine")?.scrollIntoView({ behavior: "smooth" }));
await sleep(2500);
await rec1.stop();

// ---- Buyer ----
const buyer = await newPage();
const rec2 = await buyer.screencast({ path: OUT + "/2-buyer.webm" });
await buyer.goto(link, { waitUntil: "networkidle2" });
await buyer.waitForSelector(".amount");
await caption(buyer, "Buyer opens the link");
await sleep(3000);
await buyer.click("#pay-burner");
await buyer.waitForSelector("#pay", { timeout: 60000 });
await caption(buyer, "Connect a wallet (test wallet here) and pay");
await sleep(2500);
await buyer.click("#pay");
await buyer.waitForSelector(".ok-box", { timeout: 90000 });
const payTx = await buyer.$eval(".ok-box a", (a) => a.href);
log("pay tx", payTx);
await caption(buyer, "Paid on-chain. Money is held in escrow");
await sleep(4000);
await caption(buyer, "Buyer got the course -> releases funds to seller");
await buyer.click("[data-act=release]");
await buyer.waitForFunction(() => document.querySelector(".badge")?.textContent === "Released", { timeout: 90000 });
await sleep(3500);
await rec2.stop();

// ---- Seller dashboard ----
const rec3 = await seller.screencast({ path: OUT + "/3-dashboard.webm" });
await seller.goto(APP, { waitUntil: "networkidle2" });
await seller.waitForSelector("#mine .inv", { timeout: 60000 });
await caption(seller, "Seller dashboard: received, in escrow, open links, CSV export");
await sleep(5000);
await rec3.stop();
fs.writeFileSync(OUT + "/run.json", JSON.stringify({ link, payTx, seller: sellerAddr, at: new Date().toISOString() }, null, 2));
await browser.close();
log("done");
