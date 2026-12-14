import {
  Account, Address, Asset, BASE_FEE, Contract, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import { NET, type TokenInfo } from "./config";

export const server = new rpc.Server(NET.rpcUrl);
const contract = () => new Contract(NET.contractId);

export type Status = "Open" | "Paid" | "Escrowed" | "Released" | "Refunded" | "Cancelled" | "Disputed" | "Resolved";
const STATUS: Status[] = ["Open", "Paid", "Escrowed", "Released", "Refunded", "Cancelled", "Disputed", "Resolved"];

export interface Invoice {
  id: number; merchant: string; token: string; amount: bigint; memo: string;
  reviewSecs: number; expiresAt: number; status: Status; payer?: string; createdAt: number; paidAt: number; arbiter?: string; refundBps: number;
}

export type Signer = (txXdr: string) => Promise<string>;

function toInvoice(raw: any): Invoice {
  const st = Array.isArray(raw.status) ? raw.status[0] : raw.status;
  return {
    id: Number(raw.id), merchant: raw.merchant, token: raw.token, amount: BigInt(raw.amount), memo: raw.memo,
    reviewSecs: Number(raw.review_secs), expiresAt: Number(raw.expires_at),
    status: typeof st === "number" ? STATUS[st] : (st as Status),
    payer: raw.payer ?? undefined, createdAt: Number(raw.created_at), paidAt: Number(raw.paid_at),
    arbiter: raw.arbiter ?? undefined, refundBps: Number(raw.refund_bps ?? 0),
  };
}

/** Read-only contract call through simulation (no wallet, no fees). */
export async function read(contractId: string, method: string, args: xdr.ScVal[] = []): Promise<any> {
  const tx = new TransactionBuilder(new Account(NET.readAccount, "0"), { fee: BASE_FEE, networkPassphrase: NET.passphrase })
    .addOperation(new Contract(contractId).call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(prettyError(sim.error));
  return sim.result ? scValToNative(sim.result.retval) : undefined;
}

export interface TxResult { hash: string; value: any }

/** Build, simulate (adds footprint + auth), sign with the user's wallet, submit and wait. */
export async function invoke(source: string, sign: Signer, method: string, args: xdr.ScVal[]): Promise<TxResult> {
  return submit(source, sign, contract().call(method, ...args), true);
}

async function submit(source: string, sign: Signer, op: xdr.Operation, soroban: boolean): Promise<TxResult> {
  const account = await server.getAccount(source);
  let tx = new TransactionBuilder(account, { fee: (Number(BASE_FEE) * 10).toString(), networkPassphrase: NET.passphrase })
    .addOperation(op).setTimeout(120).build();
  if (soroban) {
    try { tx = await server.prepareTransaction(tx); } catch (e: any) { throw new Error(prettyError(String(e?.message ?? e))); }
  }
  const signed = await sign(tx.toXDR());
  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signed, NET.passphrase));
  if (sent.status === "ERROR") throw new Error("Transaction rejected: " + String((sent.errorResult as any)?.result?.()?.switch?.()?.name ?? "unknown"));
  for (let i = 0; i < 40; i++) {
    const r = await server.getTransaction(sent.hash);
    if (r.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return { hash: sent.hash, value: r.returnValue ? scValToNative(r.returnValue) : undefined };
    }
    if (r.status === rpc.Api.GetTransactionStatus.FAILED) throw new Error("Transaction failed on-chain: " + sent.hash);
    await new Promise((res) => setTimeout(res, 1500));
  }
  throw new Error("Timed out waiting for transaction " + sent.hash);
}

