import assert from "node:assert/strict";
import test from "node:test";

import { appAllowsRole, canonicalRole } from "./appClient";
import { pbHash, pbList, pbPut, pbSelectSql, pbToken, PB_TABLE, usePbMemoryOnly } from "./pbStore";
import { createRpcServer } from "./rpcHttp";

usePbMemoryOnly();

function listen(server: ReturnType<typeof createRpcServer>) {
  return new Promise<number>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve(typeof address === "object" && address ? address.port : 0);
    });
  });
}

test("rollar ilovaga mos taxallus bilan tekshiriladi", () => {
  assert.equal(canonicalRole("client"), "sender");
  assert.equal(canonicalRole("driver"), "courier");
  assert.equal(canonicalRole("shopkeeper"), "retailer");
  assert.equal(canonicalRole("artisan"), "artisan");
  assert.equal(appAllowsRole("expressgo_client", "client"), true);
  assert.equal(appAllowsRole("expressgo_client", "driver"), false);
  assert.equal(appAllowsRole("expressgo_driver", "courier"), true);
  assert.equal(appAllowsRole("probazar", "wholesaler"), true);
  assert.equal(appAllowsRole("probazar", "sender"), false);
});

test("pb so‘rovi faqat pb_records ichidan o‘qiydi", async () => {
  assert.equal(PB_TABLE, "pb_records");
  assert.match(pbSelectSql(), /from pb_records where collection = \$1/);
  await pbPut("users", "u1", { phone: "901112233" });
  await pbPut("orders", "o1", { id: "o1" });
  const orders = await pbList("orders");
  assert.deepEqual(orders.map((row) => row.id), ["o1"]);
  assert.equal((await pbList("users")).length, 1);
});

test("v1 sarlavha, ombor va telefonni yopadi, eski /rpc esa qoladi", async () => {
  const server = createRpcServer();
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  try {
    const missing = await fetch(`${base}/api/v1/auth/send-code`, { method: "POST", body: "{}" });
    assert.equal(missing.status, 400);

    const options = await fetch(`${base}/api/v1/pb/orders`, { method: "OPTIONS" });
    assert.match(options.headers.get("access-control-allow-headers") ?? "", /x-app-client/);

    const crossed = await fetch(`${base}/api/v1/eg/rpc`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-app-client": "probazar" },
      body: JSON.stringify({ method: "revealTripPhone", args: ["t1", "901112233"] }),
    });
    assert.equal(crossed.status, 403);

    const reveal = await fetch(`${base}/api/v1/eg/rpc`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-app-client": "expressgo_driver" },
      body: JSON.stringify({ method: "revealTripPhone", args: ["t1", "901112233"] }),
    });
    assert.equal(reveal.status, 401);

    const legacy = await fetch(`${base}/rpc`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: "revealTripPhone", args: ["t1", "901112233"] }),
    });
    assert.notEqual(legacy.status, 401);

    const stock = await fetch(`${base}/api/v1/pb/catalog/stock`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-app-client": "probazar" },
      body: JSON.stringify({ items: [], direction: "take" }),
    });
    assert.equal(stock.status, 401);

    const accounts = await fetch(`${base}/api/v1/auth/accounts`, { headers: { "x-app-client": "probazar" } });
    assert.equal(accounts.status, 401);

    const role = await fetch(`${base}/api/v1/auth/send-code`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-app-client": "expressgo_client" },
      body: JSON.stringify({ phone: "901112233", role: "driver" }),
    });
    assert.equal(role.status, 403);

    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);

    const token = pbToken();
    await pbPut("users", "new-shop", {
      id: "new-shop",
      role: "retailer",
      name: "",
      phone: "901110099",
      businessName: "",
      region: "Toshkent",
      district: "Chilonzor",
      sellerId: "new-shop",
      shopId: "",
    });
    await pbPut("sessions", pbHash(token), {
      tokenHash: pbHash(token),
      userId: "new-shop",
      expiresAt: Date.now() + 60_000,
    });
    const profile = await fetch(`${base}/api/v1/auth/complete-profile`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-app-client": "probazar",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name: "Aziza", businessName: "Aziza Market", role: "retailer" }),
    });
    assert.equal(profile.status, 200);
    const profileBody = (await profile.json()) as { user?: { businessName?: string } };
    assert.equal(profileBody.user?.businessName, "Aziza Market");

    const saved = {
      USMS_LIVE: process.env.USMS_LIVE,
      EG_OTP_DEV: process.env.EG_OTP_DEV,
      ESKIZ_LIVE: process.env.ESKIZ_LIVE,
      ESKIZ_EMAIL: process.env.ESKIZ_EMAIL,
      ESKIZ_SECRET: process.env.ESKIZ_SECRET,
      SMS_WEBHOOK_URL: process.env.SMS_WEBHOOK_URL,
    };
    delete process.env.USMS_LIVE;
    delete process.env.EG_OTP_DEV;
    delete process.env.ESKIZ_LIVE;
    delete process.env.ESKIZ_EMAIL;
    delete process.env.ESKIZ_SECRET;
    delete process.env.SMS_WEBHOOK_URL;
    try {
      const demo = await fetch(`${base}/api/v1/auth/send-code`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-app-client": "probazar" },
        body: JSON.stringify({ phone: "90 111 22 33" }),
      });
      assert.equal(demo.status, 400);
      const sent = (await demo.json()) as { demoCode?: string; error?: string };
      assert.equal(sent.demoCode, undefined);
      assert.match(sent.error ?? "", /SMS/);

      const login = await fetch(`${base}/api/v1/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-app-client": "probazar" },
        body: JSON.stringify({ phone: "901112233", code: "1234" }),
      });
      assert.equal(login.status, 400);

      const prevReview = {
        live: process.env.USMS_LIVE,
        phone: process.env.EG_REVIEW_PHONE,
        otp: process.env.EG_REVIEW_OTP,
      };
      process.env.USMS_LIVE = "1";
      process.env.EG_REVIEW_PHONE = "998900000000";
      process.env.EG_REVIEW_OTP = "77889";
      try {
        const reviewSend = await fetch(`${base}/api/v1/auth/send-code`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-app-client": "probazar" },
          body: JSON.stringify({ phone: "90 000 00 00" }),
        });
        assert.equal(reviewSend.status, 200);
        const reviewBody = (await reviewSend.json()) as { ok?: boolean; testCode?: string; demoCode?: string };
        assert.equal(reviewBody.ok, true);
        assert.equal(reviewBody.testCode, undefined);
        assert.equal(reviewBody.demoCode, undefined);

        const bad = await fetch(`${base}/api/v1/auth/login`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-app-client": "probazar" },
          body: JSON.stringify({ phone: "900000000", code: "1234" }),
        });
        assert.equal(bad.status, 400);

        const reviewLogin = await fetch(`${base}/api/v1/auth/login`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-app-client": "probazar" },
          body: JSON.stringify({ phone: "900000000", code: "77889" }),
        });
        assert.equal(reviewLogin.status, 200);
        const session = (await reviewLogin.json()) as { token?: string };
        assert.ok(session.token);
      } finally {
        if (prevReview.live === undefined) delete process.env.USMS_LIVE;
        else process.env.USMS_LIVE = prevReview.live;
        if (prevReview.phone === undefined) delete process.env.EG_REVIEW_PHONE;
        else process.env.EG_REVIEW_PHONE = prevReview.phone;
        if (prevReview.otp === undefined) delete process.env.EG_REVIEW_OTP;
        else process.env.EG_REVIEW_OTP = prevReview.otp;
      }
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});
