import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Actor } from "./actorContext";
import {
  createFileDeliveryRepository,
  type DeliveryOrder,
  type DeliveryRepository,
  type DeliveryUser,
  type LoginChallenge,
} from "./deliveryRepo";
import { t } from "../i18n";
import { listSubPayments } from "./subPay";
import { assertSmsBudget, makeOtpCode, noteSmsSent, planOtp, sendLoginCode } from "./sms";
import { kmBetween } from "../services/distance";
import { addressScore, latinKey } from "../services/uzbekAddress";
import { sendPushNotification } from "./expoPush";
import { setAccountNotify } from "./notifyBus";
import { forgetMasterPhone } from "./constructionDb";
import { forgetFoodPhone } from "./foodDb";
import { forgetTripPhone } from "./tripDb";
import { attachSignedInUser, forgetPartnerMemory, profilePhoto, setPushToken } from "./store";
import { listingArea } from "./places";
import {
  asVehicle,
  docsNeeded,
  quoteCancel,
  quoteDelivery,
  quoteDeliveryFee,
  quoteRelease,
  vehicleFits,
  GPS_STALE_MS,
  PING_MS,
  PUSH_GPS_MS,
  matchRadiusKm,
  DOC_LABEL,
  COURIER_GIFT_SOM,
} from "./rules";
import type {
  Account,
  AdminBoard,
  AdminDocReview,
  CourierBoard,
  CourierDocKind,
  CourierDocs,
  CourierKassa,
  CourierOrder,
  DocStatus,
  JobTiming,
  LedgerEntry,
  LiveJob,
  MapPin,
  OtpChallenge,
  Role,
  SenderOrder,
  VehicleKind,
} from "../types";

const OTP_MS = 3 * 60_000;
const OTP_TRIES = 5;
const SESSION_MS = 30 * 24 * 60 * 60_000;

let repository: DeliveryRepository | null = null;
let ready = false;
let reason = "DATABASE_URL yo'q. Yetkazib berish buyurtmalari PostgreSQL da saqlanmaydi.";

export function useDeliveryRepository(next: DeliveryRepository | null, postgres = false) {
  repository = next;
  ready = Boolean(postgres && next);
  if (!next) {
    reason = "DATABASE_URL yo'q. Yetkazib berish buyurtmalari PostgreSQL da saqlanmaydi.";
  }
}

export function deliveryDatabaseStatus(): { ready: boolean; reason: string } {
  return { ready, reason };
}

export function setDeliveryDatabaseReason(next: string) {
  reason = next;
  ready = false;
}

export function markDeliveryDatabaseReady() {
  ready = repository != null;
  if (ready) reason = "";
}

function repo(): DeliveryRepository {
  if (!repository) {
    throw new Error("Yetkazib berish bazasi ulanmagan. Buyurtma saqlanmadi.");
  }
  return repository;
}

function fail(message: string): never {
  throw new Error(message);
}

async function rememberUsedPlaces(places: { label: string; lat?: number | null; lng?: number | null }[]) {
  const seen = new Set<string>();
  for (const place of places) {
    const label = place.label.trim();
    const key = latinKey(label);
    if (key.length < 3 || key.startsWith("tanlangan nuqta") || seen.has(key)) continue;
    seen.add(key);
    const lat = typeof place.lat === "number" && Number.isFinite(place.lat) ? place.lat : null;
    const lng = typeof place.lng === "number" && Number.isFinite(place.lng) ? place.lng : null;
    try {
      await repo().bumpAddressUse({ key, label, lat, lng });
    } catch {
      // Hisob buyurtmani to'xtatmaydi.
    }
  }
}

