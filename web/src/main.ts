import "./style.css";
import QRCode from "qrcode";
import { NET, tokenByContract } from "./config";
import { api, balance, addTrustline, fmt, parseAmount, prettyError, type Invoice } from "./chain";
import { connectBurner, connectKit, disconnect, restore, type Wallet } from "./wallet";

let wallet: Wallet | null = null;
const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const short = (a?: string) => (a ? a.slice(0, 4) + "…" + a.slice(-4) : "");
const txLink = (h: string) => '<a target="_blank" href="' + NET.explorer + "/tx/" + h + '">' + h.slice(0, 10) + "…</a>";
const accLink = (a: string) => '<a target="_blank" href="' + NET.explorer + "/account/" + a + '">' + short(a) + "</a>";
const payUrl = (id: number) => location.origin + location.pathname + "#/pay/" + id;
const when = (t: number) => (t ? new Date(t * 1000).toLocaleString() : "—");

function toast(html: string, kind: "ok" | "err" | "info" = "info", ms = 6000) {
  const el = $("#toast");
  el.innerHTML = html; el.className = "show " + kind;
  clearTimeout((el as any)._t); (el as any)._t = setTimeout(() => (el.className = ""), ms);
}

async function run<T>(btn: HTMLButtonElement | null, label: string, fn: () => Promise<T>): Promise<T | undefined> {
  const old = btn?.innerHTML;
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span> ' + label; }
  try { return await fn(); }
  catch (e: any) { toast("⚠️ " + esc(prettyError(String(e?.message ?? e))), "err", 9000); console.error(e); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = old!; } }
}

function renderWallet() {
  const el = $("#wallet");
  if (!wallet) {
    el.innerHTML = '<button id="connect" class="btn primary">Connect wallet</button>' +
      (NET.name === "testnet" ? ' <button id="burner" class="btn ghost" title="Testnet only: key stored in this browser, funded by Friendbot">Try with test wallet</button>' : "");
    $("#connect").onclick = () => run($("#connect") as HTMLButtonElement, "Connecting", async () => { wallet = await connectKit(); onWallet(); });
    const b = $("#burner"); if (b) b.onclick = () => run(b as HTMLButtonElement, "Funding", async () => { wallet = await connectBurner(); onWallet(); });
  } else {
    el.innerHTML = '<span class="pill">' + (wallet.kind === "burner" ? "🧪 test wallet " : "🔐 ") + short(wallet.address) +
      '</span> <button id="disc" class="btn ghost sm">Disconnect</button>';
    $("#disc").onclick = async () => { await disconnect(); wallet = null; onWallet(); };
  }
}
function onWallet() { renderWallet(); route(); }

// ---------- views ----------
function statusBadge(s: string) { return '<span class="badge ' + s.toLowerCase() + '">' + s + "</span>"; }
function amountOf(inv: Invoice) { const t = tokenByContract(inv.token); return fmt(inv.amount, t.decimals) + " " + t.symbol; }

