// Checks seller notifications end-to-end on testnet: seller (browser) creates a link, a CLI buyer pays it,
// the open dashboard must show the "Payment received" alert without a reload.
// Usage: APP_URL=... BUYER_ALIAS=cobro-buyer node e2e/notify-check.mjs
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
const APP = process.env.APP_URL ?? "http://localhost:4173/";
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
const p = await b.newPage();
await p.evaluateOnNewDocument(() => localStorage.setItem("cobro.lang", "en"));
await p.goto(APP, { waitUntil: "networkidle2" });
await p.click("#burner"); await p.waitForSelector("#me", { timeout: 60000 });
await p.type("input[name=memo]", "Notification check"); await p.type("input[name=amount]", "1");
await p.select("select[name=token]", await p.$$eval("select[name=token] option", (o) => o.find((x) => x.textContent === "XLM").value));
await p.click("#create-btn"); await p.waitForSelector("#created .share", { timeout: 90000 });
const link = await p.$eval("#link", (e) => e.value); const id = link.split("/").pop();
await p.waitForSelector("#mine .inv", { timeout: 30000 });
const contract = process.env.CONTRACT ?? "CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC";
const buyer = execFileSync("stellar", ["keys", "address", process.env.BUYER_ALIAS ?? "cobro-buyer"]).toString().trim();
execFileSync("stellar", ["contract", "invoke", "--id", contract, "--source", process.env.BUYER_ALIAS ?? "cobro-buyer", "--network", "testnet", "--", "pay", "--id", id, "--payer", buyer], { stdio: "ignore" });
console.log("paid invoice", id, "from CLI");
await p.waitForFunction(() => /Payment received/.test(document.querySelector("#toast")?.textContent ?? ""), { timeout: 60000 });
await p.waitForSelector("#mine .inv.new", { timeout: 30000 });
console.log("OK: dashboard alerted:", await p.$eval("#toast", (e) => e.textContent));
await p.screenshot({ path: process.env.SHOT ?? "/tmp/notify.png" });
await b.close();