export async function suggestAddresses(query: string): Promise<{ label: string; lat: number | null; lng: number | null; uses: number }[]> {
  const key = latinKey(query);
  if (key.length < 2) return [];
  const rows = await repo().listAddressUses(400);
  return rows
    .map((row) => ({ row, score: addressScore(key, row.key) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.row.uses - a.row.uses || b.score - a.score)
    .slice(0, 4)
    .map((item) => ({ label: item.row.label, lat: item.row.lat, lng: item.row.lng, uses: item.row.uses }));
}

function digits(phone: string): string {
  return phone.replace(/\D/g, "");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function sameHash(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function newId(prefix: string): string {
  return `${prefix}${randomBytes(8).toString("hex")}`;
}

function adminPhones(): string[] {
  return (process.env.EG_ADMIN_PHONES ?? "")
    .split(/[,;\s]+/)
    .map((item: string) => item.replace(/\D/g, ""))
    .filter((item: string) => item.length >= 9);
}

function applyServerAdmin(user: DeliveryUser): boolean {
  const phone = digits(user.phone);
  const match = adminPhones().some((item) => phone === item || phone.endsWith(item.slice(-9)));
  if (user.isAdmin === match) return false;
  user.isAdmin = match;
  return true;
}

function blankUser(input: { role: Role; name: string; phone: string; vehicle: VehicleKind | null }): DeliveryUser {
  const now = Date.now();
  const id = newId("u");
  const gift = input.role === "courier";
  return {
    id,
    phone: input.phone,
    role: input.role,
    isAdmin: false,
    name: input.name,
    balance: gift ? COURIER_GIFT_SOM : 0,
    vehicle: input.role === "courier" ? input.vehicle : null,
    shiftOn: false,
    shiftStartedAt: null,
    lat: null,
    lng: null,
    locationAt: null,
    phoneVerified: false,
    passwordHash: null,
    pushToken: null,
    passportUri: null,
    licenseUri: null,
    vehicleDocUri: null,
    passportStatus: "none",
    licenseStatus: "none",
    vehicleStatus: "none",
    passportNote: null,
    licenseNote: null,
    vehicleNote: null,
    ledger: gift
      ? [
          {
            id: newId("l"),
            userId: id,
            kind: "deposit",
            amount: COURIER_GIFT_SOM,
            label: "Ro'yxat hadyasi",
            jobId: null,
            at: now,
            balance: COURIER_GIFT_SOM,
          },
        ]
      : [],
    createdAt: now,
    updatedAt: now,
  };
}

function docStatus(user: DeliveryUser, kind: CourierDocKind): DocStatus {
  if (kind === "license") return user.licenseStatus;
  if (kind === "vehicle") return user.vehicleStatus;
  return user.passportStatus;
}

function docUri(user: DeliveryUser, kind: CourierDocKind): string | null {
  if (kind === "license") return user.licenseUri;
  if (kind === "vehicle") return user.vehicleDocUri;
  return user.passportUri;
}

function docNote(user: DeliveryUser, kind: CourierDocKind): string | null {
  if (kind === "license") return user.licenseNote;
  if (kind === "vehicle") return user.vehicleNote;
  return user.passportNote;
}

function docReviews(users: DeliveryUser[]): AdminDocReview[] {
  const kinds: CourierDocKind[] = ["passport", "license", "vehicle"];
  const rows: AdminDocReview[] = [];
  for (const user of users) {
    if (user.role !== "courier" || !user.vehicle) continue;
    const needed = docsNeeded(user.vehicle);
    for (const kind of kinds) {
      if (!needed.includes(kind)) continue;
      const status = docStatus(user, kind);
      const uri = docUri(user, kind);
      if (!uri || (status !== "pending" && status !== "rejected")) continue;
      rows.push({
        courierId: user.id,
        who: user.name,
        phone: user.phone,
        vehicle: user.vehicle,
        kind,
        uri,
        status,
        note: docNote(user, kind),
      });
    }
  }
  return rows.sort((left, right) => (left.status === right.status ? 0 : left.status === "pending" ? -1 : 1));
}

function docsOf(user: DeliveryUser): CourierDocs | null {
  if (user.role !== "courier" || !user.vehicle) return null;
  const needed = docsNeeded(user.vehicle);
  const status = {
    passport: user.passportStatus,
    license: user.licenseStatus,
    vehicle: user.vehicleStatus,
  };
  const notes = {
    passport: user.passportNote,
    license: user.licenseNote,
    vehicle: user.vehicleNote,
  };
  const missing = needed.filter((kind) => status[kind] !== "approved");
  return {
    passport: user.passportUri,
    license: user.licenseUri,
    vehicle: user.vehicleDocUri,
    needed,
    readyCount: needed.length - missing.length,
    needCount: needed.length,
    ready: missing.length === 0,
    pending: needed.filter((kind) => status[kind] === "pending").length,
    rejected: needed.filter((kind) => status[kind] === "rejected").length,
    missing: missing.length ? missing.map((kind) => DOC_LABEL[kind]).join(", ") : null,
    status,
    notes,
  };
}

function toAccount(user: DeliveryUser): Account {
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    phone: user.phone,
    photo: user.photo ?? null,
    balance: user.role === "courier" ? user.balance : null,
    saved: { home: null, shop: null },
    vehicle: user.role === "courier" ? user.vehicle : null,
    shiftOn: user.role === "courier" && user.shiftOn,
    shiftStartedAt: user.role === "courier" ? user.shiftStartedAt : null,
    docs: docsOf(user),
    isAdmin: user.isAdmin,
  };
}

export function rememberActor(actor: Actor) {
  attachSignedInUser({
    id: actor.id,
    role: actor.role,
    name: actor.name,
    phone: actor.phone,
  });
}

export async function savePushToken(actor: Actor, token: string): Promise<void> {
  const next = token.trim();
  if (!next) return;
  const user = await repo().readUser(actor.id);
  if (!user) return;
  user.pushToken = next;
  user.updatedAt = Date.now();
  await repo().writeUser(user);
  attachSignedInUser({ id: user.id, role: user.role, name: user.name, phone: user.phone });
  setPushToken(user.id, next);
}

async function notifyAccount(
  userId: string | null | undefined,
  title: string,
  body: string,
  data: Record<string, unknown> = {},
  loud = false,
) {
  if (!userId) return;
  try {
    const user = await repo().readUser(userId);
    const token = user?.pushToken?.trim() ?? "";
    if (!token) return;
    await sendPushNotification(token, title, body, data, loud);
  } catch (caught) {
    console.warn(caught instanceof Error ? caught.message : "Push yuborilmadi.");
  }
}

const offerPushed = new Set<string>();

async function pushOffer(courierId: string, order: DeliveryOrder) {
  const key = `${courierId}:${order.id}`;
  if (offerPushed.has(key)) return;
  offerPushed.add(key);
  await notifyAccount(courierId, "Yangi Buyurtma!", `${order.pickup} → ${order.dropoff}`, { orderId: order.id }, true);
}

function hearsOffers(courier: DeliveryUser, now: number): boolean {
  return (
    courier.role === "courier" &&
    courier.shiftOn &&
    Boolean(courier.vehicle) &&
    docsApproved(courier) &&
    courier.lat != null &&
    courier.lng != null &&
    courier.locationAt != null &&
    now - courier.locationAt <= PUSH_GPS_MS
  );
}

async function notifyOpenCouriers(order: DeliveryOrder) {
  if (order.pickupLat == null || order.pickupLng == null || order.status !== "posted" || order.courierId) return;
  const pickup = { lat: order.pickupLat, lng: order.pickupLng };
  const now = Date.now();
  for (const courier of await repo().listUsers()) {
    if (!hearsOffers(courier, now) || !courier.vehicle || courier.lat == null || courier.lng == null) continue;
    if (!vehicleFits(courier.vehicle, order.vehicle)) continue;
    if (order.declinedBy.includes(courier.id)) continue;
    const km = kmBetween(pickup, { lat: courier.lat, lng: courier.lng });
    if (km > matchRadiusKm(courier.vehicle)) continue;
    await pushOffer(courier.id, order);
  }
}

async function announceNearby(courier: DeliveryUser) {
  const now = Date.now();
  if (!hearsOffers(courier, now) || !courier.vehicle || courier.lat == null || courier.lng == null) return;
  const here = { lat: courier.lat, lng: courier.lng };
  for (const order of await repo().listOrders()) {
    if (order.status !== "posted" || order.courierId) continue;
    if (order.readyAt > now) continue;
    if (order.declinedBy.includes(courier.id)) continue;
    if (order.pickupLat == null || order.pickupLng == null) continue;
    if (!vehicleFits(courier.vehicle, order.vehicle)) continue;
    const km = kmBetween({ lat: order.pickupLat, lng: order.pickupLng }, here);
    if (km > matchRadiusKm(courier.vehicle)) continue;
    await pushOffer(courier.id, order);
  }
}

export async function actorFromToken(token: string): Promise<Actor | null> {
  if (!repository || !token) return null;
  const session = await repository.readSession(sha256(token));
  if (!session || session.expiresAt < Date.now()) return null;
  const user = await repository.readUser(session.userId);
  if (!user || user.deleted) return null;
  if (!user.phoneVerified) {
    user.phoneVerified = true;
    user.updatedAt = Date.now();
    await repository.writeUser(user);
  }
  if (applyServerAdmin(user)) {
    user.updatedAt = Date.now();
    await repository.writeUser(user);
  }
  attachSignedInUser({ id: user.id, role: user.role, name: user.name, phone: user.phone });
  if (user.pushToken) setPushToken(user.id, user.pushToken);
  return { id: user.id, role: user.role, phone: user.phone, name: user.name, isAdmin: user.isAdmin };
}

function assertRole(role: string): Role {
  if (role !== "sender" && role !== "courier") fail("Rol noto'g'ri.");
  return role;
}

export async function registerAccount(input: {
  role: Role | string;
  name: string;
  phone: string;
  vehicle?: VehicleKind | null;
  deposit?: number;
}): Promise<Account> {
  const role = assertRole(input.role);
  const name = input.name.trim();
  const phone = digits(input.phone);
  if (name.length < 2) fail("Ismingizni yozing.");
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  const store = repo();
  const existing = await store.readUserByPhone(phone, role);
  if (existing) fail("Bu telefon allaqachon ro'yxatdan o'tgan. Kirishni tanlang.");
  const user = blankUser({
    role,
    name,
    phone,
    vehicle: role === "courier" ? asVehicle(input.vehicle) : null,
  });
  applyServerAdmin(user);
  await store.writeUser(user);
  return toAccount(user);
}

async function issueOtp(role: Role, phone: string): Promise<OtpChallenge> {
  const store = repo();
  assertSmsBudget(phone);
  const plan = planOtp(phone, makeOtpCode);
  const until = Date.now() + OTP_MS;
  if (plan.sendSms) await sendLoginCode(phone, plan.code);
  await store.writeOtp({ phone, role, codeHash: sha256(plan.code), expiresAt: until, tries: 0 });
  noteSmsSent(phone);
  return { phone, until };
}

export async function requestLogin(input: { role: Role | string; phone: string }): Promise<OtpChallenge> {
  const role = assertRole(input.role);
  const phone = digits(input.phone);
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  return issueOtp(role, phone);
}

async function matchOtp(phone: string, role: Role, typed: string): Promise<void> {
  const store = repo();
  const row = await store.readOtp(phone, role);
  if (!row) fail("Avval kodni yuboring.");
  if (Date.now() > row.expiresAt) fail("Kod muddati tugadi. Qayta yuboring.");
  if (row.tries >= OTP_TRIES) fail("Kod noto'g'ri. Qayta yuboring.");
  if (!sameHash(sha256(typed), row.codeHash)) {
    row.tries += 1;
    await store.writeOtp(row);
    fail("Kod noto'g'ri.");
  }
}

const PARTNER_GRANT_MS = 180 * 24 * 60 * 60 * 1000;
const PARTNER_GRANT_ROLE = "partner" as Role;
const partnerProofs = new Map<string, { phone: string; expiresAt: number }>();

function rememberPartnerProof(phone: string, proof: string, expiresAt: number) {
  partnerProofs.set(proof, { phone, expiresAt });
}

async function savePartnerGrant(phone: string, proof: string): Promise<void> {
  const expiresAt = Date.now() + PARTNER_GRANT_MS;
  rememberPartnerProof(phone, proof, expiresAt);
  await repo().writeOtp({
    phone,
    role: PARTNER_GRANT_ROLE,
    codeHash: sha256(proof),
    expiresAt,
    tries: 0,
  });
}

async function partnerGrantOk(proof: string, phone: string): Promise<boolean> {
  const row = partnerProofs.get(proof);
  if (row && row.phone === phone && row.expiresAt >= Date.now()) return true;
  if (row) partnerProofs.delete(proof);
  const stored = await repo().readOtp(phone, PARTNER_GRANT_ROLE);
  if (!stored || stored.expiresAt < Date.now()) return false;
  if (!sameHash(stored.codeHash, sha256(proof))) return false;
  rememberPartnerProof(phone, proof, stored.expiresAt);
  return true;
}

function clearPartnerGrantMemory(phone: string) {
  for (const [proof, row] of partnerProofs) {
    if (row.phone === phone) partnerProofs.delete(proof);
  }
}

/** Partner kirishi: SMS kodni tekshiradi, hisob ochmaydi, 30 daqiqa yaroqli tasdiq qaytaradi. */
export async function checkPartnerCode(input: { phone: string; code: string; consume?: boolean }): Promise<{ ok: true; proof: string }> {
  const phone = digits(input.phone);
  const typed = input.code.replace(/\D/g, "");
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  if (typed.length < 4) fail("Kod noto'g'ri.");
  await matchOtp(phone, "courier", typed);
  await repo().deleteOtp(phone, "courier");
  const proof = randomBytes(32).toString("hex");
  await savePartnerGrant(phone, proof);
  return { ok: true, proof };
}

/** Haydovchi va usta: SMS tasdig'i borligini tekshiradi. Tasdiq kuryer uchun ham qoladi. */
export async function assertPartnerProof(input: { proof: string; phone: string }): Promise<{ ok: true }> {
  const phone = digits(input.phone);
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  if (!(await partnerGrantOk(input.proof ?? "", phone))) fail("Kod muddati tugadi. Qayta yuboring.");
  return { ok: true };
}

/** Kuryer: SMS tasdig'i bilan hisob va sessiyani ochadi. Ikkinchi SMS ketmaydi. */
export async function openCourierWithProof(input: { proof: string; phone: string; name: string }): Promise<{ account: Account; token: string }> {
  const phone = digits(input.phone);
  const name = input.name.trim();
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  if (name.length < 2) fail("Ismingizni yozing.");
  if (!(await partnerGrantOk(input.proof ?? "", phone))) fail("Kod muddati tugadi. Qayta yuboring.");
  const store = repo();
  const user = (await store.readUserByPhone(phone, "courier")) ?? blankUser({ role: "courier", name, phone, vehicle: "moto" });
  if (user.name.trim() !== name) user.name = name;
  user.phoneVerified = true;
  user.updatedAt = Date.now();
  applyServerAdmin(user);
  await store.writeUser(user);
  const token = randomBytes(32).toString("hex");
  await store.writeSession({ tokenHash: sha256(token), userId: user.id, expiresAt: Date.now() + SESSION_MS });
  return { account: toAccount(user), token };
}

export async function verifyLogin(input: {
  role: Role | string;
  phone: string;
  code: string;
}): Promise<{ account: Account; token: string }> {
  const role = assertRole(input.role);
  const phone = digits(input.phone);
  const typed = input.code.replace(/\D/g, "");
  const store = repo();
  await matchOtp(phone, role, typed);
  const user = (await store.readUserByPhone(phone, role)) ?? blankUser({ role, name: "Mijoz", phone, vehicle: null });
  user.phoneVerified = true;
  user.updatedAt = Date.now();
  applyServerAdmin(user);
  await store.writeUser(user);
  await store.deleteOtp(phone, role);
  const token = randomBytes(32).toString("hex");
  await store.writeSession({ tokenHash: sha256(token), userId: user.id, expiresAt: Date.now() + SESSION_MS });
  return { account: toAccount(user), token };
}

const LOGIN_CHALLENGE_MS = 10 * 60 * 1000;

export function authMethod(): { mode: "telegram"; username: string } | { mode: "code" } {
  const token = process.env.TELEGRAM_LOGIN_BOT_TOKEN?.trim() ?? "";
  const username = (process.env.TELEGRAM_LOGIN_BOT_USERNAME ?? "").trim().replace(/^@/, "");
  if (!token || !/^[A-Za-z0-9_]{5,32}$/.test(username)) return { mode: "code" };
  return { mode: "telegram", username };
}

function phoneTail(phone: string): string {
  return digits(phone).slice(-9);
}

function sameTail(left: string, right: string): boolean {
  const a = phoneTail(left);
  const b = phoneTail(right);
  return a.length === 9 && a === b;
}

function checkPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const split = stored.indexOf(":");
  if (split < 1) return false;
  const salt = stored.slice(0, split);
  const hash = stored.slice(split + 1);
  return sameHash(sha256(salt + password), hash);
}

async function openSession(user: DeliveryUser): Promise<{ account: Account; token: string }> {
  user.phoneVerified = true;
  user.updatedAt = Date.now();
  applyServerAdmin(user);
  await repo().writeUser(user);
  const token = randomBytes(32).toString("hex");
  await repo().writeSession({ tokenHash: sha256(token), userId: user.id, expiresAt: Date.now() + SESSION_MS });
  return { account: toAccount(user), token };
}

async function freshChallenge(input: { phone: string; role: Role; purpose: "signup" | "reset"; name: string }): Promise<LoginChallenge> {
  const row: LoginChallenge = {
    id: randomBytes(9).toString("hex"),
    phone: input.phone,
    role: input.role,
    purpose: input.purpose,
    name: input.name,
    chatId: null,
    confirmed: false,
    expiresAt: Date.now() + LOGIN_CHALLENGE_MS,
  };
  await repo().writeLoginChallenge(row);
  return row;
}

function liveChallenge(row: LoginChallenge | null): LoginChallenge {
  if (!row || Date.now() > row.expiresAt) fail("Tasdiqlash muddati tugadi. Qaytadan boshlang.");
  return row;
}

export async function beginTelegramSignup(input: { role: Role | string; name: string; phone: string }): Promise<LoginChallenge> {
  if (authMethod().mode !== "telegram") fail("Telegram tasdig'i hali yoqilmagan.");
  const role = assertRole(input.role);
  const typedName = input.name.trim();
  const name = typedName.length >= 2 ? typedName : "Mijoz";
  const phone = digits(input.phone);
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  return freshChallenge({ phone, role, purpose: "signup", name });
}

export async function beginPasswordReset(input: { role: Role | string; phone: string }): Promise<LoginChallenge> {
  if (authMethod().mode !== "telegram") fail("Telegram tasdig'i hali yoqilmagan.");
  const role = assertRole(input.role);
  const phone = digits(input.phone);
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  const user = await repo().readUserByPhone(phone, role);
  if (!user) fail("Bu telefon bilan hisob topilmadi. Avval ro'yxatdan o'ting.");
  return freshChallenge({ phone, role, purpose: "reset", name: user.name });
}

export async function telegramSignupStatus(id: string): Promise<{ state: "wait" | "confirmed" | "expired" }> {
  const row = await repo().readLoginChallenge(id.trim());
  if (!row || Date.now() > row.expiresAt) return { state: "expired" };
  return { state: row.confirmed ? "confirmed" : "wait" };
}

export async function attachLoginChat(id: string, chatId: number): Promise<boolean> {
  const row = await repo().readLoginChallenge(id.trim());
  if (!row || Date.now() > row.expiresAt || row.confirmed) return false;
  row.chatId = chatId;
  await repo().writeLoginChallenge(row);
  return true;
}

export async function confirmLoginContact(chatId: number, phone: string, own: boolean): Promise<"ok" | "mismatch" | "missing"> {
  if (!own) return "mismatch";
  const row = await repo().readLoginChallengeByChat(chatId);
  if (!row || Date.now() > row.expiresAt) return "missing";
  if (!sameTail(row.phone, phone)) return "mismatch";
  row.confirmed = true;
  await repo().writeLoginChallenge(row);
  return "ok";
}

async function openConfirmed(row: LoginChallenge): Promise<{ account: Account; token: string }> {
  if (!row.confirmed) fail("Avval Telegramda raqamni yuboring.");
  const existing = await repo().readUserByPhone(row.phone, row.role);
  if (existing) return openSession(existing);
  if (row.purpose !== "signup") fail("Bu telefon bilan hisob topilmadi. Avval ro'yxatdan o'ting.");
  const user = blankUser({ role: row.role, name: row.name, phone: row.phone, vehicle: null });
  user.phoneVerified = true;
  return openSession(user);
}

export async function finishTelegramSignup(input: { id: string; password?: string }): Promise<{ account: Account; token: string }> {
  const row = liveChallenge(await repo().readLoginChallenge(input.id.trim()));
  if (row.purpose !== "signup") fail("Avval Telegramda raqamni yuboring.");
  return openConfirmed(row);
}

export async function finishPasswordReset(input: { id: string; password?: string }): Promise<{ account: Account; token: string }> {
  const row = liveChallenge(await repo().readLoginChallenge(input.id.trim()));
  if (row.purpose !== "reset") fail("Avval Telegramda raqamni yuboring.");
  return openConfirmed(row);
}

export async function loginWithPassword(input: { role: Role | string; phone: string; password: string }): Promise<{ account: Account; token: string }> {
  const role = assertRole(input.role);
  const phone = digits(input.phone);
  const password = input.password.trim();
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  if (password.length < 6) fail("Parol kamida 6 ta belgi bo'lsin.");
  const user = await repo().readUserByPhone(phone, role);
  if (!user) fail("Bu telefon bilan hisob topilmadi. Avval ro'yxatdan o'ting.");
  if (!user.passwordHash) fail("Parol yo'q. Telegramda yangi parol qo'ying.");
  if (!checkPassword(password, user.passwordHash)) fail("Parol noto'g'ri.");
  return openSession(user);
}

export async function saveProfile(
  actor: Actor,
  input: { name?: string; phone?: string; photo?: string | null },
): Promise<Account> {
  const user = await repo().readUser(actor.id);
  if (!user) fail("Hisob topilmadi.");
  const name = (input.name ?? user.name).trim();
  const phone = digits(input.phone ?? user.phone);
  if (name.length < 2) fail("Ismingizni yozing.");
  if (phone.length < 9) fail("Telefon raqamini to'liq yozing.");
  if (phone !== digits(user.phone)) fail("Telefon raqamini tasdiqlash kodi bilan almashtiring.");
  user.name = name;
  user.phone = digits(user.phone);
  if (input.photo !== undefined) user.photo = profilePhoto(input.photo);
  user.updatedAt = Date.now();
  await repo().writeUser(user);
  attachSignedInUser({ id: user.id, role: user.role, name: user.name, phone: user.phone });
  return toAccount(user);
}

export async function requestPhoneChange(actor: Actor, phone: string): Promise<OtpChallenge> {
  const next = digits(phone);
  if (next.length < 9) fail("Telefon raqamini to'liq yozing.");
  const user = await repo().readUser(actor.id);
  if (!user) fail("Hisob topilmadi.");
  if (next === digits(user.phone)) fail("Bu hozirgi raqamingiz.");
  const taken = (await repo().listUsers()).find((item) => item.id !== user.id && item.role === user.role && digits(item.phone) === next);
  if (taken) fail("Bu telefon bilan boshqa hisob bor.");
  assertSmsBudget(next);
  const plan = planOtp(next, makeOtpCode);
  const until = Date.now() + OTP_MS;
  if (plan.sendSms) await sendLoginCode(next, plan.code);
  await repo().writeOtp({ phone: next, role: user.role, codeHash: sha256(plan.code), expiresAt: until, tries: 0 });
  noteSmsSent(next);
  return { phone: next, until };
}

export async function confirmPhoneChange(actor: Actor, input: { phone: string; code: string; name?: string }): Promise<Account> {
  const user = await repo().readUser(actor.id);
  if (!user) fail("Hisob topilmadi.");
  const next = digits(input.phone);
  const typed = input.code.replace(/\D/g, "");
  const row = await repo().readOtp(next, user.role);
  if (!row) fail("Avval kodni yuboring.");
  if (Date.now() > row.expiresAt) fail("Kod muddati tugadi. Qayta yuboring.");
  if (row.tries >= OTP_TRIES) fail("Kod noto'g'ri. Qayta yuboring.");
  if (!sameHash(sha256(typed), row.codeHash)) {
    row.tries += 1;
    await repo().writeOtp(row);
    fail("Kod noto'g'ri.");
  }
  const taken = (await repo().listUsers()).find((item) => item.id !== user.id && item.role === user.role && digits(item.phone) === next);
  if (taken) fail("Bu telefon bilan boshqa hisob bor.");
  const name = (input.name ?? user.name).trim();
  if (name.length < 2) fail("Ismingizni yozing.");
  user.name = name;
  user.phone = next;
  user.phoneVerified = true;
  user.updatedAt = Date.now();
  applyServerAdmin(user);
  await repo().writeUser(user);
  await repo().deleteOtp(next, user.role);
  attachSignedInUser({ id: user.id, role: user.role, name: user.name, phone: user.phone });
  return toAccount(user);
}

export async function accountOf(actor: Actor): Promise<Account> {
  const user = await repo().readUser(actor.id);
  if (!user || user.deleted) fail("Hisob topilmadi.");
  return toAccount(user);
}

export async function deleteOwnAccount(actor: Actor): Promise<void> {
  const store = repo();
  const user = await store.readUser(actor.id);
  if (!user || user.deleted) fail("Hisob topilmadi.");
  const phone = user.phone;
  const role = user.role;
  user.deleted = true;
  user.name = "O'chirilgan";
  user.phone = `deleted${user.id}`;
  user.photo = null;
  user.pushToken = null;
  user.passwordHash = null;
  user.phoneVerified = false;
  user.lat = null;
  user.lng = null;
  user.locationAt = null;
  user.passportUri = null;
  user.licenseUri = null;
  user.vehicleDocUri = null;
  user.shiftOn = false;
  user.updatedAt = Date.now();
  await store.writeUser(user);
  await store.deleteOtp(phone, role);
  await store.deleteSessionsForUser(user.id);
  await store.deleteLoginChallenges(phone, role);
  await forgetFoodPhone(phone).catch(() => undefined);
  await forgetTripPhone(phone).catch(() => undefined);
  await forgetMasterPhone(phone).catch(() => undefined);
}

export async function deletePartnerAccount(phone: string): Promise<void> {
  const key = digits(phone);
  if (key.length < 9) fail("Telefon raqamini to'liq yozing.");
  clearPartnerGrantMemory(key);
  await repo().deleteOtp(key, PARTNER_GRANT_ROLE).catch(() => undefined);
  forgetPartnerMemory(key);
  await forgetTripPhone(key).catch(() => undefined);
  await forgetMasterPhone(key).catch(() => undefined);
}

export async function deletePartnerAccountFor(actor: Actor, phone: string): Promise<void> {
  const key = digits(phone);
  if (key.length < 9) fail("Telefon raqamini to'liq yozing.");
  const mine = digits(actor.phone);
  const own = mine === key || mine.endsWith(key.slice(-9)) || key.endsWith(mine.slice(-9));
  if (!actor.isAdmin && !own) fail("Bu amal faqat administrator uchun.");
  await deletePartnerAccount(key);
}

function keepRegisteredPhone(phone: string, isAdmin = false): boolean {
  if (isAdmin) return true;
  const key = digits(phone);
  if (key.startsWith("deleted")) return true;
  const last9 = key.slice(-9);
  if (last9 === "900000000" || last9 === "902081155") return true;
  return adminPhones().some((item) => key === item || key.endsWith(item.slice(-9)) || last9 === item.slice(-9));
}

async function scrubRegisteredUser(user: DeliveryUser): Promise<void> {
  if (user.deleted) return;
  const phone = user.phone;
  const role = user.role;
  user.deleted = true;
  user.name = "O'chirilgan";
  user.phone = `deleted${user.id}`;
  user.photo = null;
  user.pushToken = null;
  user.passwordHash = null;
  user.phoneVerified = false;
  user.lat = null;
  user.lng = null;
  user.locationAt = null;
  user.passportUri = null;
  user.licenseUri = null;
  user.vehicleDocUri = null;
  user.shiftOn = false;
  user.updatedAt = Date.now();
  await repo().writeUser(user);
  await repo().deleteOtp(phone, role).catch(() => undefined);
  await repo().deleteSessionsForUser(user.id).catch(() => undefined);
  await repo().deleteLoginChallenges(phone, role).catch(() => undefined);
  await forgetFoodPhone(phone).catch(() => undefined);
  await deletePartnerAccount(phone).catch(() => undefined);
}

export async function purgeNonKeepAccounts(extraPhones: string[] = []): Promise<{ users: number; phones: number }> {
  const store = repo();
  const users = await store.listUsers();
  const phones = new Set<string>();
  for (const extra of extraPhones) {
    const key = digits(extra);
    if (key.length >= 9) phones.add(key);
  }
  let usersDropped = 0;
  for (const user of users) {
    if (keepRegisteredPhone(user.phone, user.isAdmin)) continue;
    phones.add(digits(user.phone));
    await scrubRegisteredUser(user);
    usersDropped += 1;
  }
  let phonesDropped = 0;
  for (const phone of phones) {
    if (keepRegisteredPhone(phone)) continue;
    await deletePartnerAccount(phone).catch(() => undefined);
    await store.deleteOtp(phone, "sender").catch(() => undefined);
    await store.deleteOtp(phone, "courier").catch(() => undefined);
    phonesDropped += 1;
  }
  return { users: usersDropped, phones: phonesDropped };
}

function timing(order: DeliveryOrder): JobTiming {
  const cancel = quoteCancel({
    status: order.status,
    acceptedAt: order.acceptedAt,
    arrivedAt: order.arrivedAt,
    feeBase: order.deliveryFee,
    waitFee: 0,
  });
  const release = quoteRelease({
    status: order.status,
    acceptedAt: order.acceptedAt,
    arrivedAt: order.arrivedAt,
    waitMaxed: false,
  });
  return {
    acceptedAt: order.acceptedAt,
    arrivedAt: order.arrivedAt,
    pickedUpAt: order.pickedUpAt,
    deliveredAt: order.deliveredAt,
    cancelledAt: order.cancelledAt,
    waitFee: 0,
    waitFreeLeftSec: 0,
    waitMaxed: false,
    cancelAllowed: cancel.allowed,
    cancelFee: cancel.fee,
    cancelTotal: cancel.total,
    cancelLabel: cancel.label,
    arriveAllowed: order.status === "accepted" && order.arrivedAt == null,
    releaseAllowed: release.allowed,
    releasePenalty: release.penalty,
    releaseLabel: release.label,
    noShowAllowed: release.noShow,
  };
}

function proof() {
  return {
    pickupPhoto: null,
    dropoffPhoto: null,
    signature: null,
    senderRating: null,
    courierRating: null,
  };
}

function senderView(order: DeliveryOrder, courierName: string | null): SenderOrder {
  return {
    id: order.id,
    pickup: order.pickup,
    dropoff: order.dropoff,
    item: order.item,
    deliveryFee: order.deliveryFee,
    status: order.status,
    courierName,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    note: order.note,
    distanceKm: null,
    pickupLat: order.pickupLat,
    pickupLng: order.pickupLng,
    dropoffLat: order.dropoffLat,
    dropoffLng: order.dropoffLng,
    courierLat: null,
    courierLng: null,
    courierOnline: false,
    courierKm: null,
    etaMinutes: null,
    headingTo: order.status === "accepted" ? "pickup" : order.status === "picked_up" ? "dropoff" : null,
    vehicle: order.vehicle,
    readyAt: order.readyAt,
    dropoffs:
      order.dropoffLat != null && order.dropoffLng != null
        ? [{ label: order.dropoff, lat: order.dropoffLat, lng: order.dropoffLng }]
        : [],
    stopIndex: 0,
    ...proof(),
    ...timing(order),
  };
}

function courierView(order: DeliveryOrder, senderName: string, assigned: boolean): CourierOrder {
  const open = order.status === "posted" && !order.courierId;
  return {
    id: order.id,
    pickup: order.pickup,
    dropoff: order.dropoff,
    item: order.item,
    deliveryFee: order.deliveryFee,
    courierPayout: order.courierPayout,
    commission: order.commission,
    status: order.status,
    senderName,
    customerName: assigned ? order.customerName : "",
    customerPhone: assigned ? order.customerPhone : "",
    note: order.note,
    distanceKm: null,
    courierKm: null,
    pickupLat: order.pickupLat,
    pickupLng: order.pickupLng,
    dropoffLat: order.dropoffLat,
    dropoffLng: order.dropoffLng,
    offeredToYou: false,
    pingUntil: null,
    acceptAllowed: open,
    acceptReason: open ? null : "Bu buyurtma band.",
    commissionCharged: order.commissionCharged,
    vehicle: order.vehicle,
    readyAt: order.readyAt,
    dropoffs: [],
    stopIndex: 0,
    ...proof(),
    ...timing(order),
  };
}

function boardPins(courier: DeliveryUser, orders: DeliveryOrder[]): MapPin[] {
  const pins: MapPin[] = [];
  const fresh =
    courier.lat != null &&
    courier.lng != null &&
    courier.locationAt != null &&
    Date.now() - courier.locationAt <= GPS_STALE_MS;
  if (fresh && courier.lat != null && courier.lng != null) {
    const busy = orders.some(
      (order) => order.courierId === courier.id && (order.status === "accepted" || order.status === "picked_up"),
    );
    pins.push({
      id: courier.id,
      kind: "courier",
      lat: courier.lat,
      lng: courier.lng,
      label: t("map.pin.courier"),
      tone: busy ? "busy" : "free",
    });
  }
  for (const order of orders) {
    if (order.status !== "posted" || order.courierId || order.declinedBy.includes(courier.id)) continue;
    if (order.pickupLat == null || order.pickupLng == null) continue;
    pins.push({
      id: order.id,
      kind: "job",
      lat: order.pickupLat,
      lng: order.pickupLng,
      label: t("map.pin.order"),
      tone: "job",
    });
  }
  return pins;
}

const offerSeen = new Map<string, number>();

function offerDeadline(courierId: string, orderId: string): number {
  const key = `${courierId}:${orderId}`;
  const start = offerSeen.get(key) ?? Date.now();
  if (!offerSeen.has(key)) offerSeen.set(key, start);
  return start + PING_MS;
}

async function offerFor(courier: DeliveryUser, orders: DeliveryOrder[], awake: boolean): Promise<CourierOrder | null> {
  if (!courier.shiftOn || !courier.vehicle || !docsApproved(courier)) return null;
  if (courier.lat == null || courier.lng == null || courier.locationAt == null) return null;
  if (Date.now() - courier.locationAt > GPS_STALE_MS) return null;
  const busy = orders.some(
    (order) => order.courierId === courier.id && (order.status === "accepted" || order.status === "picked_up"),
  );
  if (busy) return null;
  const here = { lat: courier.lat, lng: courier.lng };
  let best: { order: DeliveryOrder; km: number } | null = null;
  for (const order of orders) {
    if (order.status !== "posted" || order.courierId) continue;
    if (order.readyAt > Date.now()) continue;
    if (order.declinedBy.includes(courier.id)) continue;
    if (!vehicleFits(courier.vehicle, order.vehicle)) continue;
    if (order.pickupLat == null || order.pickupLng == null) continue;
    const km = kmBetween({ lat: order.pickupLat, lng: order.pickupLng }, here);
    if (km > matchRadiusKm(courier.vehicle)) continue;
    if (!best || km < best.km) best = { order, km };
  }
  if (!best) return null;
  const until = awake ? offerDeadline(courier.id, best.order.id) : null;
  if (until != null && until <= Date.now()) return null;
  const view = courierView(best.order, (await nameOf(best.order.senderId)) ?? "Buyurtmachi", false);
  const low = courier.balance < best.order.commission;
  return {
    ...view,
    offeredToYou: true,
    pingUntil: until,
    courierKm: Math.round(best.km * 10) / 10,
    acceptAllowed: !low,
    acceptReason: low ? "Depozit yetarli emas." : view.acceptReason,
  };
}

function emptyBoard(
  active: CourierOrder | null,
  waiting: CourierOrder[],
  completed: CourierOrder[],
  pins: MapPin[] = [],
  ping: CourierOrder | null = null,
): CourierBoard {
  return {
    active,
    ping,
    errandPing: null,
    nearby: [],
    waiting,
    waitingErrands: [],
    completed,
    errands: [],
    activeErrand: null,
    completedErrands: [],
    pins,
  };
}

async function nameOf(id: string | null): Promise<string | null> {
  if (!id) return null;
  const user = await repo().readUser(id);
  return user?.name ?? null;
}

function publicPlace(text: string): string {
  const parts = text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const named = parts.filter((part) => !/^\d/.test(part) && !/\d{3,}/.test(part));
  return (named[named.length - 1] || parts[parts.length - 1] || "Manzil").slice(0, 48);
}

export async function liveJobs(): Promise<LiveJob[]> {
  const orders = await repo().listLiveOrders(20);
  return orders.map((order) => {
      const area = listingArea(order.pickup, order.pickupLat, order.pickupLng);
      return {
        id: order.id,
        pickup: publicPlace(order.pickup),
        dropoff: publicPlace(order.dropoff),
        item: order.item,
        vehicle: order.vehicle,
        deliveryFee: order.deliveryFee,
        status: order.status,
        at: order.readyAt,
        region: area.region,
        district: area.district,
      };
    });
}

function point(lat?: number | null, lng?: number | null): { lat: number; lng: number } | null {
  if (lat == null || lng == null) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export async function createDeliveryOrder(
  actor: Actor,
  input: {
    senderId?: string;
    pickup: string;
    dropoff: string;
    item: string;
    deliveryFee?: number;
    customerName?: string;
    customerPhone: string;
    note?: string;
    pickupLat?: number | null;
    pickupLng?: number | null;
    dropoffLat?: number | null;
    dropoffLng?: number | null;
    district?: string | null;
    vehicle?: VehicleKind | null;
    readyAt?: number | null;
    dropoffs?: { label?: string; lat?: number | null; lng?: number | null }[] | null;
  },
): Promise<SenderOrder> {
  if (actor.role !== "sender") fail("E'lonni faqat buyurtmachi qo'yadi.");
  const pickup = input.pickup.trim();
  const dropoff = input.dropoff.trim();
  const item = input.item.trim();
  const customerPhone = digits(input.customerPhone);
  if (pickup.length < 2 || dropoff.length < 2 || !item) fail("Olib ketish va nima olib borilishini yozing.");
  if (customerPhone.length < 9) fail("Mijoz telefonini to'liq yozing.");
  const vehicle = asVehicle(input.vehicle);
  const quoted = quoteDeliveryFee({ distanceKm: 0, district: input.district, vehicle });
  const offered = Math.round(input.deliveryFee ?? 0);
  const deliveryFee = Number.isFinite(offered) && offered >= quoted.fee ? offered : quoted.fee;
  const money = quoteDelivery(deliveryFee);
  const now = Date.now();
  const from = point(input.pickupLat, input.pickupLng);
  const to = point(input.dropoffLat, input.dropoffLng);
  const order: DeliveryOrder = {
    id: `PX-${randomBytes(6).toString("hex")}`,
    senderId: actor.id,
    courierId: null,
    pickup,
    dropoff,
    item,
    customerName: (input.customerName ?? "").trim(),
    customerPhone,
    note: (input.note ?? "").trim(),
    deliveryFee,
    commission: money.commission,
    courierPayout: money.courierPayout,
    status: "posted",
    vehicle,
    readyAt: input.readyAt && input.readyAt > now ? input.readyAt : now,
    postedAt: now,
    acceptedAt: null,
    arrivedAt: null,
    pickedUpAt: null,
    deliveredAt: null,
    cancelledAt: null,
    commissionCharged: false,
    declinedBy: [],
    pickupLat: from?.lat ?? null,
    pickupLng: from?.lng ?? null,
    dropoffLat: to?.lat ?? null,
    dropoffLng: to?.lng ?? null,
    version: 1,
    updatedAt: now,
  };
  await repo().insertOrder(order);
  const saved = await repo().readOrder(order.id);
  if (!saved) fail("Buyurtma saqlanmadi.");
  await notifyOpenCouriers(saved);
  await rememberUsedPlaces([
    { label: saved.pickup, lat: saved.pickupLat, lng: saved.pickupLng },
    { label: saved.dropoff, lat: saved.dropoffLat, lng: saved.dropoffLng },
    ...(input.dropoffs ?? []).map((stop) => ({ label: stop.label ?? "", lat: stop.lat, lng: stop.lng })),
  ]);
  return senderView(saved, null);
}

export async function updateDelivery(
  actor: Actor,
  orderId: string,
  input: {
    pickup: string;
    dropoff: string;
    item: string;
    deliveryFee?: number;
    customerName?: string;
    customerPhone: string;
    note?: string;
    vehicle?: VehicleKind | null;
  },
): Promise<SenderOrder> {
  if (actor.role !== "sender") fail("E'lonni faqat buyurtmachi qo'yadi.");
  const store = repo();
  return store.transaction(async () => {
    const order = await store.readOrder(orderId);
    if (!order || order.senderId !== actor.id) fail("E'lon topilmadi.");
    if (order.status !== "posted") fail("Bu buyurtma allaqachon olingan.");
    const pickup = input.pickup.trim();
    const dropoff = input.dropoff.trim();
    const item = input.item.trim();
    const customerPhone = digits(input.customerPhone);
    if (pickup.length < 2 || dropoff.length < 2 || !item) fail("Olib ketish va nima olib borilishini yozing.");
    if (customerPhone.length < 9) fail("Mijoz telefonini to'liq yozing.");
    const vehicle = asVehicle(input.vehicle ?? order.vehicle);
    const quoted = quoteDeliveryFee({ distanceKm: 0, vehicle });
    const offered = Math.round(input.deliveryFee ?? 0);
    const deliveryFee = Number.isFinite(offered) && offered >= quoted.fee ? offered : quoted.fee;
    const money = quoteDelivery(deliveryFee);
    const now = Date.now();
    const next: DeliveryOrder = {
      ...order,
      pickup,
      dropoff,
      item,
      customerName: (input.customerName ?? "").trim(),
      customerPhone,
      note: (input.note ?? "").trim(),
      vehicle,
      deliveryFee,
      commission: money.commission,
      courierPayout: money.courierPayout,
      version: order.version + 1,
      updatedAt: now,
    };
    const saved = await store.saveOrderIf("posted", next);
    if (!saved) fail("Holat o'zgarmadi.");
    await rememberUsedPlaces([
      { label: saved.pickup, lat: saved.pickupLat, lng: saved.pickupLng },
      { label: saved.dropoff, lat: saved.dropoffLat, lng: saved.dropoffLng },
    ]);
    return senderView(saved, null);
  });
}

export async function listMine(actor: Actor): Promise<SenderOrder[]> {
  if (actor.role !== "sender") fail("Bu bo'lim buyurtmachi uchun.");
  const orders = await repo().listOrdersForSender(actor.id);
  const views: SenderOrder[] = [];
  for (const order of orders) {
    views.push(senderView(order, await nameOf(order.courierId)));
  }
  return views;
}

export async function cancelDelivery(actor: Actor, orderId: string): Promise<SenderOrder> {
  if (actor.role !== "sender") fail("Bekor qilish faqat buyurtmachi uchun.");
  const store = repo();
  const saved = await store.transaction(async () => {
    const order = await store.readOrder(orderId);
    if (!order || order.senderId !== actor.id) fail("E'lon topilmadi.");
    const cancel = quoteCancel({
      status: order.status,
      acceptedAt: order.acceptedAt,
      arrivedAt: order.arrivedAt,
      feeBase: order.deliveryFee,
      waitFee: 0,
    });
    if (!cancel.allowed) fail(cancel.label);
    const now = Date.now();
    const next: DeliveryOrder = {
      ...order,
      status: "cancelled",
      cancelledAt: now,
      version: order.version + 1,
      updatedAt: now,
    };
    const row = await store.saveOrderIf(order.status, next);
    if (!row) fail("Holat o'zgarmadi.");
    return row;
  });
  if (saved.courierId) {
    await notifyAccount(saved.courierId, "Buyurtma bekor", `${saved.item} buyurtmachi tomonidan bekor qilindi.`);
  }
  return senderView(saved, await nameOf(saved.courierId));
}

async function requireCourier(actor: Actor): Promise<DeliveryUser> {
  if (actor.role !== "courier") fail("Bu bo'lim kuryer uchun.");
  const user = await repo().readUser(actor.id);
  if (!user || user.role !== "courier") fail("Bu bo'lim kuryer uchun.");
  return user;
}

function docsApproved(user: DeliveryUser): boolean {
  if (!user.vehicle) return false;
  return docsNeeded(user.vehicle).every((kind) => docStatus(user, kind) === "approved");
}

export async function courierBoard(actor: Actor, awake = true): Promise<CourierBoard> {
  const courier = await requireCourier(actor);
  const orders = await repo().listOrders();
  const mine = orders.filter((order) => order.courierId === courier.id);
  const activeRow = mine.find((order) => order.status === "accepted" || order.status === "picked_up") ?? null;
  const waiting = orders.filter(
    (order) => order.status === "posted" && !order.courierId && !order.declinedBy.includes(courier.id),
  );
  const completed = mine.filter((order) => order.status === "delivered" || order.status === "cancelled");
  const senderName = async (order: DeliveryOrder) => (await nameOf(order.senderId)) ?? "Buyurtmachi";
  return emptyBoard(
    activeRow ? courierView(activeRow, await senderName(activeRow), true) : null,
    await Promise.all(waiting.map(async (order) => courierView(order, await senderName(order), false))),
    await Promise.all(completed.map(async (order) => courierView(order, await senderName(order), true))),
    boardPins(courier, orders),
    await offerFor(courier, orders, awake),
  );
}

export async function acceptDelivery(actor: Actor, orderId: string): Promise<CourierBoard> {
  const courier = await requireCourier(actor);
  if (!courier.shiftOn) fail("Avval smenani oching.");
  if (!docsApproved(courier)) fail("Avval hujjatlar tasdiqlansin.");
  const store = repo();
  const existing = (await store.listOrders()).find(
    (order) => order.courierId === courier.id && (order.status === "accepted" || order.status === "picked_up"),
  );
  if (existing) fail("Avval joriy buyurtmani yakunlang.");
  const order = await store.readOrder(orderId);
  if (!order) fail("Buyurtma topilmadi.");
  if (order.declinedBy.includes(courier.id)) fail("Bu buyurtmani rad etgansiz.");
  if (!vehicleFits(courier.vehicle ?? "moto", order.vehicle)) fail("Bu transport sizga mos emas.");
  if (courier.balance < order.commission) fail("Depozit yetarli emas.");
  const claimed = await store.claimPosted(orderId, courier.id, Date.now());
  if (!claimed) fail("Bu buyurtma band.");
  await notifyAccount(claimed.senderId, "Kuryer qabul qildi", `${courier.name} «${claimed.item}» ni oldi.`);
  return courierBoard(actor);
}

export async function declineDelivery(actor: Actor, orderId: string): Promise<CourierBoard> {
  const courier = await requireCourier(actor);
  const store = repo();
  await store.transaction(async () => {
    const order = await store.readOrder(orderId);
    if (!order || order.status !== "posted" || order.courierId) fail("Bu buyurtma band.");
    if (!order.declinedBy.includes(courier.id)) order.declinedBy.push(courier.id);
    order.version += 1;
    order.updatedAt = Date.now();
    const saved = await store.saveOrderIf("posted", order);
    if (!saved) fail("Bu buyurtma band.");
  });
  return courierBoard(actor);
}

export async function pickupDelivery(actor: Actor, orderId: string): Promise<CourierBoard> {
  const courier = await requireCourier(actor);
  const store = repo();
  await store.transaction(async () => {
    const order = await store.readOrder(orderId);
    if (!order || order.courierId !== courier.id) fail("Buyurtma topilmadi.");
    if (order.status !== "accepted") fail("Avval buyurtmani qabul qiling.");
    const now = Date.now();
    const next: DeliveryOrder = {
      ...order,
      status: "picked_up",
      pickedUpAt: now,
      arrivedAt: order.arrivedAt ?? now,
      version: order.version + 1,
      updatedAt: now,
    };
    const saved = await store.saveOrderIf("accepted", next);
    if (!saved) fail("Holat o'zgarmadi.");
    await notifyAccount(saved.senderId, "Mahsulot olindi", `${saved.item} yo'lda.`);
  });
  return courierBoard(actor);
}

export async function deliverDelivery(actor: Actor, orderId: string): Promise<CourierBoard> {
  const store = repo();
  await store.transaction(async () => {
    const courier = await requireCourier(actor);
    const order = await store.readOrder(orderId);
    if (!order || order.courierId !== courier.id) fail("Buyurtma topilmadi.");
    if (order.status !== "picked_up") fail("Avval buyurtmani oling.");
    if (order.commissionCharged) fail("Foiz allaqachon yechilgan.");
    if (courier.balance < order.commission) fail("Depozit yetarli emas.");
    const now = Date.now();
    const next: DeliveryOrder = {
      ...order,
      status: "delivered",
      deliveredAt: now,
      commissionCharged: true,
      version: order.version + 1,
      updatedAt: now,
    };
    const saved = await store.saveOrderIf("picked_up", next);
    if (!saved) fail("Holat o'zgarmadi.");
    courier.balance -= order.commission;
    courier.updatedAt = now;
    courier.ledger.unshift({
      id: newId("l"),
      userId: courier.id,
      kind: "commission",
      amount: -order.commission,
      label: "Vositachilik haqi",
      jobId: order.id,
      at: now,
      balance: courier.balance,
    });
    await store.writeUser(courier);
    await notifyAccount(saved.senderId, "Yetkazib berildi", `${saved.item} manzilga yetdi.`);
  });
  return courierBoard(actor);
}

export async function releaseDelivery(actor: Actor, orderId: string): Promise<CourierBoard> {
  const courier = await requireCourier(actor);
  const store = repo();
  await store.transaction(async () => {
    const order = await store.readOrder(orderId);
    if (!order || order.courierId !== courier.id) fail("Buyurtma topilmadi.");
    const release = quoteRelease({
      status: order.status,
      acceptedAt: order.acceptedAt,
      arrivedAt: order.arrivedAt,
      waitMaxed: false,
    });
    if (!release.allowed) fail(release.label);
    const now = Date.now();
    const next: DeliveryOrder = {
      ...order,
      status: "posted",
      courierId: null,
      acceptedAt: null,
      arrivedAt: null,
      version: order.version + 1,
      updatedAt: now,
    };
    const saved = await store.saveOrderIf("accepted", next);
    if (!saved) fail("Holat o'zgarmadi.");
    await notifyAccount(order.senderId, "Kuryer qaytardi", `${order.item} qayta e'longa chiqdi.`);
  });
  return courierBoard(actor);
}

export async function arriveDelivery(actor: Actor, orderId: string): Promise<CourierBoard> {
  const courier = await requireCourier(actor);
  const store = repo();
  await store.transaction(async () => {
    const order = await store.readOrder(orderId);
    if (!order || order.courierId !== courier.id) fail("Buyurtma topilmadi.");
    if (order.status !== "accepted") fail("Avval buyurtmani qabul qiling.");
    if (order.arrivedAt != null) return;
    const now = Date.now();
    const next: DeliveryOrder = { ...order, arrivedAt: now, version: order.version + 1, updatedAt: now };
    const saved = await store.saveOrderIf("accepted", next);
    if (!saved) fail("Holat o'zgarmadi.");
    await notifyAccount(saved.senderId, "Kuryer yetib keldi", `${saved.item} olish joyida kutmoqda.`);
  });
  return courierBoard(actor);
}

export async function pingCourier(actor: Actor, lat: number, lng: number, awake = true): Promise<CourierBoard> {
  const courier = await requireCourier(actor);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) fail("Joylashuv noto'g'ri.");
  courier.lat = lat;
  courier.lng = lng;
  courier.locationAt = Date.now();
  courier.updatedAt = courier.locationAt;
  await repo().writeUser(courier);
  await announceNearby(courier);
  return courierBoard(actor, awake);
}

export async function setCourierShift(actor: Actor, on: boolean): Promise<Account> {
  const courier = await requireCourier(actor);
  if (on) {
    if (!docsApproved(courier)) fail("Avval hujjatlar tasdiqlansin.");
    courier.shiftOn = true;
    if (courier.shiftStartedAt == null) courier.shiftStartedAt = Date.now();
  } else {
    const busy = (await repo().listOrders()).some(
      (order) => order.courierId === courier.id && (order.status === "accepted" || order.status === "picked_up"),
    );
    if (busy) fail("Avval joriy buyurtmani yakunlang.");
    courier.shiftOn = false;
  }
  courier.updatedAt = Date.now();
  await repo().writeUser(courier);
  if (on) await announceNearby(courier);
  return toAccount(courier);
}

export async function submitDoc(actor: Actor, kind: CourierDocKind, uri: string): Promise<Account> {
  const courier = await requireCourier(actor);
  const next = uri.trim();
  if (!next) fail("Hujjat rasmini yuklang.");
  if (kind === "license") {
    courier.licenseUri = next;
    courier.licenseStatus = "pending";
    courier.licenseNote = null;
  } else if (kind === "vehicle") {
    courier.vehicleDocUri = next;
    courier.vehicleStatus = "pending";
    courier.vehicleNote = null;
  } else if (kind === "passport") {
    courier.passportUri = next;
    courier.passportStatus = "pending";
    courier.passportNote = null;
  } else {
    fail("Hujjat turi noto'g'ri.");
  }
  courier.updatedAt = Date.now();
  await repo().writeUser(courier);
  return toAccount(courier);
}

function requireAdmin(actor: Actor) {
  if (!actor.isAdmin) fail("Bu amal faqat administrator uchun.");
}

export async function creditAsAdmin(actor: Actor, courierId: string, amount: number): Promise<Account> {
  requireAdmin(actor);
  const next = Math.round(amount);
  if (!Number.isFinite(next) || next <= 0) fail("Summa noto'g'ri.");
  const store = repo();
  const courier = await store.readUser(courierId);
  if (!courier || courier.role !== "courier") fail("Kuryer topilmadi.");
  const now = Date.now();
  courier.balance += next;
  courier.updatedAt = now;
  courier.ledger.unshift({
    id: newId("l"),
    userId: courier.id,
    kind: "topup",
    amount: next,
    label: "Administrator kiritdi",
    jobId: null,
    at: now,
    balance: courier.balance,
  });
  await store.writeUser(courier);
  return toAccount(courier);
}

export async function reviewDoc(
  actor: Actor,
  courierId: string,
  kind: CourierDocKind,
  ok: boolean,
  note?: string | null,
): Promise<Account> {
  requireAdmin(actor);
  const courier = await repo().readUser(courierId);
  if (!courier || courier.role !== "courier") fail("Kuryer topilmadi.");
  if (docStatus(courier, kind) !== "pending" || !docUri(courier, kind)) {
    fail("Tasdiqlash uchun avval hujjat yuklangan bo'lishi kerak.");
  }
  const status: DocStatus = ok ? "approved" : "rejected";
  const why = ok ? null : (note ?? "").trim() || "Hujjat rad etildi.";
  if (kind === "license") {
    courier.licenseStatus = status;
    courier.licenseNote = why;
  } else if (kind === "vehicle") {
    courier.vehicleStatus = status;
    courier.vehicleNote = why;
  } else if (kind === "passport") {
    courier.passportStatus = status;
    courier.passportNote = why;
  } else {
    fail("Hujjat turi noto'g'ri.");
  }
  courier.updatedAt = Date.now();
  await repo().writeUser(courier);
  return toAccount(courier);
}

export async function kassaOf(actor: Actor): Promise<CourierKassa> {
  const courier = await requireCourier(actor);
  const entries = courier.ledger;
  const sum = (kind: LedgerEntry["kind"]) =>
    entries.filter((entry) => entry.kind === kind).reduce((total, entry) => total + Math.abs(entry.amount), 0);
  return {
    balance: courier.balance,
    cashedTotal: sum("cashout"),
    commissionTotal: sum("commission"),
    penaltyTotal: sum("penalty"),
    topupTotal: sum("topup"),
    cashoutAllowed: false,
    cashoutReason: "Chiqarish hali ulanmagan.",
    entries,
  };
}

export async function adminBoard(actor: Actor): Promise<AdminBoard> {
  requireAdmin(actor);
  const store = repo();
  const users = await store.listUsers();
  const orders = await store.listOrders();
  const people = users.map((user) => ({
    id: user.id,
    role: user.role,
    name: user.name,
    phone: user.phone,
    balance: user.role === "courier" ? user.balance : null,
    online: user.role === "courier" && user.shiftOn,
    lat: user.lat,
    lng: user.lng,
    vehicle: user.vehicle,
    shiftOn: user.shiftOn,
    docsReady: user.role === "courier" && docsApproved(user),
    docsPending: user.role === "courier" ? docsOf(user)?.pending ?? 0 : 0,
    docsRejected: user.role === "courier" ? docsOf(user)?.rejected ?? 0 : 0,
  }));
  const jobs = orders.map((order) => ({
    id: order.id,
    kind: "order" as const,
    item: order.item,
    status: order.status,
    pickup: order.pickup,
    dropoff: order.dropoff,
    place: order.dropoff,
    who: users.find((user) => user.id === order.senderId)?.name ?? "Buyurtmachi",
    fee: order.deliveryFee,
    distanceKm: null,
    pickupLat: order.pickupLat,
    pickupLng: order.pickupLng,
    dropoffLat: order.dropoffLat,
    dropoffLng: order.dropoffLng,
    pingCourierName: null,
    commissionCharged: order.commissionCharged,
    hasPickupPhoto: false,
    hasDropoffPhoto: false,
    hasSignature: false,
    senderRating: null,
    courierRating: null,
    vehicle: order.vehicle,
    waitFee: 0,
    cancelFee: 0,
    releasePenalty: 0,
    arrived: order.arrivedAt != null,
    readyAt: order.readyAt,
  }));
  return {
    platformRevenue: orders.filter((order) => order.commissionCharged).reduce((sum, order) => sum + order.commission, 0),
    adRevenue: 0,
    turnover: orders.reduce((sum, order) => sum + order.deliveryFee, 0),
    delivered: orders.filter((order) => order.status === "delivered").length,
    active: orders.filter((order) => order.status === "posted" || order.status === "accepted" || order.status === "picked_up").length,
    senders: users.filter((user) => user.role === "sender").length,
    couriers: users.filter((user) => user.role === "courier").length,
    jobs,
    people,
    pins: [],
    ads: [],
    cashoutTotal: 0,
    payouts: [],
    reviews: docReviews(users),
    sms: [],
    pushes: [],
    subs: listSubPayments("pending"),
  };
}

setAccountNotify((userId, title, body) => {
  void notifyAccount(userId, title, body);
});

