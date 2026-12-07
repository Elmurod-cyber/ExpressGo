import assert from "node:assert/strict";
import test from "node:test";
import { formatDay, subscriptionView } from "./subscriptionView";

const now = Date.UTC(2026, 11, 4, 12, 0, 0);
const day = 86_400_000;

test("tasdiqlanmagan obuna faol ko'rinmaydi", () => {
  const empty = subscriptionView(null, now);
  assert.equal(empty.confirmed, false);
  assert.equal(empty.tone, "expired");
  assert.equal(empty.remaining, 0);

  const inactive = subscriptionView({ active: false, until: now + 10 * day, price: 99_000, days: 30 }, now);
  assert.equal(inactive.confirmed, false);
  assert.equal(inactive.tone, "expired");
});

test("faol obunada qolgan kun va to'q sariq ulush chiqadi", () => {
  const view = subscriptionView({ active: true, until: now + 12 * day, price: 99_000, days: 30 }, now);
  assert.equal(view.tone, "active");
  assert.equal(view.confirmed, true);
  assert.equal(view.remaining, 12);
  assert.ok(view.progress > 0.3 && view.progress < 0.5);
  assert.equal(view.price, 99_000);
});

test("uch kundan kam qolsa ogohlantirish", () => {
  const view = subscriptionView({ active: true, until: now + 2 * day, price: 99_000, days: 30 }, now);
  assert.equal(view.tone, "expiring");
  assert.equal(view.remaining, 2);
});

test("muddati o'tgan obuna qizil holat", () => {
  const view = subscriptionView({ active: true, until: now - day, price: 99_000, days: 30 }, now);
  assert.equal(view.tone, "expired");
  assert.equal(view.confirmed, false);
});

test("to'lov kutilmoqda faqat tasdiqdan oldin", () => {
  const view = subscriptionView(null, now, true);
  assert.equal(view.tone, "pending");
  assert.equal(view.confirmed, false);
  const paid = subscriptionView({ active: true, until: now + 20 * day, price: 99_000, days: 30 }, now, true);
  assert.equal(paid.tone, "active");
});

test("sana kuni bilan chiqadi", () => {
  assert.equal(formatDay(new Date(2026, 0, 7, 12).getTime()), "07.01.2026");
});
