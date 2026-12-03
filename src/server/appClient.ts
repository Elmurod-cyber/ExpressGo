export const APP_CLIENTS = ["expressgo_client", "expressgo_driver", "probazar"] as const;

export type AppClient = (typeof APP_CLIENTS)[number];

export type CanonicalRole = "sender" | "courier" | "artisan" | "retailer" | "wholesaler" | "staff";

const ALIASES: Record<string, CanonicalRole> = {
  sender: "sender",
  client: "sender",
  courier: "courier",
  driver: "courier",
  artisan: "artisan",
  retailer: "retailer",
  shopkeeper: "retailer",
  wholesaler: "wholesaler",
  staff: "staff",
};

export function readAppClient(header: string | string[] | undefined): AppClient | null {
  const raw = (Array.isArray(header) ? header[0] : header)?.trim().toLowerCase() ?? "";
  return (APP_CLIENTS as readonly string[]).includes(raw) ? (raw as AppClient) : null;
}

export function canonicalRole(role: string | undefined): CanonicalRole | null {
  if (!role) return null;
  return ALIASES[role.trim().toLowerCase()] ?? null;
}

export function appAllowsRole(app: AppClient, role: string | undefined): boolean {
  const next = canonicalRole(role);
  if (!next) return false;
  if (app === "expressgo_client") return next === "sender" || next === "artisan";
  if (app === "expressgo_driver") return next === "courier";
  return next === "retailer" || next === "wholesaler" || next === "staff";
}

/** Express Go bazasi faqat sender va courier saqlaydi. artisan OTP shu mijoz roli bilan ketadi. */
export function deliveryRole(app: AppClient, requested?: string): "sender" | "courier" | null {
  if (!appAllowsRole(app, requested ?? (app === "expressgo_driver" ? "courier" : "sender"))) return null;
  return app === "expressgo_driver" ? "courier" : "sender";
}
