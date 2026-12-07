import { CARE_OFFERS } from "../data/careOffers";
import { FOOD_PLACES } from "../data/foodPlaces";
import { MARKET_PRODUCTS } from "../data/marketCatalog";
import { tIn, type Locale } from "../i18n";
import type { BuilderCard, LiveJob, TripCard } from "../types";
import { addressScore, latinKey } from "./uzbekAddress";

export type HomeSearchGo = "food" | "barber" | "builder" | "trips" | "jobs" | "place" | "care" | "job" | "trip" | "market" | "market-item";

export type HomeSearchHit = {
  id: string;
  title: string;
  hint: string;
  go: HomeSearchGo;
  ref?: string;
  focus?: string;
};

type Row = HomeSearchHit & { fields: string[] };

function rank(query: string, fields: string[]): number {
  const key = latinKey(query);
  if (key.length < 2) return 0;
  let best = 0;
  for (const field of fields) {
    const score = addressScore(key, latinKey(field));
    if (score > best) best = score;
  }
  return best;
}

export function homeSuggestions(input: {
  query: string;
  locale: Locale;
  label: (key: string) => string;
  jobs: LiveJob[];
  trips: TripCard[];
  builders: BuilderCard[];
}): HomeSearchHit[] {
  const { query, locale, label, jobs, trips, builders } = input;
  if (latinKey(query).length < 2) return [];
  const both = (key: string) => [tIn("uz", key), tIn("ru", key)];
  const rows: Row[] = [
    {
      id: "sec-food",
      title: label("home.food"),
      hint: label("home.hit_section"),
      go: "food",
      fields: [...both("home.food"), "taom", "fastfud", "fastfood", "oshxona", "restoran", "еда", "фастфуд"],
    },
    {
      id: "sec-barber",
      title: label("city.tile_barber"),
      hint: label("home.hit_section"),
      go: "barber",
      fields: [...both("city.tile_barber"), "xizmat", "xizmatlar", "klinika", "uzi", "услуги", "клиника"],
    },
    {
      id: "sec-builder",
      title: label("city.tile_builder"),
      hint: label("home.hit_section"),
      go: "builder",
      fields: [...both("city.tile_builder"), "quruvchi", "santexnik", "usta", "строитель", "сантехник"],
    },
    {
      id: "sec-trips",
      title: label("city.tile_trip"),
      hint: label("home.hit_section"),
      go: "trips",
      fields: [...both("city.tile_trip"), "shaharlararo", "yolovchi", "taksi", "mashina", "межгород", "такси"],
    },
    {
      id: "sec-jobs",
      title: label("city.tile_delivery"),
      hint: label("home.hit_section"),
      go: "jobs",
      fields: [...both("city.tile_delivery"), "yetkazish", "kuryer", "dostavka", "доставка", "курьер"],
    },
    {
      id: "sec-market",
      title: label("city.tile_market"),
      hint: label("home.hit_section"),
      go: "market",
      fields: [...both("city.tile_market"), ...both("home.market_d"), "bozorlik", "bozor", "sabzavot", "овощи", "базар"],
    },
  ];
  for (const place of FOOD_PLACES) {
    rows.push({
      id: `place-${place.id}`,
      title: place.name,
      hint: label("home.hit_place"),
      go: "place",
      ref: place.id,
      fields: [place.name, place.address],
    });
    for (const dish of place.dishes) {
      rows.push({
        id: `dish-${place.id}-${dish.id}`,
        title: label(dish.nameKey),
        hint: place.name,
        go: "place",
        ref: place.id,
        focus: dish.id,
        fields: [...both(dish.nameKey), place.name],
      });
    }
  }
  for (const product of MARKET_PRODUCTS) {
    rows.push({
      id: `market-${product.id}`,
      title: label(product.nameKey),
      hint: label("home.hit_market"),
      go: "market-item",
      ref: product.id,
      fields: [...both(product.nameKey), ...product.search, label("city.tile_market")],
    });
  }
  for (const offer of CARE_OFFERS) {
    rows.push({
      id: `care-${offer.id}`,
      title: offer.name[locale === "ru" ? "ru" : "uz"],
      hint: label("home.hit_care"),
      go: "care",
      ref: offer.id,
      fields: [offer.name.uz, offer.name.ru, offer.line.uz, offer.line.ru],
    });
  }
  for (const job of jobs) {
    rows.push({
      id: `job-${job.id}`,
      title: `${job.pickup} → ${job.dropoff}`,
      hint: label("home.hit_job"),
      go: "job",
      ref: job.id,
      fields: [job.pickup, job.dropoff, job.item],
    });
  }
  for (const trip of trips) {
    rows.push({
      id: `trip-${trip.id}`,
      title: `${trip.from} → ${trip.to}`,
      hint: label("home.hit_trip"),
      go: "trip",
      ref: trip.id,
      fields: [trip.from, trip.to, trip.vehicle ?? "", trip.whenLabel],
    });
  }
  for (const builder of builders) {
    const tradeKey = builder.trade ? `build.t.${builder.trade}` : "";
    const trade = tradeKey ? both(tradeKey).filter((item) => item !== tradeKey) : [];
    rows.push({
      id: `builder-${builder.id}`,
      title: builder.name || trade[0] || builder.trade,
      hint: label("home.hit_builder"),
      go: "builder",
      fields: [builder.name, builder.text, builder.region, builder.area, builder.trade, ...trade],
    });
  }
  return rows
    .map((row) => ({ row, score: rank(query, row.fields) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.row.title.localeCompare(b.row.title))
    .slice(0, 6)
    .map(({ row }) => ({ id: row.id, title: row.title, hint: row.hint, go: row.go, ref: row.ref, focus: row.focus }));
}

export function matchesSearch(query: string, text: string): boolean {
  const key = latinKey(query);
  if (key.length < 2) return true;
  return latinKey(text).includes(key);
}
