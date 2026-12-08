import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  closeBuilder,
  listBuilders,
  listMyBuilders,
  postBuilder,
  registerMaster,
  useConstructionRepository,
  rememberMasterSubscription,
  requestGuestCode,
  startMasterSub,
  confirmSubPayment,
  verifyGuestCode,
} from "./store";
import { readDevOtp, resetSmsBudget } from "./sms";
import { constructionDatabaseStatus } from "./constructionDb";
import { MASTER_SUB_DAYS, MASTER_SUB_PRICE } from "./rules";

test.beforeEach(() => resetSmsBudget());

const employer = "998900000011";
const master = "998900000055";

test("qurilish jadvallari anonim mijozga yopiq", () => {
  const sql = readFileSync(new URL("../../supabase/construction.sql", import.meta.url), "utf8");
  assert.match(sql, /create table if not exists public\.construction_jobs/);
  assert.match(sql, /create table if not exists public\.master_subscriptions/);
  assert.match(sql, /phone_number text not null/);
  assert.match(sql, /master_phone text not null unique/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /force row level security/);
  assert.match(sql, /revoke all on table public\.construction_jobs from anon/);
  assert.match(sql, /revoke all on table public\.master_subscriptions from authenticated/);
  assert.doesNotMatch(sql, /using\s*\(\s*true\s*\)/i);
  assert.doesNotMatch(sql, /grant /i);
});

test("qurilish bazasi ulanmagan deb qoladi", () => {
  const status = constructionDatabaseStatus();
  assert.equal(status.ready, false);
  assert.match(status.reason, /DATABASE_URL/);
});

test("obunasiz usta telefon va manzilni ko'rmaydi, egasi ko'radi", async () => {
  process.env.EG_OTP_DEV = "1";
  await requestGuestCode("employer", employer);
  const code = readDevOtp(employer);
  if (!code) throw new Error("Kod saqlanmadi.");
  const pass = await verifyGuestCode("employer", employer, code, "Karim");
  const street = "Bog ko'cha 12";
  const card = await postBuilder({
    kind: "job",
    name: "Karim",
    phone: employer,
    guestToken: pass.token,
    trade: "plumb",
    region: "Andijon",
    area: "Shahrixon",
    address: street,
    text: "Santexnik kerak, 3 kunlik ish.",
    payKind: "deal",
    term: "day",
    workers: 1,
  });

  const hidden = await listBuilders("job", master);
  const row = hidden.find((item) => item.id === card.id);
  assert.ok(row);
  assert.equal(row.contactOpen, false);
  assert.equal(row.phone, "+998 90 *** ** 11");
  assert.equal(row.address, "");
  assert.equal(row.area, "Shahrixon");

  const mine = await listMyBuilders(employer, "job", pass.token);
  const own = mine.find((item) => item.id === card.id);
  assert.ok(own);
  assert.equal(own.contactOpen, true);
  assert.equal(own.address, street);
  assert.match(own.phone, /11$/);

  rememberMasterSubscription(master, Date.now() + 7 * 24 * 60 * 60 * 1000);
  const open = await listBuilders("job", master);
  const shown = open.find((item) => item.id === card.id);
  assert.ok(shown);
  assert.equal(shown.contactOpen, true);
  assert.equal(shown.address, street);
  assert.match(shown.phone, /11$/);

  await closeBuilder(card.id, employer, pass.token);
  const board = await listBuilders("job", master);
  assert.equal(board.some((item) => item.id === card.id), false);
  const history = await listMyBuilders(employer, "job", pass.token);
  const closed = history.find((item) => item.id === card.id);
  assert.equal(closed?.status, "filled");
  assert.equal(closed?.contactOpen, true);
});

