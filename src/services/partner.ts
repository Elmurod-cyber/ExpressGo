export type PartnerRole = "driver" | "courier" | "master";

export type PartnerProfile = {
  phone: string;
  name: string;
  roles: PartnerRole[];
  active: PartnerRole;
  driverId: string | null;
  cardId: string | null;
  gallery: string[];
  trade: string;
  about: string;
  avatar: string | null;
  views: number;
  calls: number;
  courierProof?: string;
};

const ROLES: PartnerRole[] = ["driver", "courier", "master"];

export function isPartnerRole(value: unknown): value is PartnerRole {
  return value === "driver" || value === "courier" || value === "master";
}

export function parsePartner(value: unknown): PartnerProfile | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<PartnerProfile>;
  const phone = typeof row.phone === "string" ? row.phone : "";
  if (phone.replace(/\D/g, "").length < 9) return null;
  const roles = Array.isArray(row.roles) ? row.roles.filter(isPartnerRole) : [];
  const active = isPartnerRole(row.active) ? row.active : roles[0];
  if (!active) return null;
  if (!roles.includes(active)) roles.unshift(active);
  const gallery = Array.isArray(row.gallery) ? row.gallery.filter((item): item is string => typeof item === "string").slice(0, 8) : [];
  return {
    phone,
    name: typeof row.name === "string" ? row.name : "",
    roles,
    active,
    driverId: typeof row.driverId === "string" ? row.driverId : null,
    cardId: typeof row.cardId === "string" ? row.cardId : null,
    gallery,
    trade: typeof row.trade === "string" ? row.trade : "",
    about: typeof row.about === "string" ? row.about : "",
    avatar: typeof row.avatar === "string" ? row.avatar : null,
    views: typeof row.views === "number" && row.views >= 0 ? Math.round(row.views) : 0,
    calls: typeof row.calls === "number" && row.calls >= 0 ? Math.round(row.calls) : 0,
    courierProof: typeof row.courierProof === "string" && row.courierProof.length >= 32 ? row.courierProof : undefined,
  };
}

export function withRole(profile: PartnerProfile, role: PartnerRole, patch: Partial<PartnerProfile> = {}): PartnerProfile {
  const roles = profile.roles.includes(role) ? profile.roles : [...profile.roles, role];
  return { ...profile, ...patch, roles, active: role };
}
