// Pure, framework-free logic for seller payment notifications (unit-tested in test/notify.test.ts).

export type NotifyKind = "paid" | "escrowed" | "disputed" | "released" | "resolved";
export interface InvoiceLike { id: number; status: string; memo: string; amount: bigint; token: string }
export interface NotifyEvent { id: number; kind: NotifyKind; invoice: InvoiceLike }
/** Last status we showed the seller, per invoice id. */
export type Snapshot = Record<string, string>;

const KIND: Record<string, NotifyKind> = { Paid: "paid", Escrowed: "escrowed", Disputed: "disputed", Released: "released", Resolved: "resolved" };

/**
 * Compare the seller's invoices against the last snapshot and return the events worth notifying about:
 * an invoice that became Paid / Escrowed / Disputed / Released / Resolved since last time.
 * With no previous snapshot (first visit on this device) nothing is notified, we only record the state,
 * so the seller isn't flooded with old payments.
 */
export function diffInvoices(prev: Snapshot | null, invoices: InvoiceLike[]): { events: NotifyEvent[]; next: Snapshot } {
  const next: Snapshot = {};
  for (const inv of invoices) next[String(inv.id)] = inv.status;
  if (!prev) return { events: [], next };
  const events: NotifyEvent[] = [];
  for (const inv of invoices) {
    const before = prev[String(inv.id)];
    const kind = KIND[inv.status];
    if (kind && before !== inv.status) events.push({ id: inv.id, kind, invoice: inv });
  }
  events.sort((a, b) => a.id - b.id);
  return { events, next };
}

export function snapshotKey(network: string, address: string): string {
  return "cobro.seen." + network + "." + address;
}