async function viewHome() {
  const app = $("#app");
  app.innerHTML = '<section class="hero"><h1>Get paid in <span class="grad">USDC</span> with a link.</h1>' +
    '<p>Create an invoice, share the link or QR on WhatsApp, Instagram or email. The buyer pays from any Stellar wallet in seconds. ' +
    'Turn on <b>buyer protection</b> and the money waits in a Soroban escrow until the buyer confirms — or the review window ends.</p></section>' +
    '<div class="grid"><form id="create" class="card"><h2>New payment link</h2>' +
    '<label>What is it for?<input name="memo" maxlength="140" required placeholder="e.g. Trading course – lifetime access"></label>' +
    '<div class="row"><label class="grow">Amount<input name="amount" inputmode="decimal" required placeholder="25.00"></label>' +
    '<label>Asset<select name="token">' + NET.tokens.map((t) => '<option value="' + t.contract + '">' + t.symbol + "</option>").join("") + "</select></label></div>" +
    '<label class="check"><input type="checkbox" name="escrow"> Buyer protection (escrow)</label>' +
    '<label class="escrow-only">Buyer review window<select name="review"><option value="86400">1 day</option><option value="259200" selected>3 days</option><option value="604800">7 days</option><option value="1209600">14 days</option></select></label>' +
    '<label>Link expires<select name="expires"><option value="0">Never</option><option value="86400">In 24 hours</option><option value="604800">In 7 days</option><option value="2592000">In 30 days</option></select></label>' +
    '<button class="btn primary wide" id="create-btn">' + (wallet ? "Create link" : "Connect a wallet to create") + "</button>" +
    '<div id="created"></div></form>' +
    '<div class="card"><div class="row between"><h2>Your invoices</h2><div><button class="btn ghost sm" id="csv">Export CSV</button> <button class="btn ghost sm" id="refresh">↻</button></div></div><div id="mine" class="list">' +
    (wallet ? '<p class="muted">Loading…</p>' : '<p class="muted">Connect a wallet to see invoices you created.</p>') + "</div></div></div>";

  const form = $("#create") as HTMLFormElement;
  const syncEscrow = () => form.classList.toggle("escrow", (form.elements.namedItem("escrow") as HTMLInputElement).checked);
  form.onchange = syncEscrow; syncEscrow();
  form.onsubmit = (e) => {
    e.preventDefault();
    const btn = $("#create-btn") as HTMLButtonElement;
    if (!wallet) { $("#connect")?.click(); return; }
    const fd = new FormData(form);
    const token = tokenByContract(String(fd.get("token")));
    run(btn, "Creating", async () => {
      const amount = parseAmount(String(fd.get("amount")), token.decimals);
      const review = fd.get("escrow") ? Number(fd.get("review")) : 0;
      const exp = Number(fd.get("expires")); const expiresAt = exp ? Math.floor(Date.now() / 1000) + exp : 0;
      const r = await api.create(wallet!.address, wallet!.sign, token.contract, amount, String(fd.get("memo")).trim(), review, expiresAt);
      const id = Number(r.value);
      const url = payUrl(id);
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: "#fafafa", light: "#09090b" } });
      $("#created").innerHTML = '<div class="share"><img src="' + qr + '" alt="QR"><div><b>Invoice #' + id + ' created</b> · tx ' + txLink(r.hash) +
        '<input readonly value="' + url + '" id="link"><div class="row"><button type="button" class="btn sm" id="copy">Copy link</button>' +
        '<a class="btn sm" target="_blank" href="https://wa.me/?text=' + encodeURIComponent("Pay " + fmt(amount, token.decimals) + " " + token.symbol + " — " + String(fd.get("memo")) + ": " + url) + '">Share on WhatsApp</a>' +
        '<a class="btn sm ghost" href="#/pay/' + id + '">Open</a></div></div></div>';
      $("#copy").onclick = () => { navigator.clipboard.writeText(url); toast("Link copied", "ok", 2000); };
      form.reset(); syncEscrow(); loadMine();
      toast("✅ Payment link #" + id + " is live on Stellar " + NET.name, "ok");
    });
  };
  $("#refresh").onclick = () => loadMine();
  $("#csv").onclick = () => exportCsv();
  if (wallet) loadMine();
}

let mineCache: Invoice[] = [];
async function loadMine() {
  if (!wallet) return;
  const el = $("#mine");
  try {
    mineCache = await api.byMerchant(wallet.address);
    if (!mineCache.length) { el.innerHTML = '<p class="muted">No invoices yet. Create your first payment link.</p>'; return; }
    const paid = mineCache.filter((i) => i.status === "Paid" || i.status === "Released");
    const totals = new Map<string, bigint>();
    for (const i of paid) totals.set(i.token, (totals.get(i.token) ?? 0n) + i.amount);
    const held = mineCache.filter((i) => i.status === "Escrowed").length;
    el.innerHTML = '<div class="stats">' + [...totals].map(([t, a]) => "<div><small>Received</small><b>" + fmt(a, tokenByContract(t).decimals) + " " + tokenByContract(t).symbol + "</b></div>").join("") +
      "<div><small>In escrow</small><b>" + held + "</b></div><div><small>Open links</small><b>" + mineCache.filter((i) => i.status === "Open").length + "</b></div></div>" +
      mineCache.map(invoiceRow).join("");
    bindRowActions(el, loadMine);
  } catch (e: any) { el.innerHTML = '<p class="err">' + esc(prettyError(String(e?.message ?? e))) + "</p>"; }
}

