import type { Account, CourierDocs } from "../types";

export const DEMO_TOKEN = "demo-local";

const approved: CourierDocs = {
  passport: "demo",
  license: "demo",
  vehicle: "demo",
  needed: [],
  readyCount: 3,
  needCount: 3,
  ready: true,
  pending: 0,
  rejected: 0,
  missing: null,
  status: { passport: "approved", license: "approved", vehicle: "approved" },
  notes: { passport: null, license: null, vehicle: null },
};

export function isDemoToken(token: string | null | undefined): boolean {
  return token === DEMO_TOKEN;
}

export function demoCourierAccount(name: string, phone: string): Account {
  return {
    id: "demo-courier",
    role: "courier",
    name: name.trim() || "Kuryer",
    phone,
    balance: 45_000,
    saved: { home: null, shop: null },
    vehicle: "moto",
    shiftOn: false,
    shiftStartedAt: null,
    docs: approved,
    isAdmin: false,
    avatar: null,
  };
}
