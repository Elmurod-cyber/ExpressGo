import type { ImageSourcePropType } from "react-native";
import type { MarketCategoryId, MarketConfig, MarketUnit } from "../types";

export type MarketCategory = {
  id: MarketCategoryId;
  nameKey: string;
  comingSoon?: boolean;
};

export type MarketProduct = {
  id: string;
  nameKey: string;
  categoryId: MarketCategoryId;
  unit: MarketUnit;
  price: number;
  image: ImageSourcePropType;
  available: boolean;
  search: string[];
};

/** Vaqtinchalik sozlama. Keyin admin panel / backenddan keladi. */
export const MARKET_CONFIG: MarketConfig = {
  freeDeliveryMin: 100_000,
  deliveryFee: 10_000,
  slots: ["09:00-12:00", "12:00-15:00", "15:00-18:00", "18:00-21:00"],
};

export const MARKET_CATEGORIES: MarketCategory[] = [
  { id: "roots", nameKey: "market.cat_roots" },
  { id: "veg", nameKey: "market.cat_veg" },
  { id: "other", nameKey: "market.cat_other", comingSoon: true },
];

export const MARKET_PRODUCTS: MarketProduct[] = [
  {
    id: "potato",
    nameKey: "market.p.potato",
    categoryId: "roots",
    unit: "kg",
    price: 6500,
    image: require("../../assets/market/potato.jpg"),
    available: true,
    search: ["kartoshka", "картошка", "potato"],
  },
  {
    id: "potato_large",
    nameKey: "market.p.potato_large",
    categoryId: "roots",
    unit: "kg",
    price: 7000,
    image: require("../../assets/market/potato_qizilkoz.jpg"),
    available: true,
    search: ["kartoshka", "картошка", "potato", "qizilkoz", "qizilko'z", "кизилкуз"],
  },
  {
    id: "onion",
    nameKey: "market.p.onion",
    categoryId: "roots",
    unit: "kg",
    price: 4000,
    image: require("../../assets/market/onion.jpg"),
    available: true,
    search: ["piyoz", "лук", "onion"],
  },
  {
    id: "carrot",
    nameKey: "market.p.carrot",
    categoryId: "roots",
    unit: "kg",
    price: 5000,
    image: require("../../assets/market/carrot.jpg"),
    available: true,
    search: ["sabzi", "морковь", "carrot", "qizil", "красн"],
  },
  {
    id: "carrot_yellow",
    nameKey: "market.p.carrot_yellow",
    categoryId: "roots",
    unit: "kg",
    price: 5000,
    image: require("../../assets/market/carrot_yellow.jpg"),
    available: true,
    search: ["sabzi", "морковь", "carrot", "sariq", "жёлт", "желт"],
  },
  {
    id: "garlic",
    nameKey: "market.p.garlic",
    categoryId: "roots",
    unit: "kg",
    price: 28000,
    image: require("../../assets/market/garlic.jpg"),
    available: true,
    search: ["sarimsoq", "чеснок", "garlic"],
  },
  {
    id: "turnip",
    nameKey: "market.p.turnip",
    categoryId: "roots",
    unit: "kg",
    price: 4000,
    image: require("../../assets/market/turnip.jpg"),
    available: true,
    search: ["turup", "turp", "редька", "репа", "turnip"],
  },
  {
    id: "beet",
    nameKey: "market.p.beet",
    categoryId: "roots",
    unit: "kg",
    price: 5000,
    image: require("../../assets/market/beet.jpg"),
    available: true,
    search: ["lavlagi", "свекла", "свёкла", "beet"],
  },
  {
    id: "cabbage",
    nameKey: "market.p.cabbage",
    categoryId: "veg",
    unit: "piece",
    price: 8000,
    image: require("../../assets/market/cabbage.jpg"),
    available: true,
    search: ["karam", "капуста", "cabbage"],
  },
  {
    id: "tomato",
    nameKey: "market.p.tomato",
    categoryId: "veg",
    unit: "kg",
    price: 12000,
    image: require("../../assets/market/tomato.jpg"),
    available: true,
    search: ["pomidor", "помидор", "tomato"],
  },
  {
    id: "cucumber",
    nameKey: "market.p.cucumber",
    categoryId: "veg",
    unit: "kg",
    price: 10000,
    image: require("../../assets/market/cucumber.jpg"),
    available: true,
    search: ["bodring", "огурец", "cucumber"],
  },
];
