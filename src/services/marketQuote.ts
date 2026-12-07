import type { MarketConfig, MarketOrderStatus } from "../types";

export type MarketPriced = { id: string; price: number };
export type MarketCart = Record<string, number>;

export type MarketQuote = {
  goodsTotal: number;
  deliveryFee: number;
  total: number;
  free: boolean;
  remaining: number;
};

export function quoteMarket(items: MarketCart, products: MarketPriced[], config: MarketConfig): MarketQuote {
  const goodsTotal = products.reduce((sum, product) => sum + (items[product.id] ?? 0) * product.price, 0);
  const free = goodsTotal >= config.freeDeliveryMin;
  const deliveryFee = goodsTotal === 0 || free ? 0 : config.deliveryFee;
  return {
    goodsTotal,
    deliveryFee,
    total: goodsTotal + deliveryFee,
    free,
    remaining: Math.max(0, config.freeDeliveryMin - goodsTotal),
  };
}

export function cartCount(items: MarketCart): number {
  return Object.values(items).reduce((sum, qty) => sum + qty, 0);
}

export const MARKET_STATUS_FLOW: Record<MarketOrderStatus, MarketOrderStatus[]> = {
  new: ["confirmed", "cancelled", "unavailable"],
  confirmed: ["collecting", "cancelled", "unavailable"],
  collecting: ["preparing", "cancelled", "unavailable"],
  preparing: ["with_courier", "cancelled", "unavailable"],
  with_courier: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
  unavailable: [],
};

export function canMoveMarketStatus(from: MarketOrderStatus, to: MarketOrderStatus): boolean {
  return MARKET_STATUS_FLOW[from].includes(to);
}

export function canCancelMarketOrder(status: MarketOrderStatus): boolean {
  return canMoveMarketStatus(status, "cancelled");
}

export function slotStillOpen(slot: string, now = Date.now()): boolean {
  const end = slot.split("-")[1];
  if (!end) return true;
  const [hour, minute] = end.split(":").map(Number);
  if (!Number.isFinite(hour)) return true;
  const tashkent = new Date(now + 5 * 60 * 60 * 1000);
  const nowMin = tashkent.getUTCHours() * 60 + tashkent.getUTCMinutes();
  return nowMin < hour * 60 + (minute || 0);
}