test("usta bir oy bepul, keyin obunasiz manzil va telefon yopiq", async () => {
  const phone = "998900000066";
  const first = await registerMaster("Jasur", phone);
  assert.equal(first.active, true);
  assert.equal(first.price, MASTER_SUB_PRICE);
  assert.equal(first.days, MASTER_SUB_DAYS);
  const again = await registerMaster("Jasur", "+998 90 000 00 66");
  assert.equal(again.until, first.until);

  process.env.EG_OTP_DEV = "1";
  await requestGuestCode("employer", "998900000077");
  const code = readDevOtp("998900000077");
  if (!code) throw new Error("Kod saqlanmadi.");
  const pass = await verifyGuestCode("employer", "998900000077", code, "Olim");
  const street = "Yangi ko'cha 4";
  const card = await postBuilder({
    kind: "job",
    name: "Olim",
    phone: "998900000077",
    guestToken: pass.token,
    trade: "electric",
    region: "Andijon",
    area: "Shahrixon",
    address: street,
    text: `Elektrik kerak, ${street}, 2 kunlik ish.`,
    payKind: "deal",
    term: "day",
    workers: 1,
  });

  const open = await listBuilders("job", phone);
  const shown = open.find((item) => item.id === card.id);
  assert.ok(shown);
  assert.equal(shown.contactOpen, true);
  assert.equal(shown.address, street);

  rememberMasterSubscription(phone, Date.now() - 1000);
  const hidden = await listBuilders("job", phone);
  const locked = hidden.find((item) => item.id === card.id);
  assert.ok(locked);
  assert.equal(locked.contactOpen, false);
  assert.equal(locked.address, "");
  assert.equal(locked.text.includes(street), false);
  assert.equal(locked.phone.includes("998900000077"), false);
  assert.match(locked.phone, /\*\*/);

  const asked = await startMasterSub(phone);
  assert.equal(asked.active, false);
  assert.equal(asked.payPending, true);
  assert.equal(asked.price, MASTER_SUB_PRICE);
  const stillLocked = await listBuilders("job", phone);
  assert.equal(stillLocked.find((item) => item.id === card.id)?.contactOpen, false);
  assert.ok(asked.payRequestId);
  const renewed = confirmSubPayment(true, asked.payRequestId ?? "");
  assert.equal(renewed.status, "confirmed");
  const after = await listBuilders("job", phone);
  const unlocked = after.find((item) => item.id === card.id);
  assert.equal(unlocked?.contactOpen, true);
  assert.equal(unlocked?.address, street);
  await assert.rejects(startMasterSub("998900000088"));
});

test("ish e'loniga 4 tagacha ixtiyoriy rasm qo'shiladi", async () => {
  process.env.EG_OTP_DEV = "1";
  const phone = "998900000088";
  await requestGuestCode("employer", phone);
  const code = readDevOtp(phone);
  if (!code) throw new Error("Kod saqlanmadi.");
  const pass = await verifyGuestCode("employer", phone, code, "Sardor");
  const shot = "https://example.com/job-images/paint.jpg";
  const card = await postBuilder({
    kind: "job",
    name: "Sardor",
    phone,
    guestToken: pass.token,
    trade: "paint",
    region: "Andijon",
    area: "Shahrixon",
    address: "Bog ko'cha 8",
    text: "Bo'yoqchi kerak, 2 kunlik ish.",
    payKind: "deal",
    term: "day",
    workers: 1,
    photos: [shot, shot, shot, shot],
  });
  assert.equal(card.photos.length, 4);
  assert.equal(card.photo, shot);
  const hidden = await listBuilders("job");
  const row = hidden.find((item) => item.id === card.id);
  assert.equal(row?.photos.length, 4);
  await assert.rejects(
    postBuilder({
      kind: "job",
      name: "Sardor",
      phone,
      guestToken: pass.token,
      trade: "paint",
      region: "Andijon",
      area: "Shahrixon",
      address: "Bog ko'cha 8",
      text: "Bo'yoqchi kerak, 2 kunlik ish.",
      payKind: "deal",
      term: "day",
      workers: 1,
      photos: [shot, shot, shot, shot, shot],
    }),
    /4 tadan/,
  );
  await assert.rejects(
    postBuilder({
      kind: "job",
      name: "Sardor",
      phone,
      guestToken: pass.token,
      trade: "paint",
      region: "Andijon",
      area: "Shahrixon",
      address: "Bog ko'cha 8",
      text: "Bo'yoqchi kerak, 2 kunlik ish.",
      payKind: "deal",
      term: "day",
      workers: 1,
      photos: ["data:image/jpeg;base64,abc"],
    }),
    /yuklang/,
  );
});

test("usta 30 kuni qayta ro'yxatda uzaymaydi", async () => {
  const saved = new Map<string, number>();
  const tail = (phone: string) => phone.replace(/\D/g, "").slice(-9);
  await useConstructionRepository({
    async listJobs() {
      return [];
    },
    async upsertJob() {},
    async removeJob() {},
    async subscriptionUntil(phone) {
      const until = saved.get(tail(phone)) ?? null;
      return until != null && until > Date.now() ? until : null;
    },
    async readSubscription(phone) {
      return saved.get(tail(phone)) ?? null;
    },
    async ensureTrial(phone, until) {
      const key = tail(phone);
      if (!saved.has(key)) saved.set(key, until);
    },
    async renewSubscription(phone, until) {
      saved.set(tail(phone), until);
    },
  });
  const phone = "998900000166";
  const first = await registerMaster("Tohir", phone);
  const again = await registerMaster("Tohir", "+998 90 000 01 66");
  assert.equal(again.until, first.until);
  assert.equal(again.active, true);
});
