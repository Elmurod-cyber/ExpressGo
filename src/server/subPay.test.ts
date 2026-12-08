import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmSubPaymentRow,
  importSubPayments,
  listSubPayments,
  payInfo,
  pendingSubPayment,
  rejectSubPaymentRow,
  requestSubPayment,
} from "./subPay";

test("to'lov so'rovi obunani yoqmaydi", () => {
  importSubPayments([]);
  const row = requestSubPayment({ kind: "driver", phone: "998900000101", name: "Ali" });
  assert.equal(row.status, "pending");
  assert.equal(row.amount, 99_000);
  assert.equal(row.days, 30);
  assert.equal(pendingSubPayment("driver", "998900000101")?.id, row.id);
  assert.equal(payInfo("driver", "998900000101").payPending, true);
  const again = requestSubPayment({ kind: "driver", phone: "998900000101", name: "Ali" });
  assert.equal(again.id, row.id);
  assert.throws(() => confirmSubPaymentRow(false, row.id));
  const ok = confirmSubPaymentRow(true, row.id);
  assert.equal(ok.status, "confirmed");
  assert.equal(payInfo("driver", "998900000101").payPending, false);
});

test("rad etilgach yangi so'rov ochiladi", () => {
  importSubPayments([]);
  const row = requestSubPayment({ kind: "master", phone: "998900000102", name: "Usta" });
  rejectSubPaymentRow(true, row.id);
  assert.equal(listSubPayments("pending").length, 0);
  const next = requestSubPayment({ kind: "master", phone: "998900000102", name: "Usta" });
  assert.notEqual(next.id, row.id);
  assert.equal(next.status, "pending");
});
