import assert from "node:assert/strict";
import test from "node:test";
import { assertSmsBudget, noteSmsSent, planOtp, resetSmsBudget } from "./otpCode";

test("SMS javobida demo kod chiqmaydi", () => {
  const prev = { live: process.env.USMS_LIVE, eskiz: process.env.ESKIZ_LIVE, dev: process.env.EG_OTP_DEV };
  delete process.env.USMS_LIVE;
  delete process.env.ESKIZ_LIVE;
  delete process.env.EG_OTP_DEV;
  try {
    const plan = planOtp("998900000111", () => "11111");
    assert.equal(plan.code, "11111");
    assert.equal(plan.sendSms, true);
    assert.equal(plan.exposeTestCode, false);
  } finally {
    if (prev.live === undefined) delete process.env.USMS_LIVE;
    else process.env.USMS_LIVE = prev.live;
    if (prev.eskiz === undefined) delete process.env.ESKIZ_LIVE;
    else process.env.ESKIZ_LIVE = prev.eskiz;
    if (prev.dev === undefined) delete process.env.EG_OTP_DEV;
    else process.env.EG_OTP_DEV = prev.dev;
  }
});

test("SMS 60 soniya va sutkalik 2 ta bilan cheklanadi", () => {
  resetSmsBudget();
  const phone = "998900000222";
  const start = Date.now();
  assertSmsBudget(phone, start);
  noteSmsSent(phone, start);
  assert.throws(() => assertSmsBudget(phone, start + 1_000), /1 daqiqa/);
  const second = start + 61_000;
  assertSmsBudget(phone, second);
  noteSmsSent(phone, second);
  assert.throws(() => assertSmsBudget(phone, second + 61_000), /limiti/);
});
