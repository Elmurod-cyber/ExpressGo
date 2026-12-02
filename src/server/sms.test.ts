import assert from "node:assert/strict";
import test from "node:test";
import { makeOtpCode, smsTestMode } from "./sms";

test("haqiqiy kod 5 xona", () => {
  for (let i = 0; i < 20; i += 1) assert.match(makeOtpCode(), /^\d{5}$/);
});

test("USMS yoqilmaganda sinov rejimi qoladi", () => {
  const prev = {
    live: process.env.USMS_LIVE,
    eskiz: process.env.ESKIZ_LIVE,
    dev: process.env.EG_OTP_DEV,
  };
  delete process.env.USMS_LIVE;
  delete process.env.ESKIZ_LIVE;
  delete process.env.EG_OTP_DEV;
  try {
    assert.equal(smsTestMode(), true);
    process.env.USMS_LIVE = "1";
    assert.equal(smsTestMode(), false);
  } finally {
    if (prev.live === undefined) delete process.env.USMS_LIVE;
    else process.env.USMS_LIVE = prev.live;
    if (prev.eskiz === undefined) delete process.env.ESKIZ_LIVE;
    else process.env.ESKIZ_LIVE = prev.eskiz;
    if (prev.dev === undefined) delete process.env.EG_OTP_DEV;
    else process.env.EG_OTP_DEV = prev.dev;
  }
});