function invoiceRow(inv: Invoice) {
  const isMerchant = wallet?.address === inv.merchant, isPayer = wallet?.address === inv.payer;
  const now = Date.now() / 1000;
  const actions: string[] = ['<a class="btn sm ghost" href="#/pay/' + inv.id + '">View</a>'];
  if (inv.status === "Open" && isMerchant) actions.push('<button class="btn sm ghost" data-copy="' + inv.id + '">Copy link</button><button class="btn sm danger" data-act="cancel" data-id="' + inv.id + '">Cancel</button>');
  if (inv.status === "Escrowed" && isMerchant) {
    actions.push('<button class="btn sm danger" data-act="refund" data-id="' + inv.id + '">Refund</button>');
    if (now >= inv.paidAt + inv.reviewSecs) actions.push('<button class="btn sm primary" data-act="claim" data-id="' + inv.id + '">Claim</button>');
  }
  if (inv.status === "Escrowed" && isPayer) actions.push('<button class="btn sm primary" data-act="release" data-id="' + inv.id + '">Release funds</button>');
  return '<div class="inv"><div><b>#' + inv.id + "</b> " + esc(inv.memo) + '<div class="muted sm">' + when(inv.createdAt) +
    (inv.payer ? " · paid by " + accLink(inv.payer) : "") + (inv.reviewSecs ? " · 🛡 escrow" : "") + '</div></div><div class="right"><b>' + amountOf(inv) + "</b> " + statusBadge(inv.status) +
    '<div class="actions">' + actions.join("") + "</div></div></div>";
}

function bindRowActions(root: HTMLElement, reload: () => void) {
  root.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((b) => (b.onclick = () => { navigator.clipboard.writeText(payUrl(Number(b.dataset.copy))); toast("Link copied", "ok", 2000); }));
  root.querySelectorAll<HTMLButtonElement>("[data-act]").forEach((b) => (b.onclick = () => {
    const act = b.dataset.act as "cancel" | "refund" | "claim" | "release"; const id = Number(b.dataset.id);
    if ((act === "cancel" || act === "refund") && !confirm(act[0].toUpperCase() + act.slice(1) + " invoice #" + id + "?")) return;
    run(b, "Signing", async () => { const r = await api[act](wallet!.address, wallet!.sign, id); toast("✅ " + act + " done · tx " + txLink(r.hash), "ok"); reload(); });
  }));
}

