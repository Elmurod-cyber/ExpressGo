import assert from "node:assert/strict";
import test from "node:test";
import { canCancelMarketOrder, canMoveMarketStatus, cartCount, quoteMarket } from "./marketQuote";
import type { MarketConfig } from "../types";

const config: MarketConfig = {
  freeDeliveryMin: 100_000,
  deliveryFee: 10_000,
  slots: ["09:00-12:00"],
};

const products = [
  { id: "potato", price: 5000 },
  { id: "tomato", price: 12000 },
];

test("savat summasi va bepul yetkazish chegarasi", () => {
  assert.equal(cartCount({ potato: 2, tomato: 1 }), 3);
  const low = quoteMarket({ potato: 2 }, products, config);
  assert.equal(low.goodsTotal, 10_000);
  assert.equal(low.deliveryFee, 10_000);
  assert.equal(low.total, 20_000);
  assert.equal(low.free, false);
  const high = quoteMarket({ potato: 18, tomato: 1 }, products, config);
  assert.equal(high.goodsTotal, 102_000);
  assert.equal(high.deliveryFee, 0);
  assert.equal(high.free, true);
  assert.equal(quoteMarket({}, products, config).deliveryFee, 0);
});

test("buyurtma holatlari oqimi", () => {
  assert.equal(canMoveMarketStatus("new", "confirmed"), true);
  assert.equal(canMoveMarketStatus("new", "delivered"), false);
  assert.equal(canCancelMarketOrder("new"), true);
  assert.equal(canCancelMarketOrder("with_courier"), true);
  assert.equal(canCancelMarketOrder("delivered"), false);
});
