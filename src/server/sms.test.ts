import assert from "node:assert/strict";
import test from "node:test";
import { isReviewPhone, makeOtpCode, planOtp, reviewLoginCode, smsTestMode, usmsTemplateId } from "./sms";

test("haqiqiy kod 5 xona", () => {
  for (let i = 0; i < 20; i += 1) assert.match(makeOtpCode(), /^\d{5}$/);
});

test("moderator raqami doimiy kod, SMS va testCode yo'q", () => {
  const prev = {
    phone: process.env.EG_REVIEW_PHONE,
    otp: process.env.EG_REVIEW_OTP,
    live: process.env.USMS_LIVE,
    eskiz: process.env.ESKIZ_LIVE,
    dev: process.env.EG_OTP_DEV,
  };
  process.env.EG_REVIEW_PHONE = "998901110000";
  process.env.EG_REVIEW_OTP = "77889";
  process.env.USMS_LIVE = "1";
  delete process.env.EG_OTP_DEV;
  try {
    assert.equal(isReviewPhone("+998 90 111 00 00"), true);
    assert.equal(isReviewPhone("901110000"), true);
    assert.equal(isReviewPhone("998900000004"), false);
    assert.equal(reviewLoginCode("998901110000"), "77889");
    const review = planOtp("998901110000", () => "99999");
    assert.equal(review.code, "77889");
    assert.equal(review.sendSms, false);
    assert.equal(review.exposeTestCode, false);
    const other = planOtp("998900000004", () => "99999");
    assert.equal(other.code, "99999");
    assert.equal(other.sendSms, true);
    assert.equal(other.exposeTestCode, false);
  } finally {
    if (prev.phone === undefined) delete process.env.EG_REVIEW_PHONE;
    else process.env.EG_REVIEW_PHONE = prev.phone;
    if (prev.otp === undefined) delete process.env.EG_REVIEW_OTP;
    else process.env.EG_REVIEW_OTP = prev.otp;
    if (prev.live === undefined) delete process.env.USMS_LIVE;
    else process.env.USMS_LIVE = prev.live;
    if (prev.eskiz === undefined) delete process.env.ESKIZ_LIVE;
    else process.env.ESKIZ_LIVE = prev.eskiz;
    if (prev.dev === undefined) delete process.env.EG_OTP_DEV;
    else process.env.EG_OTP_DEV = prev.dev;
  }
});

test("ProBazar USMS shabloni 206, Express Go va Partner 214", () => {
  const prev = { pb: process.env.USMS_PB_TEMPLATE_ID, id: process.env.USMS_TEMPLATE_ID };
  delete process.env.USMS_PB_TEMPLATE_ID;
  delete process.env.USMS_TEMPLATE_ID;
  try {
    assert.equal(usmsTemplateId("probazar"), 206);
    assert.equal(usmsTemplateId("expressgo_client"), 214);
    assert.equal(usmsTemplateId("expressgo_driver"), 214);
    assert.equal(usmsTemplateId(), 214);
    process.env.USMS_TEMPLATE_ID = "214";
    assert.equal(usmsTemplateId("expressgo_client"), 214);
    process.env.USMS_PB_TEMPLATE_ID = "206";
    assert.equal(usmsTemplateId("probazar"), 206);
  } finally {
    if (prev.pb === undefined) delete process.env.USMS_PB_TEMPLATE_ID;
    else process.env.USMS_PB_TEMPLATE_ID = prev.pb;
    if (prev.id === undefined) delete process.env.USMS_TEMPLATE_ID;
    else process.env.USMS_TEMPLATE_ID = prev.id;
  }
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