const ERRORS: Record<string, string> = {
  "#1": "Invoice not found", "#2": "Amount must be greater than zero", "#3": "This invoice is no longer open",
  "#4": "This invoice is not in escrow", "#5": "Only the payer can do this", "#6": "The buyer review window is still active",
  "#7": "Memo is too long (max 140 chars)", "#8": "Review window too long (max 90 days)",
  "#9": "You cannot pay your own invoice (or one you arbitrate)", "#10": "This payment link has expired",
  "#11": "Arbiter needs buyer protection on and must be a different address", "#12": "This invoice has no arbiter",
  "#13": "This invoice is not in dispute", "#14": "The review window is over", "#15": "Invalid split",
};
export function prettyError(msg: string): string {
  const m = msg.match(/Error\(Contract, (#\d+)\)/);
  if (m && ERRORS[m[1]]) return ERRORS[m[1]];
  if (/trustline|TrustLine|resulting balance is not within the allowed range|balance is not sufficient/i.test(msg))
    return "Not enough balance (or no trustline) for this asset";
  return msg.length > 220 ? msg.slice(0, 220) + "…" : msg;
}

const addr = (a: string) => new Address(a).toScVal();
const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });

export const api = {
  get: async (id: number) => toInvoice(await read(NET.contractId, "get", [u64(id)])),
  count: async () => Number(await read(NET.contractId, "count")),
  byMerchant: async (m: string, start = 0, limit = 50) =>
    ((await read(NET.contractId, "by_merchant", [addr(m), u32(start), u32(limit)])) as any[]).map(toInvoice),
  byArbiter: async (a: string, start = 0, limit = 50) =>
    ((await read(NET.contractId, "by_arbiter", [addr(a), u32(start), u32(limit)])) as any[]).map(toInvoice),
  byPayer: async (p: string, start = 0, limit = 50) =>
    ((await read(NET.contractId, "by_payer", [addr(p), u32(start), u32(limit)])) as any[]).map(toInvoice),
  create: (src: string, s: Signer, token: string, amount: bigint, memo: string, reviewSecs: number, expiresAt: number, arbiter?: string) =>
    invoke(src, s, "create", [addr(src), addr(token), nativeToScVal(amount, { type: "i128" }),
      nativeToScVal(memo, { type: "string" }), u64(reviewSecs), u64(expiresAt), arbiter ? addr(arbiter) : xdr.ScVal.scvVoid()]),
  dispute: (src: string, s: Signer, id: number) => invoke(src, s, "dispute", [u64(id)]),
  resolve: (src: string, s: Signer, id: number, refundBps: number) => invoke(src, s, "resolve", [u64(id), u32(refundBps)]),
  pay: (src: string, s: Signer, id: number) => invoke(src, s, "pay", [u64(id), addr(src)]),
  release: (src: string, s: Signer, id: number) => invoke(src, s, "release", [u64(id)]),
  claim: (src: string, s: Signer, id: number) => invoke(src, s, "claim", [u64(id)]),
  refund: (src: string, s: Signer, id: number) => invoke(src, s, "refund", [u64(id)]),
  cancel: (src: string, s: Signer, id: number) => invoke(src, s, "cancel", [u64(id)]),
};

/** Token balance in base units, or null when the account has no trustline / does not exist. */
export async function balance(token: TokenInfo, who: string): Promise<bigint | null> {
  try { return BigInt(await read(token.contract, "balance", [addr(who)])); } catch { return null; }
}

export async function addTrustline(src: string, sign: Signer, token: TokenInfo): Promise<TxResult> {
  if (!token.classic) throw new Error("Not a classic asset");
  return submit(src, sign, Operation.changeTrust({ asset: new Asset(token.classic.code, token.classic.issuer) }), false);
}

export function fmt(amount: bigint, decimals: number): string {
  const neg = amount < 0n; const a = neg ? -amount : amount;
  const base = 10n ** BigInt(decimals);
  const whole = a / base; const frac = (a % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return (neg ? "-" : "") + whole.toLocaleString("en-US") + (frac ? "." + frac.slice(0, 7) : "");
}
export function parseAmount(s: string, decimals: number): bigint {
  const t = s.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) throw new Error("Invalid amount");
  const [w, f = ""] = t.split(".");
  if (f.length > decimals) throw new Error(`Max ${decimals} decimals`);
  return BigInt(w) * 10n ** BigInt(decimals) + BigInt(f.padEnd(decimals, "0") || "0");
}

/** Quote: how much XLM is needed to receive exactly `amount` of a classic asset through the Stellar DEX. */
export async function quoteSwap(token: TokenInfo, amount: bigint): Promise<{ xlm: string; path: any[] } | null> {
  if (!token.classic) return null;
  const dest = fmt(amount, token.decimals).replace(/,/g, "");
  const u = NET.horizonUrl + "/paths/strict-receive?source_assets=native&destination_asset_type=credit_alphanum4" +
    "&destination_asset_code=" + token.classic.code + "&destination_asset_issuer=" + token.classic.issuer + "&destination_amount=" + dest;
  const r = await fetch(u); if (!r.ok) return null;
  const rec = (await r.json())?._embedded?.records ?? [];
  if (!rec.length) return null;
  rec.sort((a: any, b: any) => Number(a.source_amount) - Number(b.source_amount));
  return { xlm: rec[0].source_amount, path: rec[0].path };
}

/** Swap XLM -> asset on the Stellar DEX (path payment to self), max 2% slippage over the quote. */
export async function swapXlmFor(src: string, sign: Signer, token: TokenInfo, amount: bigint): Promise<TxResult> {
  const q = await quoteSwap(token, amount);
  if (!q) throw new Error("No DEX liquidity for this swap right now");
  const sendMax = (Number(q.xlm) * 1.02).toFixed(7);
  const path = q.path.map((p: any) => (p.asset_type === "native" ? Asset.native() : new Asset(p.asset_code, p.asset_issuer)));
  return submit(src, sign, Operation.pathPaymentStrictReceive({
    sendAsset: Asset.native(), sendMax, destination: src,
    destAsset: new Asset(token.classic!.code, token.classic!.issuer), destAmount: fmt(amount, token.decimals).replace(/,/g, ""), path,
  }), false);
}
