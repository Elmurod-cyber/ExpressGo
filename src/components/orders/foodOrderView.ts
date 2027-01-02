import { FOOD_PLACES } from "../../data/foodPlaces";
import { t, tIn } from "../../i18n";
import type { FoodCartSnap } from "../../services/foodProfile";
import { tashkentDayStart } from "../../services/tashkentDay";
import { foldSearch } from "../../services/uzbekAddress";
import type { FoodTicket, FoodTicketStatus } from "../../types";

const FOOD_DONE = new Set<FoodTicketStatus>(["rejected", "sent", "cancelled"]);

export function isPickupOrder(ticket: FoodTicket): boolean {
  if (ticket.orderType === "pickup") return true;
  if (ticket.orderType === "delivery") return false;
  return ticket.handoff === "pickup";
}

export function foodInHistory(ticket: FoodTicket, now = Date.now()): boolean {
  const finished = ticket.status === "ready" || FOOD_DONE.has(ticket.status);
  if (!finished) return false;
  const stamp = ticket.status === "ready" ? ticket.at : (ticket.closedAt ?? ticket.at);
  return stamp < tashkentDayStart(now);
}

export function foodOrderCode(id: string): string {
  const digits = id.replace(/\D/g, "");
  if (digits) return `EG-${digits.padStart(4, "0")}`;
  const tail = id.replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase();
  return tail ? `EG-${tail}` : "EG-0000";
}

export function foodOrderWhen(at: number, withDate = false): string {
  const local = new Date(at + 5 * 60 * 60 * 1000);
  const hh = String(local.getUTCHours()).padStart(2, "0");
  const mm = String(local.getUTCMinutes()).padStart(2, "0");
  if (!withDate) return `${hh}:${mm}`;
  const day = String(local.getUTCDate()).padStart(2, "0");
  const month = String(local.getUTCMonth() + 1).padStart(2, "0");
  return `${day}.${month} ${hh}:${mm}`;
}

export function foodBadgeKey(ticket: FoodTicket): string {
  if (ticket.status === "new") return "food.badge_new";
  if (ticket.status === "sent") return "food.badge_on_way";
  return `food.status_${ticket.status}`;
}

export type OrderStepKey = "accepted" | "preparing" | "ready" | "picked" | "on_way" | "delivered";

export function foodOrderSteps(ticket: FoodTicket): { key: OrderStepKey; labelKey: string }[] {
  if (isPickupOrder(ticket)) {
    return [
      { key: "accepted", labelKey: "food.step_accepted" },
      { key: "preparing", labelKey: "food.step_preparing" },
      { key: "ready", labelKey: "food.step_ready" },
      { key: "picked", labelKey: "food.step_picked" },
    ];
  }
  return [
    { key: "accepted", labelKey: "food.step_accepted" },
    { key: "preparing", labelKey: "food.step_preparing" },
    { key: "on_way", labelKey: "food.step_on_way" },
    { key: "delivered", labelKey: "food.step_delivered" },
  ];
}

export function foodStepIndex(ticket: FoodTicket, history = false): { index: number; failed: boolean } {
  if (ticket.status === "cancelled" || ticket.status === "rejected") return { index: -1, failed: true };
  const pickup = isPickupOrder(ticket);
  if (ticket.status === "new" || ticket.status === "accepted") return { index: 0, failed: false };
  if (ticket.status === "preparing") return { index: 1, failed: false };
  if (pickup) {
    if (ticket.status === "ready") return { index: history ? 3 : 2, failed: false };
    return { index: 2, failed: false };
  }
  if (ticket.status === "ready") return { index: 1, failed: false };
  if (ticket.status === "sent") return { index: history ? 3 : 2, failed: false };
  return { index: 0, failed: false };
}

export function foodCancelReason(ticket: FoodTicket): string | null {
  if (ticket.status !== "cancelled" && ticket.status !== "rejected") return null;
  const raw = ticket.cancellationReason?.trim();
  if (raw === "customer") return t("food.cancel_reason_customer");
  if (raw === "kitchen") return t("food.cancel_reason_kitchen");
  if (raw) return raw;
  if (ticket.status === "rejected") return t("food.cancel_reason_kitchen");
  return t("food.cancel_reason_unknown");
}

export function cartFromFoodTicket(ticket: FoodTicket): FoodCartSnap {
  const place = FOOD_PLACES.find((item) => item.id === ticket.placeId);
  if (!place) return { restaurantId: ticket.placeId, items: {} };
  const items: Record<string, number> = {};
  for (const line of ticket.lines) {
    const folded = foldSearch(line.name);
    const dish = place.dishes.find((item) => {
      const uz = foldSearch(tIn("uz", item.nameKey));
      const ru = foldSearch(tIn("ru", item.nameKey));
      return folded.length > 0 && (folded === uz || folded === ru || folded === foldSearch(item.id));
    });
    if (!dish) continue;
    items[dish.id] = (items[dish.id] ?? 0) + line.qty;
  }
  return { restaurantId: place.id, items };
}
