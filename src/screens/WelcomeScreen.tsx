import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useDebounced } from "../hooks/useDebounced";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { Screen } from "../components/Screen";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { useNight } from "../services/theme";
import { BrandSheet } from "../components/BrandSheet";
import { BrandWord } from "../components/BrandMark";
import { ScreenEnter } from "../components/ScreenEnter";
import { statusLabel } from "../components/orderStatus";
import { useSession, useT } from "../context/Session";
import { useArea } from "../context/Area";
import { matchesArea } from "../server/places";
import { api } from "../services/api";
import { homeSuggestions, matchesSearch, type HomeSearchHit } from "../services/homeSearch";
import { formatMoney } from "../services/money";
import { VEHICLE_LABEL } from "../server/rules";
import type { BuilderCard, LiveJob, TripCard } from "../types";
import { RegisterScreen } from "./RegisterScreen";
import { SenderApp } from "./SenderHomeScreen";
import { IntercityScreen, TripEntry } from "./IntercityScreen";
import { FoodOrders, FoodScreen } from "../components/FoodBoard";
import { cartFromFoodTicket } from "../components/orders/foodOrderView";
import { saveFoodCartSnap } from "../services/foodProfile";
import { BuildScreen } from "./BuildScreen";
import { CareScreen } from "./CareScreen";
import { MarketScreen } from "./MarketScreen";
import { DeliveryEntry } from "./DeliveryEntry";
import { CityTabBar, type CityBarTab, type CityTab } from "../components/CityTabBar";
import { useInbox } from "../hooks/useInbox";
import { useActivePoll } from "../hooks/useActivePoll";
import { useHardwareBack } from "../hooks/useHardwareBack";
import type { SenderPage } from "../components/SenderTabBar";

type Gate = "sender" | "rider";
type Feed = "all" | "jobs" | "food" | "trips" | "barber" | "builder" | "market";

