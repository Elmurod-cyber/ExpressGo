export type SubscriptionTone = "active" | "expiring" | "expired" | "pending";

const EXPIRING_DAYS = 3;
const DAY_MS = 86_400_000;

export type PassSnapshot = {
  active: boolean;
  until: number | null;
  price: number;
  days: number;
  payPending?: boolean;
  payRequestId?: string | null;
  payCard?: string;
  payPhone?: string;
};

export type SubscriptionSnapshot = {
  tone: SubscriptionTone;
  remaining: number;
  progress: number;
  price: number;
  until: number | null;
  confirmed: boolean;
};

/** Qolgan kun faqat server faol deb tasdiqlagan va muddati o'tmagan obunada chiqadi. */
export function subscriptionView(pass: PassSnapshot | null, now: number, pending = false): SubscriptionSnapshot {
  const price = pass && pass.price > 0 ? pass.price : 0;
  const total = pass && pass.days > 0 ? pass.days : 0;
  const until = pass?.until ?? null;
  const confirmed = Boolean(pass?.active && until != null && until > now);
  const remaining = confirmed && until != null ? Math.max(1, Math.ceil((until - now) / DAY_MS)) : 0;
  if (!confirmed && pending) {
    return { tone: "pending", remaining: 0, progress: 0, price, until, confirmed: false };
  }
  if (!confirmed) {
    return { tone: "expired", remaining: 0, progress: 0, price, until, confirmed: false };
  }
  const progress = total > 0 ? Math.min(1, remaining / total) : 1;
  return {
    tone: remaining <= EXPIRING_DAYS ? "expiring" : "active",
    remaining,
    progress,
    price,
    until,
    confirmed: true,
  };
}

export function formatDay(ms: number): string {
  const date = new Date(ms);
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}.${month}.${date.getFullYear()}`;
}
