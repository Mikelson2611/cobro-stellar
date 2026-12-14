import { test } from "node:test";
import assert from "node:assert/strict";
import { diffInvoices } from "../src/notify.ts";

const inv = (id: number, status: string) => ({ id, status, memo: "m" + id, amount: 10n, token: "C" });

test("first load records state without notifying", () => {
  const r = diffInvoices(null, [inv(1, "Paid"), inv(2, "Open")]);
  assert.deepEqual(r.events, []);
  assert.deepEqual(r.next, { "1": "Paid", "2": "Open" });
});

test("notifies new payments, escrow, disputes and settlements", () => {
  const prev = { "1": "Open", "2": "Open", "3": "Escrowed", "4": "Disputed" };
  const r = diffInvoices(prev, [inv(1, "Paid"), inv(2, "Escrowed"), inv(3, "Disputed"), inv(4, "Resolved"), inv(5, "Paid")]);
  assert.deepEqual(r.events.map((e) => [e.id, e.kind]), [[1, "paid"], [2, "escrowed"], [3, "disputed"], [4, "resolved"], [5, "paid"]]);
});

test("ignores unchanged invoices and seller-initiated changes", () => {
  const prev = { "1": "Paid", "2": "Open", "3": "Escrowed" };
  const r = diffInvoices(prev, [inv(1, "Paid"), inv(2, "Cancelled"), inv(3, "Refunded"), inv(6, "Open")]);
  assert.deepEqual(r.events, []);
});