export function WelcomeScreen({ onCityTab, onProfile }: { onCityTab?: (tab: CityTab) => void; onProfile?: () => void }) {
  const t = useT();
  const night = useNight();
  const tiles = night ? homeArt : homeArtDay;
  const { account, locale } = useSession();
  const area = useArea();
  const [gate, setGate] = useState<Gate | null>(null);
  const [feed, setFeed] = useState<Feed>("all");
  const [jobs, setJobs] = useState<LiveJob[]>([]);
  const [trips, setTrips] = useState<TripCard[]>([]);
  const [builders, setBuilders] = useState<BuilderCard[]>([]);
  const [boardWidth, setBoardWidth] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [detail, setDetail] = useState<{ kind: "job" | "trip"; id: string } | null>(null);
  const [tripDoor, setTripDoor] = useState<"gate" | "list">("gate");
  const [senderFocus, setSenderFocus] = useState<SenderPage>("home");
  const [ordersHere, setOrdersHere] = useState(false);
  const [query, setQuery] = useState("");
  const [foodPlace, setFoodPlace] = useState<string | null>(null);
  const [foodDish, setFoodDish] = useState<string | null>(null);
  const [foodOpenCart, setFoodOpenCart] = useState(false);
  const [careOffer, setCareOffer] = useState<string | null>(null);
  const [marketProduct, setMarketProduct] = useState<string | null>(null);
  const { inbox } = useInbox(account?.id, true);

  const load = useCallback(async () => {
    try {
      const [nextJobs, nextTrips, nextBuilders] = await Promise.all([
        api.listLiveJobs(),
        api.listTrips({ mode: "route" }),
        api.listBuilders(),
      ]);
      setJobs(nextJobs);
      setTrips(nextTrips.slice(0, 20));
      setBuilders(nextBuilders.slice(0, 20));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBooting(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);
  useActivePoll(() => void load(), 18000, feed === "all" && gate === null);

  function pickFeed(next: Exclude<Feed, "all">) {
    setDetail(null);
    setFoodPlace(null);
    setFoodDish(null);
    setFoodOpenCart(false);
    setCareOffer(null);
    setMarketProduct(null);
    if (feed === next) {
      setFeed("all");
      return;
    }
    if (next === "trips") setTripDoor("gate");
    setFeed(next);
  }

  function openDetail(next: { kind: "job" | "trip"; id: string }) {
    setError(null);
    setDetail(next);
  }

  const localJobs = jobs.filter((job) => matchesArea(area.place, job.region, job.district));
  const localBuilders = builders.filter((builder) => matchesArea(area.place, builder.region, builder.area));
  const city = [
    ...localJobs.map((job) => ({ kind: "job" as const, at: job.at, job })),
    ...trips.map((trip) => ({ kind: "trip" as const, at: trip.at, trip })),
    ...localBuilders.map((builder) => ({ kind: "builder" as const, at: builder.at, builder })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 12);
  const needle = useDebounced(query.trim(), 160);
  const shown = needle
    ? city.filter((card) => {
        const text =
          card.kind === "job"
            ? `${card.job.pickup} ${card.job.dropoff} ${card.job.item}`
            : card.kind === "trip"
              ? `${card.trip.from} ${card.trip.to} ${card.trip.whenLabel} ${card.trip.vehicle ?? ""}`
              : `${card.builder.name} ${card.builder.text} ${card.builder.region} ${card.builder.area} ${tradeName(t, card.builder.trade)}`;
        return matchesSearch(needle, text);
      })
    : city;
  const suggestions = homeSuggestions({
    query: needle,
    locale,
    label: t,
    jobs: localJobs,
    trips,
    builders: localBuilders,
  });

  function openHit(hit: HomeSearchHit) {
    setQuery("");
    setDetail(null);
    setFoodPlace(null);
    setFoodDish(null);
    setFoodOpenCart(false);
    setCareOffer(null);
    setMarketProduct(null);
    if (hit.go === "job" && hit.ref) {
      openDetail({ kind: "job", id: hit.ref });
      return;
    }
    if (hit.go === "trip" && hit.ref) {
      openDetail({ kind: "trip", id: hit.ref });
      return;
    }
    if (hit.go === "place" && hit.ref) {
      setFoodPlace(hit.ref);
      setFoodDish(hit.focus ?? null);
      setFeed("food");
      return;
    }
    if (hit.go === "care" && hit.ref) {
      setCareOffer(hit.ref);
      setFeed("barber");
      return;
    }
    if (hit.go === "market" || hit.go === "market-item") {
      setMarketProduct(hit.go === "market-item" ? hit.ref ?? null : null);
      setFeed("market");
      return;
    }
    if (hit.go === "trips") setTripDoor("gate");
    if (hit.go === "food" || hit.go === "barber" || hit.go === "builder" || hit.go === "trips" || hit.go === "jobs") setFeed(hit.go);
  }
  const tile = boardWidth > 0 ? Math.floor((boardWidth - 16) / 3) : 0;
  const tileH = tile > 0 ? Math.round(tile * 0.92) : 0;
  const pickedJob = detail?.kind === "job" ? jobs.find((job) => job.id === detail.id) ?? null : null;
  const pickedTrip = detail?.kind === "trip" ? trips.find((trip) => trip.id === detail.id) ?? null : null;

  useEffect(() => {
    if (!detail) return;
    const alive = detail.kind === "job" ? jobs.some((job) => job.id === detail.id) : trips.some((trip) => trip.id === detail.id);
    if (!alive) setDetail(null);
  }, [detail, jobs, trips]);

  useHardwareBack(() => {
    if (detail) {
      setDetail(null);
      return true;
    }
    if (ordersHere && feed === "food") {
      setOrdersHere(false);
      return true;
    }
    if (feed === "trips" && tripDoor === "list" && gate === null && !ordersHere) {
      setTripDoor("gate");
      return true;
    }
    if (query.trim() && feed === "all" && gate === null && !ordersHere) {
      setQuery("");
      return true;
    }
    return false;
  });

  const inDelivery = account?.role === "sender" && (feed === "jobs" || gate === "sender");
  const sectionFeed = feed === "food" || feed === "trips" || feed === "builder" || feed === "barber" || feed === "market";
  const barTab: CityBarTab = ordersHere
    ? "orders"
    : inDelivery && (senderFocus === "orders" || senderFocus === "chat")
      ? senderFocus
      : "home";

  function openCity(next: CityTab) {
    setOrdersHere(false);
    setGate(null);
    setFeed("all");
    setSenderFocus("home");
    onCityTab?.(next);
  }

  function pickBar(next: CityBarTab) {
    if (next === "home") {
      setOrdersHere(false);
      setGate(null);
      setFeed("all");
      setTripDoor("gate");
      setSenderFocus("home");
      setDetail(null);
      return;
    }
    if (next === "chat" || (next === "orders" && inDelivery)) {
      setOrdersHere(false);
      setSenderFocus(next);
      setGate("sender");
      return;
    }
    if (next === "orders" && sectionFeed) {
      setOrdersHere(true);
      return;
    }
    openCity(next);
  }

  function dock(body: ReactNode, delivery = false) {
    if (!account) return body;
    return (
      <View className="flex-1">
        <View className="min-h-0 flex-1">{body}</View>
        <CityTabBar tab={barTab} chat={delivery} unread={inbox.unread} onChange={pickBar} />
      </View>
    );
  }

  if (ordersHere && feed === "food") {
    return dock(
      <ScreenEnter>
        <FoodOrders
          onBack={() => setOrdersHere(false)}
          onBrowse={() => setOrdersHere(false)}
          onReorder={(ticket) => {
            void saveFoodCartSnap(cartFromFoodTicket(ticket)).then(() => {
              setFoodPlace(ticket.placeId);
              setFoodOpenCart(true);
              setOrdersHere(false);
            });
          }}
        />
      </ScreenEnter>,
    );
  }
  if (ordersHere && feed === "trips") {
    return dock(
      <ScreenEnter>
        <IntercityScreen start="rider" pane="mine" onBack={() => setOrdersHere(false)} />
      </ScreenEnter>,
    );
  }
  if (ordersHere && feed === "builder") {
    return dock(
      <ScreenEnter>
        <BuildScreen mineOnly onBack={() => setOrdersHere(false)} onNeedAccount={onProfile} />
      </ScreenEnter>,
    );
  }
  if (ordersHere && feed === "barber") {
    return dock(
      <ScreenEnter>
        <CareScreen mineOnly onBack={() => setOrdersHere(false)} />
      </ScreenEnter>,
    );
  }
  if (ordersHere && feed === "market") {
    return dock(
      <ScreenEnter>
        <MarketScreen mineOnly onBack={() => setOrdersHere(false)} />
      </ScreenEnter>,
    );
  }

  if (gate === "sender") {
    if (account?.role === "sender") {
      return dock(
        <ScreenEnter>
          <SenderApp
            showTabBar={false}
            focus={senderFocus}
            onBack={() => {
              setGate(null);
              setSenderFocus("home");
            }}
          />
        </ScreenEnter>,
        true,
      );
    }
    return dock(
      <ScreenEnter>
        <RegisterScreen role="sender" onBack={() => setGate(null)} />
      </ScreenEnter>,
    );
  }
  if (gate === "rider") {
    return dock(
      <ScreenEnter>
        <IntercityScreen start="rider" pane="post" onBack={() => setGate(null)} />
      </ScreenEnter>,
    );
  }
  if (feed === "trips" && tripDoor === "gate") {
    return dock(
      <ScreenEnter>
        <TripEntry onBack={() => setFeed("all")} onRider={() => setGate("rider")} />
      </ScreenEnter>,
    );
  }
  if (feed === "food") {
    return dock(
      <ScreenEnter>
        <FoodScreen
          startPlaceId={foodPlace}
          startDishId={foodDish}
          startOpenCart={foodOpenCart}
          onBack={() => {
            setFoodPlace(null);
            setFoodDish(null);
            setFoodOpenCart(false);
            setFeed("all");
          }}
        />
      </ScreenEnter>,
    );
  }
  if (feed === "builder") {
    return dock(
      <ScreenEnter>
        <BuildScreen onBack={() => setFeed("all")} onNeedAccount={onProfile} />
      </ScreenEnter>,
    );
  }
  if (feed === "barber") {
    return dock(
      <ScreenEnter>
        <CareScreen startOfferId={careOffer} onBack={() => { setCareOffer(null); setFeed("all"); }} />
      </ScreenEnter>,
    );
  }
  if (feed === "market") {
    return dock(
      <ScreenEnter>
        <MarketScreen
          startProductId={marketProduct}
          onBack={() => {
            setMarketProduct(null);
            setFeed("all");
          }}
        />
      </ScreenEnter>,
    );
  }
  if (feed === "jobs") {
    return dock(
      <ScreenEnter>
        <DeliveryEntry
          jobs={localJobs}
          onBack={() => {
            if (detail) {
              setDetail(null);
              return;
            }
            setFeed("all");
            setSenderFocus("home");
          }}
          onOrder={() => {
            setSenderFocus("home");
            setGate("sender");
          }}
          onOpenJob={(id) => openDetail({ kind: "job", id })}
        >
          {pickedJob ? <JobSheet job={pickedJob} onClose={() => setDetail(null)} /> : null}
        </DeliveryEntry>
      </ScreenEnter>,
      account?.role === "sender",
    );
  }

  return dock(
    <ScreenEnter>
    <View className="flex-1">
      <HomePlaceWash night={night} />
      <Screen compact surface="bg-transparent">
      <StatusBar style={night ? "light" : "dark"} translucent backgroundColor="transparent" />
      <View className="px-5 pb-6 pt-1">
        <View className="flex-row items-center">
          <BrandSheet />
          <View className="ml-2.5 min-w-0 flex-1">
            <BrandWord size={26} />
          </View>
          <LanguageSwitch light={night} compact />
          <Pressable
            onPress={onProfile}
            accessibilityRole="button"
            accessibilityLabel={t("nav.profile")}
            className="ml-2 h-10 w-10 items-center justify-center"
          >
            {account?.photo ? (
              <Image source={{ uri: account.photo }} style={{ width: 32, height: 32, borderRadius: 16 }} accessibilityLabel={t("nav.profile")} />
            ) : (
              <Ionicons name="person-circle-outline" size={28} color={night ? "#F4F6FB" : "#101828"} />
            )}
          </Pressable>
        </View>
        <View className="mt-3 flex-row items-center rounded-2xl border border-line bg-card px-3">
          <Ionicons name="search" size={18} color="#98A2B3" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("home.find")}
            placeholderTextColor="#98A2B3"
            returnKeyType="search"
            accessibilityRole="search"
            className="ml-2 h-12 flex-1 bg-transparent text-base text-ink"
            style={{ padding: 0 }}
          />
          {query.trim() ? (
            <Pressable
              onPress={() => setQuery("")}
              accessibilityRole="button"
              accessibilityLabel={t("cancel")}
              className="h-8 w-8 items-center justify-center"
            >
              <Ionicons name="close" size={16} color="#98A2B3" />
            </Pressable>
          ) : null}
        </View>
        {suggestions.length > 0 ? (
          <View className="mt-2 overflow-hidden rounded-2xl border border-line bg-card">
            {suggestions.map((hit, index) => (
              <Pressable
                key={hit.id}
                onPress={() => openHit(hit)}
                accessibilityRole="button"
                className={`flex-row items-center px-3 py-3 active:opacity-80 ${index > 0 ? "border-t border-line" : ""}`}
              >
                <Ionicons name="search" size={16} color="#98A2B3" />
                <View className="ml-3 min-w-0 flex-1">
                  <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
                    {hit.title}
                  </Text>
                  <Text className="text-xs text-muted" numberOfLines={1}>
                    {hit.hint}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Pressable onPress={area.openPicker} accessibilityRole="button" className="mt-3 flex-row items-center self-start">
          <Ionicons name="location" size={16} color="#FF8A00" />
          <Text className="ml-1.5 text-sm font-semibold text-ink">
            {area.place ? t("area.here", { name: area.place.name, region: area.place.region }) : t("area.pick")}
          </Text>
        </Pressable>
        {!area.place ? <Text className="mt-1 text-xs leading-4 text-muted">{area.denied ? t("area.denied") : t("area.need")}</Text> : null}

        <View
          className="mt-3.5"
          onLayout={(event) => {
            const next = Math.floor(event.nativeEvent.layout.width);
            setBoardWidth((prev) => (prev === next ? prev : next));
          }}
        >
          {tile > 0 ? (
            <>
              <View className="flex-row" style={{ gap: 8 }}>
                <ServiceTile art={tiles.food} label={t("home.food")} width={tile} height={tileH} light={!night} onPress={() => pickFeed("food")} />
                <ServiceTile art={tiles.car} label={t("city.tile_trip")} width={tile} height={tileH} light={!night} onPress={() => pickFeed("trips")} />
                <ServiceTile art={tiles.build} label={t("city.tile_builder")} width={tile} height={tileH} light={!night} labelLow onPress={() => pickFeed("builder")} />
              </View>
              <View className="mt-2 flex-row" style={{ gap: 8 }}>
                <ServiceTile art={tiles.barber} label={t("city.tile_barber")} width={tile} height={tileH} light={!night} onPress={() => pickFeed("barber")} />
                <ServiceTile
                  art={tiles.scooter}
                  label={t("city.tile_delivery")}
                  width={tile * 2 + 8}
                  height={tileH}
                  wide
                  light={!night}
                  onPress={() => pickFeed("jobs")}
                />
              </View>
              <View className="mt-2">
                <MarketHomeTile
                  art={tiles.market}
                  title={t("city.tile_market")}
                  body={t("home.market_d")}
                  width={boardWidth}
                  height={Math.max(tileH, 118)}
                  light={!night}
                  onPress={() => pickFeed("market")}
                />
              </View>
            </>
          ) : null}
        </View>

        {pickedJob ? (
          <JobSheet job={pickedJob} onClose={() => setDetail(null)} />
        ) : pickedTrip ? (
          <TripSheet trip={pickedTrip} onClose={() => setDetail(null)} />
        ) : feed === "all" ? (
          <>
            <View className="mt-5 flex-row items-center justify-between">
              <Text className="text-lg font-bold text-ink">{t("trip.live")}</Text>
              <Text className="text-sm font-semibold text-[#FF8A00]">{t("home.see_all")} →</Text>
            </View>
            {booting && shown.length === 0 ? (
              <View className="mt-6 items-center">
                <ActivityIndicator color="#FF8A00" />
              </View>
            ) : needle && shown.length === 0 && suggestions.length === 0 ? (
              <View className="mt-3 items-center rounded-3xl bg-card px-5 py-8">
                <Text className="text-center text-base font-semibold text-ink">{t("home.find_empty")}</Text>
              </View>
            ) : shown.length === 0 ? (
              <View className="mt-3 items-center rounded-3xl bg-card px-5 py-8">
                <Ionicons name="megaphone-outline" size={28} color="#FF8A00" />
                <Text className="mt-3 text-center text-base font-semibold text-ink">{t("city.all_empty")}</Text>
                <Text className="mt-1 text-center text-sm leading-5 text-muted">{t("city.all_hint")}</Text>
              </View>
            ) : (
              shown.map((card) =>
                card.kind === "job" ? (
                  <HomeAd
                    key={`job-${card.job.id}`}
                    art={homeArt.scooter}
                    kicker={t("city.tile_delivery")}
                    title={`${card.job.pickup} → ${card.job.dropoff}`}
                    body={`${card.job.item} · ${VEHICLE_LABEL[card.job.vehicle]}`}
                    place={card.job.pickup}
                    money={formatMoney(card.job.deliveryFee)}
                    onPress={() => openDetail({ kind: "job", id: card.job.id })}
                  />
                ) : card.kind === "trip" ? (
                  <HomeAd
                    key={`trip-${card.trip.id}`}
                    art={tiles.car}
                    kicker={card.trip.offer === "driver" ? t("trip.driver") : t("trip.rider")}
                    title={`${card.trip.from} → ${card.trip.to}`}
                    body={`${card.trip.whenLabel} · ${t("trip.seats")}: ${card.trip.seats}`}
                    place={card.trip.vehicle ? `${card.trip.from} · ${card.trip.vehicle}` : card.trip.from}
                    money={card.trip.price > 0 ? formatMoney(card.trip.price) : t("trip.deal")}
                    portrait={card.trip.photo}
                    onPress={() => openDetail({ kind: "trip", id: card.trip.id })}
                  />
                ) : (
                  <HomeAd
                    key={`builder-${card.builder.id}`}
                    art={tiles.build}
                    kicker={t("city.tile_builder")}
                    title={tradeName(t, card.builder.trade) || card.builder.name}
                    body={card.builder.text}
                    place={[card.builder.region, card.builder.area].filter(Boolean).join(", ")}
                    money={builderMoney(t, card.builder)}
                    onPress={() => pickFeed("builder")}
                  />
                ),
              )
            )}
          </>
        ) : (
          <>
            <Pressable onPress={() => setTripDoor("gate")} accessibilityRole="button" className="mt-4 flex-row items-center self-start">
              <Ionicons name="chevron-back" size={18} color="#C2410C" />
              <Text className="ml-1 text-sm font-semibold text-[#C2410C]">{t("trip.back")}</Text>
            </Pressable>
            <Pressable
              onPress={() => setGate("rider")}
              accessibilityRole="button"
              className="mt-3 items-center rounded-full bg-[#1290F9] py-3.5 active:opacity-90"
            >
              <Text className="text-base font-bold text-white">{t("city.rider")}</Text>
            </Pressable>
            {trips.length === 0 ? (
              <View className="mt-3 rounded-3xl bg-card px-5 py-6">
                <Text className="text-base font-semibold text-ink">{t("city.trips_empty")}</Text>
              </View>
            ) : (
              trips.map((trip) => (
                <Pressable
                  key={trip.id}
                  onPress={() => openDetail({ kind: "trip", id: trip.id })}
                  accessibilityRole="button"
                  className="mt-3 rounded-3xl bg-card px-4 py-2.5 active:opacity-90"
                >
                  <Text className="text-base font-semibold text-ink">
                    {trip.from} → {trip.to}
                  </Text>
                  <Text className="mt-1 text-sm text-muted">{trip.whenLabel}</Text>
                  <Text className="mt-1 text-lg font-bold text-[#C2410C]">
                    {t("trip.seats")}: {trip.seats}
                  </Text>
                  <Text className="mt-2 self-end text-[21px] font-extrabold text-[#C2410C]">{trip.price > 0 ? formatMoney(trip.price) : t("trip.deal")}</Text>
                  <Text className="mt-2 text-base font-semibold text-brand">{trip.phoneMasked}</Text>
                </Pressable>
              ))
            )}
          </>
        )}

        {error ? <Text className="mt-2 text-sm text-[#F04438]">{error}</Text> : null}
      </View>
    </Screen>
    </View>
    </ScreenEnter>,
  );
}

function JobSheet({ job, onClose }: { job: LiveJob; onClose: () => void }) {
  const t = useT();
  return (
    <View className="mt-5 rounded-3xl bg-card px-4 py-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold text-[#FF8A00]">
          {t("city.tile_delivery")} · {statusLabel[job.status]}
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")}>
          <Text className="text-sm font-semibold text-muted">{t("close")}</Text>
        </Pressable>
      </View>
      <Text className="mt-3 text-xl font-bold text-ink">{job.item}</Text>
      <DetailLine label={t("sheet.pickup")} value={job.pickup} />
      <DetailLine label={t("sheet.drop")} value={job.dropoff} />
      <DetailLine label={t("auth.vehicle")} value={VEHICLE_LABEL[job.vehicle]} />
      <Text className="mt-3 self-end text-[21px] font-extrabold text-[#FF8A00]">{formatMoney(job.deliveryFee)}</Text>
    </View>
  );
}

function TripSheet({ trip, onClose }: { trip: TripCard; onClose: () => void }) {
  const t = useT();
  return (
    <View className="mt-5 rounded-3xl bg-card px-4 py-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold text-[#FF8A00]">{trip.offer === "driver" ? t("trip.driver") : t("trip.rider")}</Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")}>
          <Text className="text-sm font-semibold text-muted">{t("close")}</Text>
        </Pressable>
      </View>
      {trip.photo ? <Image source={{ uri: trip.photo }} style={{ width: 72, height: 72, borderRadius: 36, marginTop: 12 }} /> : null}
      <Text className="mt-3 text-xl font-bold text-ink">
        {trip.from} → {trip.to}
      </Text>
      {trip.vehicle ? <DetailLine label={t("trip.vehicle")} value={trip.vehicle} /> : null}
      <DetailLine label={t("trip.when")} value={trip.whenLabel} />
      <Text className="mt-3 text-lg font-bold text-[#FF8A00]">
        {t("trip.seats")}: {trip.seats}
      </Text>
      <Text className="mt-3 text-base font-semibold text-brand">{trip.phoneMasked}</Text>
      {trip.note ? <Text className="mt-2 text-sm text-muted">{trip.note}</Text> : null}
      <Text className="mt-3 self-end text-[21px] font-extrabold text-[#FF8A00]">{trip.price > 0 ? formatMoney(trip.price) : t("trip.deal")}</Text>
    </View>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <View className="mt-3">
      <Text className="text-xs font-semibold text-muted">{label}</Text>
      <Text className="mt-0.5 text-base font-semibold text-ink">{value}</Text>
    </View>
  );
}

function tradeName(t: (key: string) => string, trade: string): string {
  if (!trade) return "";
  const key = `build.t.${trade}`;
  const label = t(key);
  return label === key ? trade : label;
}

function builderMoney(t: (key: string) => string, card: BuilderCard): string {
  if (card.payKind === "deal") return t("build.pay_deal");
  return card.price != null ? formatMoney(card.price) : "";
}

const homeArt = {
  scooter: require("../../assets/home/scooter.jpg"),
  food: require("../../assets/home/food.jpg"),
  car: require("../../assets/home/car.jpg"),
  build: require("../../assets/home/build.jpg"),
  barber: require("../../assets/home/services.jpg"),
  market: require("../../assets/home/market.jpg"),
};

const homeArtDay = {
  scooter: homeArt.scooter,
  food: require("../../assets/home/food-day.jpg"),
  car: require("../../assets/home/car-day.jpg"),
  build: require("../../assets/home/build-day.jpg"),
  barber: require("../../assets/home/services-day.jpg"),
  market: require("../../assets/home/market-day.jpg"),
};

const REGISTAN_DAY = require("../../assets/images/themes/samarkand_registan_square_hd_day.jpg");
const REGISTAN_NIGHT = require("../../assets/images/themes/samarkand_registan_square_night.webp");
const NEST_ONE_DAY = require("../../assets/images/themes/tashkent_nest_one_hd_day.webp");
const NEST_ONE_NIGHT = require("../../assets/images/themes/tashkent_nest_one_night.webp");
const DAY_SKY = "#6BB3DC";
const NIGHT_SKY = "#0B1220";

function HomePlaceWash({ night }: { night: boolean }) {
  const [{ width }, setBox] = useState({ width: 0, height: 0 });
  const sky = night ? NIGHT_SKY : DAY_SKY;
  const seam = night ? "12, 22, 40" : "216, 204, 180";
  const dayRegistanH = width > 0 ? Math.round(width * 1.92 * (768 / 1024)) : undefined;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => {
        const next = event.nativeEvent.layout;
        setBox((prev) => (prev.width === next.width && prev.height === next.height ? prev : { width: next.width, height: next.height }));
      }}
      style={[StyleSheet.absoluteFill, { backgroundColor: sky, overflow: "hidden", pointerEvents: "none", flexDirection: "column" }]}
    >
      <View style={{ overflow: "hidden", zIndex: 1, marginTop: -90, height: night ? undefined : dayRegistanH }}>
        <Image
          source={night ? REGISTAN_NIGHT : REGISTAN_DAY}
          style={{
            width: night ? "148%" : "192%",
            aspectRatio: 1024 / 768,
            marginLeft: night ? "-42%" : "-88%",
            marginTop: night ? 0 : -88,
          }}
          resizeMode="contain"
          resizeMethod="scale"
          fadeDuration={0}
        />
      </View>
      <View style={{ flex: 1, marginTop: night ? -52 : 58 }}>
        <Image
          source={night ? NEST_ONE_NIGHT : NEST_ONE_DAY}
          style={{ flex: 1, width: "100%" }}
          resizeMode="cover"
          resizeMethod="scale"
          fadeDuration={0}
        />
        {night ? (
          <View style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
            {[0.88, 0.7, 0.52, 0.36, 0.22, 0.12, 0.06, 0.02].map((opacity, index) => (
              <View key={index} style={{ height: 11, backgroundColor: `rgba(${seam}, ${opacity})` }} />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function HomeAd({
  art,
  kicker,
  title,
  body,
  place,
  money,
  portrait,
  onPress,
}: {
  art: number;
  kicker: string;
  title: string;
  body: string;
  place: string;
  money: string;
  portrait?: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="mt-2.5 flex-row items-center rounded-[18px] bg-card p-2.5 active:opacity-90"
    >
      <Image source={portrait ? { uri: portrait } : art} style={{ width: 62, height: 62, borderRadius: portrait ? 31 : 14 }} resizeMode="cover" />
      <View className="ml-3 min-w-0 flex-1">
        <Text className="text-xs font-semibold text-[#FF8A00]" numberOfLines={1}>
          {kicker}
        </Text>
        <Text className="mt-0.5 text-[15px] font-bold text-ink" numberOfLines={1}>
          {title}
        </Text>
        {body ? (
          <Text className="mt-0.5 text-xs leading-4 text-muted" numberOfLines={2}>
            {body}
          </Text>
        ) : null}
        {place ? (
          <View className="mt-1 flex-row items-center">
            <Ionicons name="location" size={12} color="#FF8A00" />
            <Text className="ml-1 flex-1 text-xs text-muted" numberOfLines={1}>
              {place}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="ml-2 items-end">
        {money ? <Text className="text-sm font-bold text-ink">{money}</Text> : null}
        <Ionicons name="chevron-forward" size={16} color="#8A8A8A" style={{ marginTop: 6 }} />
      </View>
    </Pressable>
  );
}

function MarketHomeTile({
  art,
  title,
  body,
  width,
  height,
  light = false,
  onPress,
}: {
  art: number;
  title: string;
  body: string;
  width: number;
  height: number;
  light?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      style={{ width, height, backgroundColor: light ? "#D6DEEB" : "#000000" }}
      className="overflow-hidden rounded-[18px] active:opacity-90"
    >
      <Image source={art} style={{ width, height }} resizeMode="cover" />
      <View className={`absolute inset-x-0 bottom-0 px-3 pb-2 ${light ? "bg-white/55" : "bg-black/45"}`}>
        <Text numberOfLines={1} className="text-[15px] font-bold" style={{ color: light ? "#171717" : "#FFFFFF" }}>
          {title}
        </Text>
        <Text numberOfLines={1} className="mt-0.5 text-xs font-bold" style={{ color: light ? "#344054" : "rgba(255,255,255,0.8)" }}>
          {body}
        </Text>
      </View>
    </Pressable>
  );
}

function ServiceTile({
  art,
  label,
  width,
  height,
  wide = false,
  light = false,
  labelLow = false,
  onPress,
}: {
  art: number;
  label: string;
  width: number;
  height: number;
  wide?: boolean;
  light?: boolean;
  labelLow?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width, height, backgroundColor: light ? "#D6DEEB" : wide ? "#FC7E1A" : "#000000" }}
      className="overflow-hidden rounded-[18px] active:opacity-90"
    >
      <Image source={art} style={{ width, height: height + 10, transform: [{ translateY: -10 }] }} resizeMode="cover" />
      <View className={`absolute inset-x-0 bottom-0 px-2 ${labelLow ? "pb-0" : "pb-1"}`}>
        <Text
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          className="text-center font-normal"
          style={{ fontWeight: "400", fontSize: 14, color: wide || !light ? "#FFFFFF" : "#171717" }}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