function exportCsv() {
  if (!mineCache.length) return toast("Nothing to export yet");
  const rows = [["id", "memo", "amount", "asset", "status", "escrow_review_secs", "payer", "created_at", "paid_at"]];
  for (const i of mineCache) { const t = tokenByContract(i.token); rows.push([String(i.id), i.memo, fmt(i.amount, t.decimals).replace(/,/g, ""), t.symbol, i.status, String(i.reviewSecs), i.payer ?? "", new Date(i.createdAt * 1000).toISOString(), i.paidAt ? new Date(i.paidAt * 1000).toISOString() : ""]); }
  const csv = rows.map((r) => r.map((c) => '"' + c.replace(/"/g, '""') + '"').join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "cobro-invoices-" + NET.name + ".csv"; a.click();
}

async function viewPay(id: number) {
  const app = $("#app");
  app.innerHTML = '<div class="card pay"><p class="muted">Loading invoice #' + id + "…</p></div>";
  let inv: Invoice;
  try { inv = await api.get(id); } catch (e: any) { app.innerHTML = '<div class="card pay"><h2>Invoice #' + id + '</h2><p class="err">' + esc(prettyError(String(e?.message ?? e))) + "</p></div>"; return; }
  const t = tokenByContract(inv.token);
  const now = Date.now() / 1000;
  const expired = inv.status === "Open" && inv.expiresAt && now > inv.expiresAt;
  const isPayer = wallet?.address === inv.payer, isMerchant = wallet?.address === inv.merchant;
  let body = "";
  if (inv.status === "Open" && !expired) {
    body = isMerchant ? '<p class="muted">This is your own invoice. Share this page with your customer:</p><div class="row"><input readonly value="' + payUrl(id) + '"><button class="btn sm" id="copy">Copy</button></div><div id="qr"></div>'
      : wallet ? '<div id="bal" class="muted sm"></div><button class="btn primary wide big" id="pay">Pay ' + fmt(inv.amount, t.decimals) + " " + t.symbol + "</button>"
      : '<button class="btn primary wide big" id="pay-connect">Connect wallet to pay</button>' + (NET.name === "testnet" ? '<button class="btn ghost wide" id="pay-burner">Try with a test wallet</button>' : "");
  } else if (expired) body = '<p class="err">This payment link expired on ' + when(inv.expiresAt) + ".</p>";
  else if (inv.status === "Escrowed") {
    const ends = inv.paidAt + inv.reviewSecs;
    body = '<p>🛡 Paid on ' + when(inv.paidAt) + '. Funds are held in escrow by the contract.</p><p class="muted sm">Buyer review window ends ' + when(ends) + ". After that the seller can claim the funds.</p>" +
      (isPayer ? '<button class="btn primary wide" data-act="release" data-id="' + id + '">I received it — release funds</button>' : "") +
      (isMerchant ? '<button class="btn danger wide" data-act="refund" data-id="' + id + '">Refund buyer</button>' + (now >= ends ? '<button class="btn primary wide" data-act="claim" data-id="' + id + '">Claim funds</button>' : "") : "");
  } else body = "<p>" + ({ Paid: "✅ Paid on " + when(inv.paidAt) + " by " + accLink(inv.payer!), Released: "✅ Paid and released to the seller.", Refunded: "↩️ Refunded to the buyer.", Cancelled: "This invoice was cancelled by the seller." } as any)[inv.status] + "</p>";

  app.innerHTML = '<div class="card pay"><div class="row between"><span class="muted">Invoice #' + id + "</span>" + statusBadge(expired ? "Expired" : inv.status) + "</div>" +
    '<div class="amount">' + fmt(inv.amount, t.decimals) + " <span>" + t.symbol + "</span></div><h2>" + esc(inv.memo) + "</h2>" +
    '<dl><dt>Pay to</dt><dd>' + accLink(inv.merchant) + "</dd><dt>Protection</dt><dd>" + (inv.reviewSecs ? "🛡 Escrow · " + Math.round(inv.reviewSecs / 86400) + " day review" : "Direct payment") + "</dd>" +
    (inv.expiresAt ? "<dt>Expires</dt><dd>" + when(inv.expiresAt) + "</dd>" : "") + "<dt>Network</dt><dd>Stellar " + NET.name + "</dd></dl>" +
    '<div id="paybox">' + body + '</div><div id="receipt"></div></div>';

  $("#copy") && ($("#copy").onclick = () => { navigator.clipboard.writeText(payUrl(id)); toast("Link copied", "ok", 2000); });
  if ($("#qr")) $("#qr").innerHTML = '<img class="qr" src="' + (await QRCode.toDataURL(payUrl(id), { margin: 1, width: 220, color: { dark: "#fafafa", light: "#09090b" } })) + '">';
  $("#pay-connect") && ($("#pay-connect").onclick = () => run($("#pay-connect") as HTMLButtonElement, "Connecting", async () => { wallet = await connectKit(); onWallet(); }));
  $("#pay-burner") && ($("#pay-burner").onclick = () => run($("#pay-burner") as HTMLButtonElement, "Funding", async () => { wallet = await connectBurner(); onWallet(); }));
  bindRowActions($("#paybox"), () => viewPay(id));
  if ($("#pay") && wallet) {
    const bal = await balance(t, wallet.address);
    if (bal === null && t.classic) {
      $("#bal").innerHTML = "Your wallet can't hold " + t.symbol + ' yet. <button class="btn sm" id="trust">Enable ' + t.symbol + "</button>";
      $("#trust").onclick = () => run($("#trust") as HTMLButtonElement, "Signing", async () => { await addTrustline(wallet!.address, wallet!.sign, t); toast(t.symbol + " enabled", "ok"); viewPay(id); });
    } else if (bal !== null) $("#bal").innerHTML = "Your balance: " + fmt(bal, t.decimals) + " " + t.symbol + (bal < inv.amount ? ' <span class="err">— not enough</span>' : "");
    $("#pay").onclick = () => run($("#pay") as HTMLButtonElement, "Confirm in wallet", async () => {
      const r = await api.pay(wallet!.address, wallet!.sign, id);
      await viewPay(id);
      $("#receipt").innerHTML = '<div class="ok-box">✅ Payment confirmed on Stellar · tx ' + txLink(r.hash) + "</div>";
    });
  }
}

async function viewPayments() {
  const app = $("#app");
  app.innerHTML = '<div class="card"><h2>My payments</h2><p class="muted sm">Invoices you paid. Release escrowed funds once you receive what you bought.</p><div id="paid" class="list">' + (wallet ? "Loading…" : "Connect a wallet first.") + "</div></div>";
  if (!wallet) return;
  try {
    const list = await api.byPayer(wallet.address);
    $("#paid").innerHTML = list.length ? list.map(invoiceRow).join("") : '<p class="muted">No payments yet.</p>';
    bindRowActions($("#paid"), viewPayments);
  } catch (e: any) { $("#paid").innerHTML = '<p class="err">' + esc(prettyError(String(e?.message ?? e))) + "</p>"; }
}

function viewAbout() {
  $("#app").innerHTML = '<div class="card prose"><h2>How Cobro works</h2><ol>' +
    "<li><b>Create</b> — the seller signs a <code>create</code> call on the Cobro Soroban contract: asset, amount, memo, optional escrow window and expiry. Nothing is custodied by us; there is no backend.</li>" +
    "<li><b>Share</b> — every invoice has a permanent link and QR (<code>#/pay/&lt;id&gt;</code>). Send it on WhatsApp, Instagram, email or print it.</li>" +
    "<li><b>Pay</b> — the buyer connects any Stellar wallet (Varial/Freighter, xBull, Lobstr, Albedo, Hana, Ledger, WalletConnect…) and signs <code>pay</code>. Direct invoices settle to the seller instantly; escrow invoices are held by the contract.</li>" +
    "<li><b>Settle</b> — in escrow the buyer can <code>release</code> at any time, the seller can <code>refund</code>, and if the buyer goes silent the seller can <code>claim</code> after the review window.</li></ol>" +
    "<p>Contract: <a target=\"_blank\" href=\"" + NET.explorer + "/contract/" + NET.contractId + "\"><code>" + NET.contractId + "</code></a> on Stellar " + NET.name + ".</p>" +
    '<p class="muted">The “test wallet” button creates a key stored only in your browser and funds it with Friendbot. It exists only on testnet so you can try the flow without an extension.</p></div>';
}

function route() {
  const h = location.hash || "#/";
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("active", a.getAttribute("href") === h));
  const m = h.match(/^#\/pay\/(\d+)/);
  if (m) return viewPay(Number(m[1]));
  if (h.startsWith("#/payments")) return viewPayments();
  if (h.startsWith("#/about")) return viewAbout();
  return viewHome();
}

$("#net").textContent = NET.name;
const cl = $("#contract-link") as HTMLAnchorElement; cl.href = NET.explorer + "/contract/" + NET.contractId; cl.textContent = short(NET.contractId);
window.addEventListener("hashchange", route);
renderWallet(); route();
restore().then((w) => { if (w) { wallet = w; onWallet(); } });
