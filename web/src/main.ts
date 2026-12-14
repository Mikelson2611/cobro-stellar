import "./style.css";
import QRCode from "qrcode";
import { StrKey } from "@stellar/stellar-sdk";
import { NET, tokenByContract } from "./config";
import { api, balance, addTrustline, fmt, parseAmount, prettyError, quoteSwap, swapXlmFor, type Invoice } from "./chain";
import { connectBurner, connectKit, disconnect, restore, type Wallet } from "./wallet";
import { lang, setLang, statusLabel, t } from "./i18n";
import { diffInvoices, snapshotKey, type NotifyEvent, type Snapshot } from "./notify";

let wallet: Wallet | null = null;
const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const short = (a?: string) => (a ? a.slice(0, 4) + "…" + a.slice(-4) : "");
const txLink = (h: string) => '<a target="_blank" href="' + NET.explorer + "/tx/" + h + '">' + h.slice(0, 10) + "…</a>";
const accLink = (a: string) => '<a target="_blank" href="' + NET.explorer + "/account/" + a + '">' + short(a) + "</a>";
const payUrl = (id: number) => location.origin + location.pathname + "#/pay/" + id;
const when = (ts: number) => (ts ? new Date(ts * 1000).toLocaleString(lang === "es" ? "es-DO" : "en-US") : "—");
const qrOf = (url: string) => QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: "#fafafa", light: "#09090b" } });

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
  finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = old!; } }
}

function renderHeader() {
  $("#nav").innerHTML = [["#/", t("navPaid")], ["#/payments", t("navPayments")], ["#/arbitrate", t("navArb")], ["#/about", t("navAbout")]]
    .map(([h, l]) => '<a href="' + h + '">' + l + "</a>").join("");
  const lb = $("#lang"); lb.textContent = lang === "es" ? "EN" : "ES";
  lb.onclick = () => { setLang(lang === "es" ? "en" : "es"); renderHeader(); renderWallet(); route(); };
}

function renderWallet() {
  const el = $("#wallet");
  if (!wallet) {
    el.innerHTML = '<button id="connect" class="btn primary">' + t("connect") + "</button>" +
      (NET.name === "testnet" ? ' <button id="burner" class="btn ghost" title="' + t("testTip") + '">' + t("tryTest") + "</button>" : "");
    $("#connect").onclick = () => run($("#connect") as HTMLButtonElement, t("connecting"), async () => { wallet = await connectKit(); onWallet(); });
    const b = $("#burner"); if (b) b.onclick = () => run(b as HTMLButtonElement, t("funding"), async () => { wallet = await connectBurner(); onWallet(); });
  } else {
    el.innerHTML = '<span class="pill" id="me" data-addr="' + wallet.address + '">' + (wallet.kind === "burner" ? "🧪 " + t("testWallet") + " " : "🔐 ") + short(wallet.address) +
      '</span> <button id="disc" class="btn ghost sm">' + t("disconnect") + "</button>";
    $("#disc").onclick = async () => { await disconnect(); wallet = null; onWallet(); };
  }
}
function onWallet() { renderWallet(); route(); startWatcher(); }

