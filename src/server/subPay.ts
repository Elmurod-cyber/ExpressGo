import { payRequisites, subPlan, type SubKind } from "./rules";

export type SubPayStatus = "pending" | "confirmed" | "rejected";

export type SubPayment = {
  id: string;
  kind: SubKind;
  phone: string;
  name: string;
  accountId: string | null;
  amount: number;
  days: number;
  status: SubPayStatus;
  at: number;
  decidedAt: number | null;
};

const payments: SubPayment[] = [];
let persistRow: ((row: SubPayment) => void) | null = null;

export function setSubPayPersist(fn: ((row: SubPayment) => void) | null): void {
  persistRow = fn;
}

function save(row: SubPayment): void {
  try {
    persistRow?.(row);
  } catch {
    // Disk/PG yozuvi keyingi RPC saqlashida qayta uriniladi.
  }
}

function fail(message: string): never {
  throw new Error(message);
}

function digits(phone: string): string {
  return phone.replace(/\D/g, "");
}

function samePhone(a: string, b: string): boolean {
  const x = digits(a);
  const y = digits(b);
  if (x.length < 9 || y.length < 9) return false;
  if (x === y) return true;
  const long = x.length >= y.length ? x : y;
  const short = x.length >= y.length ? y : x;
  return long.length === short.length + 3 && long.startsWith("998") && long.slice(3) === short;
}

export function pendingSubPayment(kind: SubKind, phone: string): SubPayment | null {
  return payments.find((item) => item.kind === kind && item.status === "pending" && samePhone(item.phone, phone)) ?? null;
}

export function requestSubPayment(input: {
  kind: SubKind;
  phone: string;
  name: string;
  accountId?: string | null;
}): SubPayment {
  const phone = digits(input.phone);
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  const existing = pendingSubPayment(input.kind, phone);
  if (existing) return existing;
  const plan = subPlan(input.kind);
  const row: SubPayment = {
    id: `sp${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
    kind: input.kind,
    phone,
    name: input.name.trim() || "Hamkor",
    accountId: input.accountId ?? null,
    amount: plan.price,
    days: plan.days,
    status: "pending",
    at: Date.now(),
    decidedAt: null,
  };
  payments.push(row);
  save(row);
  return row;
}

function requireAdmin(ok: boolean): void {
  if (!ok) fail("Bu amal faqat administrator uchun.");
}

export function confirmSubPaymentRow(admin: boolean, id: string): SubPayment {
  requireAdmin(admin);
  const row = payments.find((item) => item.id === id);
  if (!row) fail("To'lov so'rovi topilmadi.");
  if (row.status === "confirmed") return row;
  if (row.status !== "pending") fail("Bu so'rov allaqachon yopilgan.");
  row.status = "confirmed";
  row.decidedAt = Date.now();
  save(row);
  return row;
}

export function rejectSubPaymentRow(admin: boolean, id: string): SubPayment {
  requireAdmin(admin);
  const row = payments.find((item) => item.id === id);
  if (!row) fail("To'lov so'rovi topilmadi.");
  if (row.status !== "pending") fail("Bu so'rov allaqachon yopilgan.");
  row.status = "rejected";
  row.decidedAt = Date.now();
  save(row);
  return row;
}

export function listSubPayments(status?: SubPayStatus): SubPayment[] {
  return payments
    .filter((item) => (status ? item.status === status : true))
    .slice()
    .sort((a, b) => b.at - a.at);
}

export function payInfo(kind: SubKind, phone: string) {
  const plan = subPlan(kind);
  const pay = payRequisites();
  const pending = pendingSubPayment(kind, phone);
  return {
    price: plan.price,
    days: plan.days,
    payPending: Boolean(pending),
    payRequestId: pending?.id ?? null,
    payCard: pay.card,
    payPhone: pay.phone,
  };
}

export function exportSubPayments(): SubPayment[] {
  return payments.slice();
}

export function importSubPayments(rows: SubPayment[] | undefined): void {
  if (!Array.isArray(rows)) return;
  payments.length = 0;
  for (const row of rows) payments.push(row);
}
