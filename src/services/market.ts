import AsyncStorage from "@react-native-async-storage/async-storage";
import { MARKET_CATEGORIES, MARKET_CONFIG, MARKET_PRODUCTS, type MarketCategory, type MarketProduct } from "../data/marketCatalog";
import type { MarketConfig, MarketLine, MarketOrder } from "../types";
import { canCancelMarketOrder, quoteMarket, type MarketCart } from "./marketQuote";

export { canCancelMarketOrder, canMoveMarketStatus, cartCount, MARKET_STATUS_FLOW, quoteMarket, slotStillOpen } from "./marketQuote";
export type { MarketCart, MarketQuote } from "./marketQuote";

const CART_KEY = "expressgo.client.v1.market-cart";
const ORDERS_KEY = "expressgo.client.v1.market-orders";

export type MarketCatalog = {
  products: MarketProduct[];
  categories: MarketCategory[];
  config: MarketConfig;
};

/** Keyin GET /market/catalog ga almashtiriladi. */
export async function loadMarketCatalog(): Promise<MarketCatalog> {
  return {
    products: MARKET_PRODUCTS,
    categories: MARKET_CATEGORIES,
    config: MARKET_CONFIG,
  };
}

export async function readMarketCart(): Promise<MarketCart> {
  try {
    const raw = await AsyncStorage.getItem(CART_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as MarketCart;
    if (!parsed || typeof parsed !== "object") return {};
    const next: MarketCart = {};
    for (const [id, qty] of Object.entries(parsed)) {
      if (typeof qty === "number" && qty > 0) next[id] = qty;
    }
    return next;
  } catch {
    return {};
  }
}

export async function saveMarketCart(items: MarketCart): Promise<void> {
  await AsyncStorage.setItem(CART_KEY, JSON.stringify(items));
}

async function readAllOrders(): Promise<MarketOrder[]> {
  try {
    const raw = await AsyncStorage.getItem(ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MarketOrder[];
    return Array.isArray(parsed) ? parsed.filter((row) => row && row.id && row.userId) : [];
  } catch {
    return [];
  }
}

async function writeAllOrders(rows: MarketOrder[]): Promise<void> {
  await AsyncStorage.setItem(ORDERS_KEY, JSON.stringify(rows));
}

export async function listMarketOrders(userId: string): Promise<MarketOrder[]> {
  const all = await readAllOrders();
  return all.filter((row) => row.userId === userId).sort((a, b) => b.at - a.at);
}

export type PlaceMarketOrderInput = {
  userId: string;
  address: string;
  phone: string;
  note: string;
  slot: string;
  items: MarketCart;
};

/** Keyin POST /market/orders ga almashtiriladi. To'lov olinmaydi. */
export async function placeMarketOrder(input: PlaceMarketOrderInput): Promise<MarketOrder> {
  const catalog = await loadMarketCatalog();
  const lines: MarketLine[] = [];
  for (const product of catalog.products) {
    const qty = input.items[product.id] ?? 0;
    if (qty <= 0) continue;
    if (!product.available) throw new Error("Mahsulot mavjud emas.");
    lines.push({
      productId: product.id,
      name: product.nameKey,
      unit: product.unit,
      qty,
      unitPrice: product.price,
      lineTotal: qty * product.price,
    });
  }
  if (lines.length === 0) throw new Error("Savat bo'sh.");
  const address = input.address.trim();
  if (address.length < 2) throw new Error("Yetkazish manzilini yozing.");
  const phone = input.phone.replace(/\D/g, "");
  if (phone.length < 12) throw new Error("Telefon raqamini to'liq yozing.");
  if (!input.slot) throw new Error("Yetkazib berish vaqtini tanlang.");
  const quote = quoteMarket(input.items, catalog.products, catalog.config);
  const order: MarketOrder = {
    id: `m${Date.now()}`,
    userId: input.userId,
    status: "new",
    address,
    phone: input.phone.trim(),
    note: input.note.trim(),
    slot: input.slot,
    lines,
    goodsTotal: quote.goodsTotal,
    deliveryFee: quote.deliveryFee,
    total: quote.total,
    at: Date.now(),
  };
  const all = await readAllOrders();
  await writeAllOrders([order, ...all]);
  await saveMarketCart({});
  return order;
}

export async function cancelMarketOrder(userId: string, id: string): Promise<MarketOrder> {
  const all = await readAllOrders();
  const index = all.findIndex((row) => row.id === id && row.userId === userId);
  if (index < 0) throw new Error("Buyurtma topilmadi.");
  const current = all[index];
  if (!canCancelMarketOrder(current.status)) throw new Error("Bu holatda bekor qilib bo'lmaydi.");
  const next: MarketOrder = { ...current, status: "cancelled", closedAt: Date.now() };
  all[index] = next;
  await writeAllOrders(all);
  return next;
}