// ---------- payment notifications ----------
// While the app is open, re-read the seller's invoices from the contract every 20 s and tell them about
// new payments, escrow deposits, disputes and settlements (in-app toast + optional browser notification).
let watcher: number | undefined;
let unread = new Set<number>();
function startWatcher() {
  clearInterval(watcher); unread.clear(); renderUnread();
  if (!wallet) return;
  watcher = setInterval(() => { if (document.visibilityState === "visible") checkPayments().catch(() => {}); }, 20000) as unknown as number;
}
async function checkPayments(list?: Invoice[]) {
  if (!wallet) return;
  const key = snapshotKey(NET.name, wallet.address);
  const invoices = list ?? (await api.byMerchant(wallet.address));
  const raw = localStorage.getItem(key);
  const { events, next } = diffInvoices(raw ? (JSON.parse(raw) as Snapshot) : null, invoices);
  localStorage.setItem(key, JSON.stringify(next));
  if (!events.length) return;
  events.forEach(notifyEvent);
  if (!list && location.hash.replace(/^#\/?$/, "") === "" ) loadMine();
}
function notifyEvent(e: NotifyEvent) {
  unread.add(e.id); renderUnread();
  const tk = tokenByContract(e.invoice.token);
  const body = "#" + e.id + " · " + fmt(e.invoice.amount, tk.decimals) + " " + tk.symbol + " · " + e.invoice.memo;
  const title = t(("ev_" + e.kind) as any);
  toast("<b>" + title + "</b><br>" + esc(body), e.kind === "disputed" ? "err" : "ok", 9000);
  if ("Notification" in window && Notification.permission === "granted") {
    const n = new Notification("Cobro — " + title, { body, tag: "cobro-" + e.id + "-" + e.kind });
    n.onclick = () => { window.focus(); location.hash = "#/pay/" + e.id; };
  }
}
function renderUnread() {
  const a = document.querySelector('nav a[href="#/"]'); if (!a) return;
  a.querySelector(".dot")?.remove();
  if (unread.size) a.insertAdjacentHTML("beforeend", ' <span class="dot">' + unread.size + "</span>");
}
function notifButton(): string {
  if (!("Notification" in window)) return "";
  return '<button type="button" class="btn ghost sm" id="notif">' + (Notification.permission === "granted" ? t("notifActive") : t("notifOn")) + "</button> ";
}

function statusBadge(s: string) { return '<span class="badge ' + s.toLowerCase() + '">' + statusLabel(s) + "</span>"; }
function amountOf(inv: Invoice) { const tk = tokenByContract(inv.token); return fmt(inv.amount, tk.decimals) + " " + tk.symbol; }

/** Make sure the connected wallet can hold a classic asset (USDC, EURC): add the trustline if missing. */
async function ensureTrustline(contract: string) {
  const tk = tokenByContract(contract);
  if (!tk.classic || !wallet) return;
  if ((await balance(tk, wallet.address)) !== null) return;
  await addTrustline(wallet.address, wallet.sign, tk);
  toast("✅ " + tk.symbol + " " + t("enabledToReceive"), "ok");
}

// ---------- seller ----------
async function viewHome() {
  const app = $("#app");
  app.innerHTML = '<section class="hero"><h1>' + t("heroA") + '<span class="grad">USDC</span>' + t("heroB") + "</h1><p>" + t("heroP") + "</p></section>" +
    '<div class="grid"><form id="create" class="card"><h2>' + t("newLink") + "</h2>" +
    "<label>" + t("whatFor") + '<input name="memo" maxlength="140" required placeholder="' + t("memoPh") + '"></label>' +
    '<div class="row"><label class="grow">' + t("amount") + '<input name="amount" inputmode="decimal" required placeholder="25.00"></label>' +
    "<label>" + t("asset") + '<select name="token">' + NET.tokens.map((x) => '<option value="' + x.contract + '">' + x.symbol + "</option>").join("") + "</select></label></div>" +
    '<label class="check"><input type="checkbox" name="escrow"> ' + t("escrow") + "</label>" +
    '<label class="escrow-only">' + t("review") + '<select name="review"><option value="86400">' + t("d1") + '</option><option value="259200" selected>' + t("d3") + '</option><option value="604800">' + t("d7") + '</option><option value="1209600">' + t("d14") + "</option></select></label>" +
    '<label class="escrow-only">' + t("arbiter") + '<input name="arbiter" placeholder="G…" spellcheck="false" autocomplete="off"></label>' +
    "<label>" + t("expires") + '<select name="expires"><option value="0">' + t("never") + '</option><option value="86400">' + t("in24") + '</option><option value="604800">' + t("in7") + '</option><option value="2592000">' + t("in30") + "</option></select></label>" +
    '<button class="btn primary wide" id="create-btn">' + (wallet ? t("create") : t("connectToCreate")) + "</button>" +
    '<div id="created"></div></form>' +
    '<div class="card"><div class="row between"><h2>' + t("yourInvoices") + '</h2><div>' + notifButton() + '<button type="button" class="btn ghost sm" id="csv">' + t("exportCsv") + '</button> <button type="button" class="btn ghost sm" id="refresh">↻</button></div></div><div id="mine" class="list">' +
    (wallet ? '<p class="muted">' + t("loading") + "</p>" : '<p class="muted">' + t("connectToSee") + "</p>") + "</div></div></div>";

  const form = $("#create") as HTMLFormElement;
  const syncEscrow = () => form.classList.toggle("escrow", (form.elements.namedItem("escrow") as HTMLInputElement).checked);
  form.onchange = syncEscrow; syncEscrow();
  form.onsubmit = (e) => {
    e.preventDefault();
    const btn = $("#create-btn") as HTMLButtonElement;
    if (!wallet) { $("#connect")?.click(); return; }
    const fd = new FormData(form);
    const token = tokenByContract(String(fd.get("token")));
    run(btn, t("creating"), async () => {
      const amount = parseAmount(String(fd.get("amount")), token.decimals);
      const escrow = !!fd.get("escrow");
      const review = escrow ? Number(fd.get("review")) : 0;
      const arbiter = escrow ? String(fd.get("arbiter") ?? "").trim() : "";
      if (arbiter && !StrKey.isValidEd25519PublicKey(arbiter)) throw new Error(t("badArbiter"));
      const exp = Number(fd.get("expires")); const expiresAt = exp ? Math.floor(Date.now() / 1000) + exp : 0;
      await ensureTrustline(token.contract); // the seller must be able to receive the asset
      const memo = String(fd.get("memo")).trim();
      const r = await api.create(wallet!.address, wallet!.sign, token.contract, amount, memo, review, expiresAt, arbiter || undefined);
      const id = Number(r.value);
      const url = payUrl(id);
      $("#created").innerHTML = '<div class="share"><img src="' + (await qrOf(url)) + '" alt="QR"><div><b>' + t("invoice") + " #" + id + " " + t("created") + "</b> · tx " + txLink(r.hash) +
        '<input readonly value="' + url + '" id="link"><div class="row"><button type="button" class="btn sm" id="copy">' + t("copy") + "</button>" +
        '<a class="btn sm" target="_blank" href="https://wa.me/?text=' + encodeURIComponent(t("waPay") + " " + fmt(amount, token.decimals) + " " + token.symbol + " — " + memo + ": " + url) + '">' + t("whatsapp") + "</a>" +
        '<a class="btn sm ghost" href="#/pay/' + id + '">' + t("open") + "</a></div></div></div>";
      $("#copy").onclick = () => { navigator.clipboard.writeText(url); toast(t("copied"), "ok", 2000); };
      form.reset(); syncEscrow(); loadMine();
      toast("✅ " + t("live") + " " + NET.name + " (#" + id + ")", "ok");
    });
  };
  $("#refresh").onclick = () => loadMine();
  $("#csv").onclick = () => exportCsv();
  const nb = $("#notif");
  if (nb) nb.onclick = async () => {
    const p = await Notification.requestPermission();
    nb.textContent = p === "granted" ? t("notifActive") : t("notifOn");
    if (p === "denied") toast(t("notifBlocked"), "err");
  };
  if (wallet) loadMine();
}

let mineCache: Invoice[] = [];
let newIds = new Set<number>();
async function loadMine() {
  if (!wallet) return;
  const el = $("#mine");
  try {
    mineCache = await api.byMerchant(wallet.address);
    const fresh = new Set(unread); unread.clear(); renderUnread();
    await checkPayments(mineCache);
    for (const id of unread) fresh.add(id);
    unread.clear(); renderUnread();
    newIds = fresh;
    if (!mineCache.length) { el.innerHTML = '<p class="muted">' + t("noInvoices") + "</p>"; return; }
    const totals = new Map<string, bigint>();
    for (const i of mineCache) {
      let got = 0n;
      if (i.status === "Paid" || i.status === "Released") got = i.amount;
      if (i.status === "Resolved") got = i.amount - (i.amount * BigInt(i.refundBps)) / 10000n;
      if (got) totals.set(i.token, (totals.get(i.token) ?? 0n) + got);
    }
    const n = (s: string) => mineCache.filter((i) => i.status === s).length;
    el.innerHTML = '<div class="stats">' + [...totals].map(([tk, a]) => "<div><small>" + t("received") + "</small><b>" + fmt(a, tokenByContract(tk).decimals) + " " + tokenByContract(tk).symbol + "</b></div>").join("") +
      "<div><small>" + t("inEscrow") + "</small><b>" + n("Escrowed") + "</b></div><div><small>" + t("disputes") + "</small><b>" + n("Disputed") + "</b></div><div><small>" + t("openLinks") + "</small><b>" + n("Open") + "</b></div></div>" +
      mineCache.map(invoiceRow).join("");
    bindRowActions(el, loadMine);
  } catch (e: any) { el.innerHTML = '<p class="err">' + esc(prettyError(String(e?.message ?? e))) + "</p>"; }
}

function invoiceRow(inv: Invoice) {
  const me = wallet?.address;
  const isMerchant = me === inv.merchant, isPayer = me === inv.payer;
  const now = Date.now() / 1000;
  const actions: string[] = ['<a class="btn sm ghost" href="#/pay/' + inv.id + '">' + t("view") + "</a>"];
  if (inv.status === "Open" && isMerchant) actions.push('<button class="btn sm ghost" data-copy="' + inv.id + '">' + t("copy") + '</button><button class="btn sm danger" data-act="cancel" data-id="' + inv.id + '">' + t("cancel") + "</button>");
  if ((inv.status === "Escrowed" || inv.status === "Disputed") && isMerchant) actions.push('<button class="btn sm danger" data-act="refund" data-id="' + inv.id + '">' + t("refund") + "</button>");
  if (inv.status === "Escrowed" && isMerchant && now >= inv.paidAt + inv.reviewSecs) actions.push('<button class="btn sm primary" data-act="claim" data-id="' + inv.id + '">' + t("claim") + "</button>");
  if ((inv.status === "Escrowed" || inv.status === "Disputed") && isPayer) actions.push('<button class="btn sm primary" data-act="release" data-id="' + inv.id + '">' + t("release") + "</button>");
  return '<div class="inv' + (newIds.has(inv.id) ? " new" : "") + '"><div><b>#' + inv.id + "</b> " + (newIds.has(inv.id) ? '<span class="badge open">' + t("isNew") + "</span> " : "") + esc(inv.memo) + '<div class="muted sm">' + when(inv.createdAt) +
    (inv.payer ? " · " + t("paidBy") + " " + accLink(inv.payer) : "") + (inv.reviewSecs ? " · 🛡 " + t("escrowTag") : "") + (inv.arbiter ? " · ⚖️ " + short(inv.arbiter) : "") +
    '</div></div><div class="right"><b>' + amountOf(inv) + "</b> " + statusBadge(inv.status) + '<div class="actions">' + actions.join("") + "</div></div></div>";
}

function bindRowActions(root: HTMLElement, reload: () => void) {
  root.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((b) => (b.onclick = () => { navigator.clipboard.writeText(payUrl(Number(b.dataset.copy))); toast(t("copied"), "ok", 2000); }));
  root.querySelectorAll<HTMLButtonElement>("[data-act]").forEach((b) => (b.onclick = () => {
    const act = b.dataset.act as "cancel" | "refund" | "claim" | "release" | "dispute"; const id = Number(b.dataset.id);
    if (act !== "release" && !confirm(t("confirmQ") + " #" + id)) return;
    run(b, t("signing"), async () => {
      const r = await api[act](wallet!.address, wallet!.sign, id);
      toast("✅ " + act + " " + t("done") + " · tx " + txLink(r.hash), "ok"); reload();
    });
  }));
}

function exportCsv() {
  if (!mineCache.length) return toast(t("nothingExport"));
  const rows = [["id", "memo", "amount", "asset", "status", "escrow_review_secs", "arbiter", "refund_bps", "payer", "created_at", "paid_at"]];
  for (const i of mineCache) { const tk = tokenByContract(i.token); rows.push([String(i.id), i.memo, fmt(i.amount, tk.decimals).replace(/,/g, ""), tk.symbol, i.status, String(i.reviewSecs), i.arbiter ?? "", String(i.refundBps), i.payer ?? "", new Date(i.createdAt * 1000).toISOString(), i.paidAt ? new Date(i.paidAt * 1000).toISOString() : ""]); }
  const csv = rows.map((r) => r.map((c) => '"' + c.replace(/"/g, '""') + '"').join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "cobro-invoices-" + NET.name + ".csv"; a.click();
}

// ---------- pay page ----------
async function viewPay(id: number) {
  const app = $("#app");
  app.innerHTML = '<div class="card pay"><p class="muted">' + t("loadingInv") + " #" + id + "…</p></div>";
  let inv: Invoice;
  try { inv = await api.get(id); } catch (e: any) { app.innerHTML = '<div class="card pay"><h2>' + t("invoice") + " #" + id + '</h2><p class="err">' + esc(prettyError(String(e?.message ?? e))) + "</p></div>"; return; }
  const tk = tokenByContract(inv.token);
  const now = Date.now() / 1000;
  const expired = inv.status === "Open" && inv.expiresAt && now > inv.expiresAt;
  const me = wallet?.address;
  const isPayer = me === inv.payer, isMerchant = me === inv.merchant, isArbiter = !!inv.arbiter && me === inv.arbiter;
  const ends = inv.paidAt + inv.reviewSecs;
  let body = "";
  if (inv.status === "Open" && !expired) {
    body = isMerchant ? '<p class="muted">' + t("ownInvoice") + '</p><div class="row"><input readonly value="' + payUrl(id) + '"><button class="btn sm" id="copy">' + t("copy") + '</button></div><div id="qr"></div>'
      : wallet ? '<div id="bal" class="muted sm"></div><button class="btn primary wide big" id="pay">' + t("pay") + " " + fmt(inv.amount, tk.decimals) + " " + tk.symbol + "</button>"
      : '<button class="btn primary wide big" id="pay-connect">' + t("connectToPay") + "</button>" + (NET.name === "testnet" ? '<button class="btn ghost wide" id="pay-burner">' + t("tryTestPay") + "</button>" : "");
  } else if (expired) body = '<p class="err">' + t("expiredOn") + " " + when(inv.expiresAt) + ".</p>";
  else if (inv.status === "Escrowed") {
    body = "<p>🛡 " + t("escrowHeld", { d: when(inv.paidAt) }) + '</p><p class="muted sm">' + t("windowEnds", { d: when(ends) }) + "</p>" +
      (isPayer ? '<button class="btn primary wide" data-act="release" data-id="' + id + '">' + t("iReceived") + "</button>" +
        (inv.arbiter && now < ends ? '<p class="muted sm">' + t("disputeHint") + '</p><button class="btn danger wide" data-act="dispute" data-id="' + id + '">' + t("disputeBtn") + "</button>" : "") : "") +
      (isMerchant ? '<button class="btn danger wide" data-act="refund" data-id="' + id + '">' + t("refundBuyer") + "</button>" + (now >= ends ? '<button class="btn primary wide" data-act="claim" data-id="' + id + '">' + t("claimFunds") + "</button>" : "") : "");
  } else if (inv.status === "Disputed") {
    body = "<p>" + t("disputedTxt") + "</p>" +
      (isArbiter ? '<div class="resolve"><label>' + t("resolveAs") + ' <select id="split"><option value="10000">100%</option><option value="7500">75%</option><option value="5000" selected>50%</option><option value="2500">25%</option><option value="0">0%</option></select></label><button class="btn primary wide" id="resolve">' + t("resolve") + "</button></div>" : "") +
      (isPayer ? '<button class="btn primary wide" data-act="release" data-id="' + id + '">' + t("iReceived") + "</button>" : "") +
      (isMerchant ? '<button class="btn danger wide" data-act="refund" data-id="' + id + '">' + t("refundBuyer") + "</button>" : "");
  } else {
    const txt: Record<string, string> = { Paid: t("paidOn", { d: when(inv.paidAt), a: inv.payer ? accLink(inv.payer) : "" }), Released: t("releasedTxt"), Refunded: t("refundedTxt"), Cancelled: t("cancelledTxt"), Resolved: t("resolvedTxt", { p: inv.refundBps / 100 }) };
    body = "<p>" + (txt[inv.status] ?? inv.status) + "</p>";
  }

  app.innerHTML = '<div class="card pay"><div class="row between"><span class="muted">' + t("invoice") + " #" + id + "</span>" + statusBadge(expired ? "Expired" : inv.status) + "</div>" +
    '<div class="amount">' + fmt(inv.amount, tk.decimals) + " <span>" + tk.symbol + "</span></div><h2>" + esc(inv.memo) + "</h2>" +
    "<dl><dt>" + t("payTo") + "</dt><dd>" + accLink(inv.merchant) + "</dd><dt>" + t("protection") + "</dt><dd>" + (inv.reviewSecs ? t("escrowDays", { n: Math.round(inv.reviewSecs / 86400) }) : t("direct")) + "</dd>" +
    (inv.arbiter ? "<dt>" + t("arbiterL") + "</dt><dd>⚖️ " + accLink(inv.arbiter) + "</dd>" : "") +
    (inv.expiresAt ? "<dt>" + t("expiresL") + "</dt><dd>" + when(inv.expiresAt) + "</dd>" : "") + "<dt>" + t("network") + "</dt><dd>Stellar " + NET.name + "</dd></dl>" +
    '<div id="paybox">' + body + '</div><div id="receipt"></div></div>';

  if ($("#copy")) $("#copy").onclick = () => { navigator.clipboard.writeText(payUrl(id)); toast(t("copied"), "ok", 2000); };
  if ($("#qr")) $("#qr").innerHTML = '<img class="qr" src="' + (await qrOf(payUrl(id))) + '">';
  if ($("#pay-connect")) $("#pay-connect").onclick = () => run($("#pay-connect") as HTMLButtonElement, t("connecting"), async () => { wallet = await connectKit(); onWallet(); });
  if ($("#pay-burner")) $("#pay-burner").onclick = () => run($("#pay-burner") as HTMLButtonElement, t("funding"), async () => { wallet = await connectBurner(); onWallet(); });
  if ($("#resolve")) $("#resolve").onclick = () => run($("#resolve") as HTMLButtonElement, t("signing"), async () => {
    const r = await api.resolve(wallet!.address, wallet!.sign, id, Number(($("#split") as HTMLSelectElement).value));
    await viewPay(id); $("#receipt").innerHTML = '<div class="ok-box">⚖️ tx ' + txLink(r.hash) + "</div>";
  });
  bindRowActions($("#paybox"), () => viewPay(id));
  if ($("#pay") && wallet) await renderBalance(inv, id);
}

async function renderBalance(inv: Invoice, id: number) {
  const tk = tokenByContract(inv.token);
  const bal = await balance(tk, wallet!.address);
  const box = $("#bal"); if (!box) return;
  if (bal === null && tk.classic) {
    box.innerHTML = t("cantHold", { s: tk.symbol }) + ' <button class="btn sm" id="trust">' + t("enable", { s: tk.symbol }) + "</button>";
    $("#trust").onclick = () => run($("#trust") as HTMLButtonElement, t("enabling"), async () => { await addTrustline(wallet!.address, wallet!.sign, tk); await renderBalance(inv, id); });
  } else if (bal !== null) {
    box.innerHTML = t("balance") + ": " + fmt(bal, tk.decimals) + " " + tk.symbol + (bal < inv.amount ? ' <span class="err">' + t("notEnough") + "</span>" : "");
    if (bal < inv.amount && tk.classic) {
      const need = inv.amount - bal;
      const q = await quoteSwap(tk, need).catch(() => null);
      if (q) {
        box.innerHTML += '<br><button class="btn sm" id="swap">' + t("swap", { a: fmt(need, tk.decimals), s: tk.symbol, x: Number(q.xlm).toFixed(2) }) + "</button>";
        $("#swap").onclick = () => run($("#swap") as HTMLButtonElement, t("swapping"), async () => {
          const r = await swapXlmFor(wallet!.address, wallet!.sign, tk, need); toast("✅ " + t("swapped") + " · tx " + txLink(r.hash), "ok"); await renderBalance(inv, id);
        });
      }
    }
  }
  $("#pay").onclick = () => run($("#pay") as HTMLButtonElement, t("confirmWallet"), async () => {
    const r = await api.pay(wallet!.address, wallet!.sign, id);
    await viewPay(id);
    $("#receipt").innerHTML = '<div class="ok-box">' + t("payOk") + " " + txLink(r.hash) + "</div>";
  });
}

async function viewList(kind: "payer" | "arbiter") {
  const app = $("#app");
  const title = kind === "payer" ? t("myPayments") : t("arbTitle");
  const hint = kind === "payer" ? t("myPaymentsHint") : t("arbHint") + (wallet ? ' <code id="arb-addr">' + wallet.address + "</code>" : "");
  app.innerHTML = '<div class="card"><h2>' + title + '</h2><p class="muted sm">' + hint + '</p><div id="lst" class="list">' + (wallet ? t("loading") : t("connectFirst")) + "</div></div>";
  if (!wallet) return;
  try {
    const list = kind === "payer" ? await api.byPayer(wallet.address) : await api.byArbiter(wallet.address);
    $("#lst").innerHTML = list.length ? list.map(invoiceRow).join("") : '<p class="muted">' + (kind === "payer" ? t("noPayments") : t("noArb")) + "</p>";
    bindRowActions($("#lst"), () => viewList(kind));
  } catch (e: any) { $("#lst").innerHTML = '<p class="err">' + esc(prettyError(String(e?.message ?? e))) + "</p>"; }
}

function viewAbout() {
  const es = lang === "es";
  const items = es ? [
    "<b>Crear</b>: el vendedor firma <code>create</code> en el contrato Soroban de Cobro (moneda, monto, concepto, escrow opcional, árbitro opcional y vencimiento). No hay servidor ni custodia.",
    "<b>Compartir</b>: cada factura tiene un link permanente y un QR (<code>#/pay/&lt;id&gt;</code>) para WhatsApp, Instagram o email.",
    "<b>Pagar</b>: el comprador conecta cualquier wallet de Stellar y firma <code>pay</code>. Si no tiene USDC, la app lo cambia desde XLM en el DEX de Stellar. Pago directo = llega al vendedor al instante; escrow = el contrato lo guarda.",
    "<b>Liquidar</b>: en escrow el comprador puede <code>release</code>, el vendedor puede <code>refund</code>, y si el comprador no responde el vendedor hace <code>claim</code> al terminar el plazo.",
    "<b>Disputa</b>: si hay árbitro, el comprador puede abrir <code>dispute</code> dentro del plazo. Los fondos se congelan y el árbitro hace <code>resolve</code> eligiendo qué % vuelve al comprador.",
  ] : [
    "<b>Create</b>: the seller signs <code>create</code> on the Cobro Soroban contract (asset, amount, memo, optional escrow, optional arbiter, expiry). No backend, no custody.",
    "<b>Share</b>: every invoice has a permanent link and QR (<code>#/pay/&lt;id&gt;</code>) for WhatsApp, Instagram or email.",
    "<b>Pay</b>: the buyer connects any Stellar wallet and signs <code>pay</code>. No USDC? The app swaps it from XLM on the Stellar DEX. Direct = settles to the seller instantly; escrow = held by the contract.",
    "<b>Settle</b>: in escrow the buyer can <code>release</code>, the seller can <code>refund</code>, and if the buyer goes silent the seller can <code>claim</code> after the review window.",
    "<b>Dispute</b>: with an arbiter, the buyer can <code>dispute</code> inside the window. Funds freeze and the arbiter calls <code>resolve</code> choosing what % goes back to the buyer.",
  ];
  $("#app").innerHTML = '<div class="card prose"><h2>' + t("aboutTitle") + "</h2><ol>" + items.map((x) => "<li>" + x + "</li>").join("") + "</ol>" +
    '<p>Contract: <a target="_blank" href="' + NET.explorer + "/contract/" + NET.contractId + '"><code>' + NET.contractId + "</code></a> · Stellar " + NET.name + ".</p>" +
    '<p class="muted">' + t("testTip") + ".</p></div>";
}

function route() {
  const h = location.hash || "#/";
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("active", a.getAttribute("href") === h));
  const m = h.match(/^#\/pay\/(\d+)/);
  if (m) return viewPay(Number(m[1]));
  if (h.startsWith("#/payments")) return viewList("payer");
  if (h.startsWith("#/arbitrate")) return viewList("arbiter");
  if (h.startsWith("#/about")) return viewAbout();
  return viewHome();
}

$("#net").textContent = NET.name;
const cl = $("#contract-link") as HTMLAnchorElement; cl.href = NET.explorer + "/contract/" + NET.contractId; cl.textContent = short(NET.contractId);
window.addEventListener("hashchange", route);
renderHeader(); renderWallet(); route();
restore().then((w) => { if (w) { wallet = w; onWallet(); } });
