import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, Image, Keyboard, Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { DayPlaceWash } from "./DayPlaceWash";
import { Screen } from "./Screen";
import { keyboardFrameTop, useKeyboardOverlap } from "../services/keyboardInset";
import { FoodHeader } from "./FoodHeader";
import { api } from "../services/api";
import { readFoodCart, saveFoodCartSnap, type FoodCartSnap, type FoodProfile } from "../services/foodProfile";
import { getSessionToken } from "../services/sessionToken";
import { FOOD_PLACES, type FoodDish, type FoodPlace } from "../data/foodPlaces";
import { formatMoney } from "../services/money";
import { useNight } from "../services/theme";
import { tashkentDayStart } from "../services/tashkentDay";
import { describePoint } from "../services/geo";
import { useSession, useT } from "../context/Session";
import { useActivePoll } from "../hooks/useActivePoll";
import { RegisterScreen } from "../screens/RegisterScreen";
import { useDebounced } from "../hooks/useDebounced";
import { useHardwareBack } from "../hooks/useHardwareBack";
import { foldSearch, rankMatches } from "../services/uzbekAddress";
import type { FoodTicket, KitchenDesk } from "../types";
import type { RefObject } from "react";

function FoodFind({
  value,
  active,
  inputRef,
  onChange,
  onFocus,
  onBlur,
}: {
  value: string;
  active: boolean;
  inputRef: RefObject<TextInput | null>;
  onChange: (value: string) => void;
  onFocus: () => void;
  onBlur: () => void;
}) {
  const t = useT();
  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessibilityRole="search"
      className="mt-1 flex-row items-center rounded-2xl border border-line bg-card px-3"
    >
      <Ionicons name="search" size={18} color="#98A2B3" />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={active ? "" : t("food.find")}
        placeholderTextColor="#98A2B3"
        returnKeyType="search"
        className="ml-2 h-12 flex-1 bg-transparent text-base text-ink"
      />
      {value.trim() ? (
        <Pressable
          onPress={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          accessibilityRole="button"
          accessibilityLabel={t("cancel")}
          className="h-8 w-8 items-center justify-center"
        >
          <Ionicons name="close" size={16} color="#98A2B3" />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export function FoodScreen({
  onBack,
  startPlaceId = null,
  startDishId = null,
}: {
  onBack: () => void;
  startPlaceId?: string | null;
  startDishId?: string | null;
}) {
  const t = useT();
  const night = useNight();
  const overlap = useKeyboardOverlap();
  const { account } = useSession();
  const customer: FoodProfile | null = account
    ? { name: account.name, phone: account.phone, token: getSessionToken() }
    : null;
  const [placeId, setPlaceId] = useState<string | null>(startPlaceId);
  const [dishFocus, setDishFocus] = useState<string | null>(startDishId);
  const [find, setFind] = useState("");
  const [findOn, setFindOn] = useState(false);
  const findRef = useRef<TextInput>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [cart, setCart] = useState<FoodCartSnap>({ restaurantId: "", items: {} });
  const [openCart, setOpenCart] = useState(false);
  const [askLogin, setAskLogin] = useState(false);
  const cartCount = Object.values(cart.items).reduce((sum, qty) => sum + qty, 0);
  useEffect(() => {
    let stop = false;
    void readFoodCart().then((saved) => {
      if (stop) return;
      setCart(saved);
      setProfileReady(true);
    });
    return () => {
      stop = true;
    };
  }, []);
  useEffect(() => {
    if (!profileReady) return;
    void saveFoodCartSnap(cart);
    if (!customer?.token || !cart.restaurantId) return;
    const lines = Object.entries(cart.items).map(([foodId, quantity]) => ({ foodId, quantity }));
    void api.saveFoodCart(customer.token, cart.restaurantId, lines).catch(() => undefined);
  }, [cart, customer, profileReady]);
  function changeCart(restaurantId: string, dishId: string, next: number) {
    setCart((prev) => {
      const items = prev.restaurantId === restaurantId ? { ...prev.items } : {};
      if (next <= 0) delete items[dishId];
      else items[dishId] = next;
      return { restaurantId, items };
    });
  }
  useHardwareBack(() => {
    if (askLogin && !account) {
      setAskLogin(false);
      return true;
    }
    if (placeId) {
      setDishFocus(null);
      setPlaceId(null);
      return true;
    }
    onBack();
    return true;
  });
  if (askLogin && !account) {
    return <RegisterScreen role="sender" onBack={() => setAskLogin(false)} />;
  }
  const place = FOOD_PLACES.find((item) => item.id === placeId) ?? null;
  if (place) {
    return (
      <PlaceMenu
        place={place}
        customer={customer}
        cart={place.id === cart.restaurantId ? cart.items : {}}
        openCart={openCart}
        onCartOpened={() => setOpenCart(false)}
        onCartChange={(dishId, next) => changeCart(place.id, dishId, next)}
        onCartClear={() => setCart({ restaurantId: place.id, items: {} })}
        onBack={() => {
          setDishFocus(null);
          setPlaceId(null);
        }}
        focusDishId={dishFocus}
        find={find}
        findOn={findOn}
        findRef={findRef}
        onFind={setFind}
        onFindFocus={() => setFindOn(true)}
        onFindBlur={() => setFindOn(false)}
      />
    );
  }
  const needle = find.trim().toLowerCase();
  const places = needle
    ? FOOD_PLACES.filter(
        (item) =>
          item.name.toLowerCase().includes(needle) ||
          item.dishes.some((dish) => t(dish.nameKey).toLowerCase().includes(needle)),
      )
    : FOOD_PLACES;

  return (
    <View className="flex-1">
      <DayPlaceWash place="food" cover={false} />
      <Screen scroll={false} surface="bg-transparent">
      <View className="min-h-0 flex-1">
      <View className="px-4">
        <FoodHeader
          title={t("city.tile_food")}
          onBack={onBack}
          cartCount={cartCount}
          onCart={() => {
            if (!cart.restaurantId || cartCount === 0) return;
            setPlaceId(cart.restaurantId);
            setOpenCart(true);
          }}
        />
        <FoodFind value={find} active={findOn} inputRef={findRef} onChange={setFind} onFocus={() => setFindOn(true)} onBlur={() => setFindOn(false)} />
      </View>
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: overlap + 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View className="px-4">
        {places.length === 0 ? <Text className="mt-4 text-sm text-muted">{t("food.find_empty")}</Text> : null}
        {places.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => setPlaceId(item.id)}
            accessibilityRole="button"
            className="mt-4 overflow-hidden rounded-[28px] bg-card active:opacity-90"
          >
            <View>
              <Image source={item.image} style={{ width: "100%", height: 180 }} resizeMode="cover" accessibilityLabel={item.name} />
              <View className="absolute inset-x-0 bottom-0 bg-black/45 px-4 py-3">
                <Text className="text-xl font-bold text-white">{item.name}</Text>
              </View>
            </View>
            <View className="px-4 py-3">
              <View className="flex-row items-start">
                <Ionicons name="location-sharp" size={16} color="#C2410C" />
                <Text className="ml-2 flex-1 text-sm font-medium leading-5 text-ink">{item.address}</Text>
              </View>
              <View className="mt-2 flex-row items-center">
                <Ionicons name="call" size={14} color="#C2410C" />
                <Text className="ml-1.5 text-sm font-bold text-[#C2410C]">{item.phone}</Text>
              </View>
            </View>
          </Pressable>
        ))}
      </View>
      </ScrollView>
      </View>
    </Screen>
    </View>
  );
}

function PlaceMenu({
  place,
  onBack,
  customer,
  cart,
  openCart,
  onCartOpened,
  onCartChange,
  onCartClear,
  find,
  findOn,
  findRef,
  onFind,
  onFindFocus,
  onFindBlur,
  focusDishId,
}: {
  place: FoodPlace;
  onBack: () => void;
  customer: FoodProfile | null;
  cart: Record<string, number>;
  openCart: boolean;
  onCartOpened: () => void;
  onCartChange: (dishId: string, next: number) => void;
  onCartClear: () => void;
  find: string;
  findOn: boolean;
  findRef: RefObject<TextInput | null>;
  onFind: (value: string) => void;
  onFindFocus: () => void;
  onFindBlur: () => void;
  focusDishId?: string | null;
}) {
  const t = useT();
  const night = useNight();
  const overlap = useKeyboardOverlap();
  const pageScroll = useRef<ScrollView>(null);
  const blockHeight = useRef({ head: 0, cart: 0 });
  const rowBox = useRef<Record<string, { y: number; h: number }>>({});
  const [viewport, setViewport] = useState(0);
  const [lit, setLit] = useState(Boolean(focusDishId));
  useEffect(() => {
    if (!focusDishId) {
      setLit(false);
      return;
    }
    setLit(true);
    const id = setTimeout(() => setLit(false), 5000);
    return () => clearTimeout(id);
  }, [focusDishId]);
  const dropoffFocused = useRef(false);
  const [dropoff, setDropoff] = useState("");
  const [locating, setLocating] = useState(false);
  const [choice, setChoice] = useState<"pickup" | "courier" | null>(null);
  const [pay, setPay] = useState<"cash" | "card" | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [accepting, setAccepting] = useState(true);
  const [tracked, setTracked] = useState<FoodTicket | null>(null);
  const [askLogin, setAskLogin] = useState(false);
  const digits = place.phone.replace(/\D/g, "");
  const lines = place.dishes
    .map((dish) => ({ dish, qty: cart[dish.id] ?? 0 }))
    .filter((line) => line.qty > 0);
  const delayedFind = useDebounced(find, 160);
  const needle = foldSearch(delayedFind);
  const dishes = needle.length < 2
    ? place.dishes
    : place.dishes
        .map((dish) => {
          const fields = [t(dish.nameKey), t(dish.detailKey)];
          const hay = foldSearch(fields.join(" "));
          return { dish, score: rankMatches(delayedFind, fields) + (hay.includes(needle) ? 50 : 0) };
        })
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((row) => row.dish);
  const count = lines.reduce((sum, line) => sum + line.qty, 0);
  const total = lines.reduce((sum, line) => sum + line.qty * line.dish.price, 0);

  useHardwareBack(() => {
    if (askLogin && !customer) {
      setAskLogin(false);
      return true;
    }
    if (choice) {
      setChoice(null);
      return true;
    }
    onBack();
    return true;
  });

  useEffect(() => {
    if (!openCart) return;
    onCartOpened();
    const id = setTimeout(() => pageScroll.current?.scrollTo({ y: 0, animated: true }), 80);
    return () => clearTimeout(id);
  }, [openCart, onCartOpened]);

  useEffect(() => {
    if (!focusDishId || viewport <= 0) return;
    const center = () => {
      const row = rowBox.current[focusDishId];
      if (!row) return;
      const y = blockHeight.current.head + blockHeight.current.cart + row.y;
      pageScroll.current?.scrollTo({ y: Math.max(0, y - viewport / 2 + row.h / 2), animated: true });
    };
    const soon = setTimeout(center, 80);
    const later = setTimeout(center, 450);
    return () => {
      clearTimeout(soon);
      clearTimeout(later);
    };
  }, [focusDishId, viewport, dishes.length]);

  useEffect(() => {
    let stop = false;
    const tick = () => {
      void api.foodPlaceOpen(place.id).then((open) => {
        if (!stop) setAccepting(open);
      }).catch(() => undefined);
    };
    tick();
  }, [place.id]);
  useActivePoll(() => {
    void api.foodPlaceOpen(place.id).then(setAccepting).catch(() => undefined);
  }, 15000);

  useEffect(() => {
    if (!tracked) return;
    let stop = false;
    const tick = () => {
      void api.getFoodTicket(tracked.id).then((row) => {
        if (!stop && row) setTracked(row);
      }).catch(() => undefined);
    };
    tick();
    return () => {
      stop = true;
    };
  }, [tracked?.id]);
  useActivePoll(() => {
    if (!tracked) return;
    void api.getFoodTicket(tracked.id).then((row) => {
      if (row) setTracked(row);
    }).catch(() => undefined);
  }, 15000, Boolean(tracked));

  const scrollY = useRef(0);
  const handoffRef = useRef<View>(null);
  const frameTop = useRef(0);
  const revealHandoff = useRef<(top: number) => void>(() => undefined);
  revealHandoff.current = (top: number) => {
    const node = handoffRef.current;
    const scroll = pageScroll.current;
    if (!node || !scroll || top <= 0) return;
    node.measureInWindow((_x, y, _width, height) => {
      const limit = top - 20;
      const bottom = y + height;
      if (bottom <= limit) return;
      scroll.scrollTo({ y: Math.max(0, scrollY.current + bottom - limit), animated: true });
    });
  };

  useEffect(() => {
    let first: ReturnType<typeof setTimeout> | undefined;
    let again: ReturnType<typeof setTimeout> | undefined;
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      frameTop.current = keyboardFrameTop(event);
      if (!dropoffFocused.current) return;
      const run = () => revealHandoff.current(frameTop.current);
      clearTimeout(first);
      clearTimeout(again);
      first = setTimeout(run, 220);
      again = setTimeout(run, 640);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      frameTop.current = 0;
    });
    return () => {
      clearTimeout(first);
      clearTimeout(again);
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (!choice || count === 0) return;
    const id = setTimeout(() => revealHandoff.current(Dimensions.get("window").height - 24), 80);
    return () => clearTimeout(id);
  }, [choice, count]);

  function setQty(id: string, next: number) {
    setSent(false);
    if (count === 0 && next > 0) pageScroll.current?.scrollTo({ y: 0, animated: true });
    onCartChange(id, next);
  }

  const cardShown = "1234 5678 9000 XXXX";

  async function useHere() {
    setError(null);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setError(t("trip.gps_off"));
        return;
      }
      const here = await Location.getCurrentPositionAsync({});
      const label = await describePoint({ lat: here.coords.latitude, lng: here.coords.longitude });
      setDropoff(label);
    } catch {
      setError(t("trip.gps_off"));
    } finally {
      setLocating(false);
    }
  }

  async function copyCard() {
    try {
      const clipboard = await import("expo-clipboard");
      await clipboard.setStringAsync(cardShown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  async function send(handoff: "pickup" | "courier") {
    if (!pay) {
      setError(t("food.pay_need"));
      return;
    }
    if (handoff === "courier" && dropoff.trim().length < 2) {
      setError(t("food.drop"));
      return;
    }
    if (!customer) {
      setAskLogin(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const ticket = await api.placeFoodOrder({
        placeId: place.id,
        placeName: place.name,
        pickup: place.address,
        staffPhone: place.phone,
        name: customer.name.trim().length >= 2 ? customer.name : "Mijoz",
        phone: customer.phone,
        dropoff: handoff === "pickup" ? place.address : dropoff,
        handoff,
        pay,
        lines: lines.map((line) => ({ name: t(line.dish.nameKey), qty: line.qty, price: line.dish.price })),
        guestToken: customer.token,
      });
      setTracked(ticket);
      onCartClear();
      setError(null);
      setSent(true);
      setChoice(null);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : t("fail.generic");
      if (message.includes("Telefon tasdiqlanmagan")) setAskLogin(true);
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  if (askLogin && !customer) {
    return <RegisterScreen role="sender" onBack={() => setAskLogin(false)} />;
  }

  const cartCard = count > 0 ? (
    <View collapsable={false} className="px-4 pb-1 pt-3" style={{ backgroundColor: night ? "#171717" : "#F4F6FB" }}>
      <View className="rounded-[28px] bg-card px-4 py-3">
        <View className="flex-row items-center justify-between">
          <Text className="text-base font-bold text-ink">{t("food.cart")}</Text>
          <Text className="text-base font-bold text-ink">{formatMoney(total)}</Text>
        </View>
        {lines.map((line) => (
          <View key={line.dish.id} className="mt-2 flex-row items-center">
            <Text className="min-w-0 flex-1 text-sm font-semibold text-ink" numberOfLines={1}>
              {t(line.dish.nameKey)}
            </Text>
            <Text className="mx-2 text-xs font-bold text-[#C2410C]">{formatMoney(line.dish.price * line.qty)}</Text>
            <Qty qty={line.qty} onChange={(next) => setQty(line.dish.id, next)} />
          </View>
        ))}
              <View className="mt-3 flex-row">
                <Pressable
                  onPress={() => {
                    setError(null);
                    setPay("cash");
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: pay === "cash" }}
                  className={`flex-1 items-center rounded-2xl border px-2 py-3 ${pay === "cash" ? "border-[#F59E0B] bg-[#F59E0B]" : "border-[#D0D5DD] bg-card"}`}
                >
                  <Text className={`text-center text-sm font-bold ${pay === "cash" ? "text-[#171717]" : "text-ink"}`}>{t("food.pay_cash")}</Text>
                </Pressable>
                <View className="w-2" />
                <Pressable
                  onPress={() => {
                    setError(null);
                    setPay("card");
                    setCopied(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: pay === "card" }}
                  className={`flex-1 items-center rounded-2xl border px-2 py-3 ${pay === "card" ? "border-[#155EEF] bg-[#155EEF]" : "border-[#D0D5DD] bg-card"}`}
                >
                  <Text className={`text-center text-sm font-bold ${pay === "card" ? "text-white" : "text-ink"}`}>{t("food.pay_card")}</Text>
                </Pressable>
              </View>
              {pay === "card" ? (
                <View className="mt-3 flex-row items-center rounded-2xl border border-line px-3 py-2">
                  <Text className="flex-1 text-base font-bold tracking-wide text-ink" selectable>
                    {cardShown}
                  </Text>
                  <Pressable
                    onPress={() => void copyCard()}
                    accessibilityRole="button"
                    accessibilityLabel={copied ? t("food.card_copied") : t("food.card_copy")}
                    className="ml-2 h-9 w-9 items-center justify-center"
                  >
                    <Ionicons name={copied ? "checkmark" : "copy-outline"} size={20} color={night ? "#93C5FD" : "#155EEF"} />
                  </Pressable>
                </View>
              ) : null}
        {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
        {!accepting ? <Text className="mt-2 text-sm font-semibold text-[#C2410C]">{t("food.closed_customer")}</Text> : null}
        <View ref={handoffRef} collapsable={false}>
          <View className="mt-3 flex-row">
            <Pressable
              onPress={() => {
                setError(null);
                setChoice("pickup");
              }}
              disabled={busy || count === 0 || !accepting}
              accessibilityRole="button"
              accessibilityState={{ selected: choice === "pickup" }}
              className={`flex-1 items-center rounded-2xl border px-2 py-3 ${busy || count === 0 || !accepting ? "border-transparent bg-slate-200" : choice === "pickup" ? "border-[#155EEF] bg-[#155EEF]" : "border-[#D0D5DD] bg-card"}`}
            >
              <Text
                numberOfLines={2}
                className={`text-center text-sm font-bold ${busy || count === 0 || !accepting ? "text-slate-500" : choice === "pickup" ? "text-white" : "text-ink"}`}
              >
                {t("food.pickup_self")}
              </Text>
            </Pressable>
            <View className="w-2" />
            <Pressable
              onPress={() => {
                setError(null);
                setChoice("courier");
              }}
              disabled={busy || count === 0 || !accepting}
              accessibilityRole="button"
              accessibilityState={{ selected: choice === "courier" }}
              className={`flex-1 items-center rounded-2xl border px-2 py-3 ${busy || count === 0 || !accepting ? "border-transparent bg-slate-200" : choice === "courier" ? "border-[#16A34A] bg-[#16A34A]" : "border-[#D0D5DD] bg-card"}`}
            >
              <Text
                numberOfLines={2}
                className={`text-center text-sm font-bold ${busy || count === 0 || !accepting ? "text-slate-500" : choice === "courier" ? "text-white" : "text-ink"}`}
              >
                {t("food.courier_go")}
              </Text>
            </Pressable>
          </View>
          {choice === "courier" ? (
            <View className="mt-2 flex-row items-center rounded-2xl border border-line pr-1">
              <TextInput
                value={dropoff}
                onChangeText={setDropoff}
                onFocus={() => {
                  dropoffFocused.current = true;
                  setTimeout(() => revealHandoff.current(frameTop.current), 180);
                }}
                onBlur={() => {
                  dropoffFocused.current = false;
                }}
                placeholder={t("food.drop")}
                placeholderTextColor="#98A2B3"
                className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base text-ink"
              />
              <Pressable
                onPress={() => void useHere()}
                disabled={locating}
                accessibilityRole="button"
                accessibilityLabel={t("create.here")}
                className="h-9 w-9 items-center justify-center"
              >
                {locating ? <ActivityIndicator size="small" color="#FF8A00" /> : <Ionicons name="locate" size={18} color="#FF8A00" />}
              </Pressable>
            </View>
          ) : null}
          {choice ? (
            <Pressable
              onPress={() => void send(choice)}
              disabled={busy || count === 0 || !accepting}
              accessibilityRole="button"
              className={`mt-2 items-center rounded-2xl py-3 ${busy || count === 0 || !accepting ? "bg-slate-200" : choice === "pickup" ? "bg-[#155EEF] active:opacity-90" : "bg-[#16A34A] active:opacity-90"}`}
            >
              <Text className={`text-sm font-bold ${busy || count === 0 || !accepting ? "text-slate-500" : "text-white"}`}>
                {busy ? "..." : t("food.confirm_send")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  ) : null;

  return (
    <View className="flex-1">
      <DayPlaceWash place="food" cover={false} />
      <Screen scroll={false} surface="bg-transparent">
      <View className="min-h-0 flex-1">
        <View className="px-4">
          <FoodHeader title={place.name} onBack={onBack} cartCount={count} onCart={() => pageScroll.current?.scrollTo({ y: 0, animated: true })} />
          <FoodFind value={find} active={findOn} inputRef={findRef} onChange={onFind} onFocus={onFindFocus} onBlur={onFindBlur} />
        </View>
        <ScrollView
          ref={pageScroll}
          className="flex-1"
          contentContainerStyle={{ paddingBottom: overlap + 16 + (focusDishId ? viewport / 2 : 0) }}
          keyboardShouldPersistTaps="handled"
          stickyHeaderIndices={count > 0 ? [1] : undefined}
          onLayout={(event) => {
            const next = Math.round(event.nativeEvent.layout.height);
            setViewport((prev) => (prev === next ? prev : next));
          }}
          onScroll={(event) => {
            scrollY.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
        <View
          className="px-4"
          onLayout={(event) => {
            blockHeight.current.head = event.nativeEvent.layout.height;
          }}
        >
        <View className="overflow-hidden rounded-[28px] bg-card">
          <View>
            <Image source={place.image} style={{ width: "100%", height: 210 }} resizeMode="cover" accessibilityLabel={place.name} />
            <View className="absolute inset-x-0 bottom-0 bg-black/45 px-4 py-3">
              <Text className="text-2xl font-bold text-white">{place.name}</Text>
            </View>
          </View>
          <View className="px-4 py-3">
            <View className="flex-row items-start">
              <Ionicons name="location-sharp" size={16} color="#C2410C" />
              <View className="ml-2 min-w-0 flex-1">
                <Text className="text-sm font-medium leading-5 text-ink">{place.address}</Text>
                {place.id === "shahrixon" ? (
                  <Text className="mt-1 text-sm font-semibold leading-5 text-[#C2410C]">{t("food.no_delivery")}</Text>
                ) : null}
                {place.id === "andijon" ? (
                  <Text className={`mt-1 text-sm font-semibold leading-5 ${night ? "text-[#4ADE80]" : "text-[#15803D]"}`}>{t("food.has_delivery")}</Text>
                ) : null}
              </View>
            </View>
            <Pressable
              onPress={() => void Linking.openURL(`tel:+${digits}`)}
              accessibilityRole="button"
              className="mt-2 flex-row items-center self-start rounded-full bg-[#FFF7ED] px-3 py-1.5"
            >
              <Ionicons name="call" size={14} color="#C2410C" />
              <Text className="ml-1.5 text-sm font-bold text-[#C2410C]">{place.phone}</Text>
            </Pressable>
          </View>
        </View>

        {!accepting ? (
          <View className="mt-3 rounded-2xl bg-[#121212] px-4 py-3">
            <Text className="text-sm font-semibold text-white">{t("food.closed_customer")}</Text>
          </View>
        ) : null}
        {sent && count === 0 ? (
          <View className="mt-3 rounded-2xl bg-[#121212] px-4 py-3">
            <Text className="text-sm font-semibold text-white">
              {tracked && tracked.status !== "new" && tracked.status !== "rejected" && tracked.status !== "cancelled"
                ? t("food.accepted")
                : pay === "card"
                  ? t("food.placed_card")
                  : t("food.placed")}
            </Text>
            {tracked ? (
              <Text className="mt-1 text-sm font-bold text-[#FDBA74]">
                {t("food.your_status")}: {t(`food.status_${tracked.status}`)}
              </Text>
            ) : null}
          </View>
        ) : null}
        </View>
        <View
          onLayout={(event) => {
            blockHeight.current.cart = event.nativeEvent.layout.height;
          }}
        >
          {cartCard}
        </View>
        <View className="px-4">
        <Text className="mb-1 mt-5 text-xs font-semibold uppercase tracking-wide text-muted">{t("food.menu")}</Text>
        {dishes.length === 0 ? <Text className="mt-4 text-sm text-muted">{t("food.find_empty")}</Text> : null}
        {dishes.map((dish) => (
          <View
            key={dish.id}
            onLayout={(event) => {
              rowBox.current[dish.id] = { y: event.nativeEvent.layout.y, h: event.nativeEvent.layout.height };
            }}
          >
            <DishRow dish={dish} qty={cart[dish.id] ?? 0} marked={lit && dish.id === focusDishId} onChange={(next) => setQty(dish.id, next)} />
          </View>
        ))}
        <View className="h-4" />
        </View>
        </ScrollView>
      </View>
    </Screen>
    </View>
  );
}

function DishRow({ dish, qty, marked, onChange }: { dish: FoodDish; qty: number; marked?: boolean; onChange: (next: number) => void }) {
  const t = useT();
  const night = useNight();
  return (
    <View className={`mt-2 flex-row items-center rounded-3xl bg-card p-3 ${marked ? "border-2 border-[#FF8A00]" : ""}`}>
      <Image source={dish.image} style={{ width: 84, height: 84, borderRadius: 20 }} resizeMode="cover" />
      <View className="ml-3 min-w-0 flex-1">
        <Text className={`self-start text-base font-bold ${marked ? "text-[#171717]" : "text-ink"}`} style={marked ? { backgroundColor: "#FFCC00" } : undefined}>
          {t(dish.nameKey)}
        </Text>
        <Text className="mt-0.5 text-xs text-muted" numberOfLines={2}>
          {t(dish.detailKey)}
        </Text>
        <Text className="mt-1 text-sm font-bold text-[#C2410C]">{formatMoney(dish.price)}</Text>
      </View>
      {qty > 0 ? (
        <Qty qty={qty} onChange={onChange} />
      ) : (
        <Pressable
          onPress={() => onChange(1)}
          accessibilityRole="button"
          className={`h-10 w-10 items-center justify-center rounded-full active:opacity-90 ${night ? "bg-[#FF8A00]" : "bg-[#121212]"}`}
        >
          <Ionicons name="add" size={22} color={night ? "#171717" : "#FFFFFF"} />
        </Pressable>
      )}
    </View>
  );
}

function Qty({ qty, onChange }: { qty: number; onChange: (next: number) => void }) {
  const night = useNight();
  const mark = night ? "#FFB067" : "#C2410C";
  return (
    <View className={`flex-row items-center rounded-full px-1 py-1 ${night ? "border border-[#5C3A24] bg-[#3A2A1C]" : "bg-[#FFF7ED]"}`}>
      <Pressable onPress={() => onChange(qty - 1)} accessibilityRole="button" className="h-8 w-8 items-center justify-center">
        <Ionicons name="remove" size={16} color={mark} />
      </Pressable>
      <Text className={`min-w-[18px] text-center text-sm font-bold ${night ? "text-[#F4F6FB]" : "text-[#171717]"}`}>{qty}</Text>
      <Pressable onPress={() => onChange(qty + 1)} accessibilityRole="button" className="h-8 w-8 items-center justify-center">
        <Ionicons name="add" size={16} color={mark} />
      </Pressable>
    </View>
  );
}

const FOOD_DONE = new Set<FoodTicket["status"]>(["rejected", "sent", "cancelled"]);

function foodInHistory(ticket: FoodTicket, now = Date.now()): boolean {
  const finished = ticket.status === "ready" || FOOD_DONE.has(ticket.status);
  if (!finished) return false;
  const stamp = ticket.status === "ready" ? ticket.at : (ticket.closedAt ?? ticket.at);
  return stamp < tashkentDayStart(now);
}

export function FoodOrders({ onBack }: { onBack?: () => void }) {
  const t = useT();
  const [section, setSection] = useState<"active" | "history">("active");
  useHardwareBack(() => {
    if (section === "history") {
      setSection("active");
      return true;
    }
    if (!onBack) return false;
    onBack();
    return true;
  });
  return (
    <Screen>
      <View className="px-4 pt-3">
        <Text className="text-xl font-bold text-ink">{t("food.mine")}</Text>
        <View className="mt-3 flex-row">
          <Pressable
            onPress={() => setSection("active")}
            accessibilityRole="button"
            accessibilityState={{ selected: section === "active" }}
            className={`mr-2 flex-1 items-center rounded-2xl py-3 ${section === "active" ? "bg-[#C2410C]" : "bg-card"}`}
          >
            <Text className={`text-sm font-bold ${section === "active" ? "text-white" : "text-ink"}`}>{t("tab.active")}</Text>
          </Pressable>
          <Pressable
            onPress={() => setSection("history")}
            accessibilityRole="button"
            accessibilityState={{ selected: section === "history" }}
            className={`flex-1 items-center rounded-2xl py-3 ${section === "history" ? "bg-[#C2410C]" : "bg-card"}`}
          >
            <Text className={`text-sm font-bold ${section === "history" ? "text-white" : "text-ink"}`}>{t("tab.history")}</Text>
          </Pressable>
        </View>
        <FoodMine token={getSessionToken()} section={section} showEmpty />
      </View>
    </Screen>
  );
}

export function FoodMine({
  token,
  section = "active",
  title,
  showEmpty = false,
  onCount,
  onClose,
  onExpired,
}: {
  token: string;
  section?: "active" | "history";
  title?: string;
  showEmpty?: boolean;
  onCount?: (count: number) => void;
  onClose?: () => void;
  onExpired?: () => void;
}) {
  const t = useT();
  const night = useNight();
  const [rows, setRows] = useState<FoodTicket[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [drop, setDrop] = useState("");
  const [lines, setLines] = useState<{ name: string; qty: number }[]>([]);

  const expiredRef = useRef(onExpired);
  expiredRef.current = onExpired;

  const load = useCallback(async () => {
    try {
      setRows(await api.listMyFood(token));
      setError(null);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : t("fail.generic");
      if (message.includes("Telefon tasdiqlanmagan")) expiredRef.current?.();
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [t, token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(ticket: FoodTicket) {
    setBusy(ticket.id);
    setError(null);
    try {
      await api.updateMyFood(token, ticket.id, {
        dropoff: drop,
        handoff: ticket.handoff,
        lines,
      });
      setEditId(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(null);
    }
  }

  async function cancel(id: string) {
    setBusy(id);
    setError(null);
    try {
      await api.cancelMyFood(token, id);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(null);
    }
  }

  const shown = rows.filter((ticket) => (section === "history" ? foodInHistory(ticket) : !foodInHistory(ticket)));
  useEffect(() => {
    if (!loading) onCount?.(shown.length);
  }, [loading, onCount, shown.length]);
  if (!loading && shown.length === 0 && !showEmpty) return null;

  return (
    <View className="mt-3 rounded-3xl bg-card px-4 py-4">
      <View className="flex-row items-center">
        <Text className="flex-1 text-base font-bold text-ink">{title ?? t("food.mine")}</Text>
        {onClose ? (
          <Pressable onPress={onClose} accessibilityRole="button">
            <Text className="text-sm font-semibold text-brand">{t("food.back")}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
      {loading && shown.length === 0 ? (
        <View className="mt-4 items-center">
          <ActivityIndicator color="#C2410C" />
        </View>
      ) : null}
      {!loading && shown.length === 0 ? <Text className="mt-3 text-sm text-muted">{t("orders.none")}</Text> : null}
      {shown.map((ticket) => (
        <View key={ticket.id} className={`mt-3 rounded-2xl px-3 py-3 ${night ? "border border-[#3A3A3A] bg-[#2C2C2C]" : "bg-[#FFF7ED]"}`}>
          <Text className={`text-sm font-bold ${night ? "text-[#F4F6FB]" : "text-[#171717]"}`}>{ticket.placeName}</Text>
          <Text className={`mt-1 text-xs font-bold ${night ? "text-[#FF7A40]" : "text-[#C2410C]"}`}>{t(`food.status_${ticket.status}`)}</Text>
          {(editId === ticket.id ? lines : ticket.lines).map((line) => (
            <View key={`${ticket.id}-${line.name}`} className="mt-2 flex-row items-center">
              <Text className={`flex-1 text-sm ${night ? "text-[#F4F6FB]" : "text-[#171717]"}`}>{line.name}</Text>
              {editId === ticket.id ? (
                <View className="flex-row items-center">
                  <Pressable
                    onPress={() => setLines((prev) => prev.map((item) => (item.name === line.name ? { ...item, qty: Math.max(1, item.qty - 1) } : item)))}
                    accessibilityRole="button"
                    className="h-8 w-8 items-center justify-center"
                  >
                    <Text className="text-lg font-bold text-[#C2410C]">-</Text>
                  </Pressable>
                  <Text className={`text-sm font-bold ${night ? "text-[#F4F6FB]" : "text-[#171717]"}`}>{line.qty}</Text>
                  <Pressable
                    onPress={() => setLines((prev) => prev.map((item) => (item.name === line.name ? { ...item, qty: Math.min(20, item.qty + 1) } : item)))}
                    accessibilityRole="button"
                    className="h-8 w-8 items-center justify-center"
                  >
                    <Text className="text-lg font-bold text-[#C2410C]">+</Text>
                  </Pressable>
                </View>
              ) : (
                <Text className={`text-sm font-semibold ${night ? "text-[#F4F6FB]" : "text-[#171717]"}`}>{line.qty}</Text>
              )}
            </View>
          ))}
          {editId === ticket.id && ticket.handoff === "courier" ? (
            <TextInput
              value={drop}
              onChangeText={setDrop}
              placeholder={t("food.drop")}
              placeholderTextColor="#98A2B3"
              className="mt-2 rounded-2xl bg-card px-3 py-2 text-sm text-ink"
            />
          ) : (
            <>
              <Text className={`mt-2 text-sm ${night ? "text-[#C8C8C8]" : "text-[#667085]"}`}>{ticket.handoff === "pickup" ? t("food.pickup_self") : ticket.dropoff}</Text>
              <Text className={`mt-1 text-sm font-semibold ${night ? "text-[#F4F6FB]" : "text-[#171717]"}`}>{ticket.pay === "card" ? t("food.pay_card") : t("food.pay_cash")}</Text>
            </>
          )}
          {ticket.status === "new" ? (
            <View className="mt-3 flex-row">
              {editId === ticket.id ? (
                <Pressable onPress={() => void save(ticket)} disabled={busy === ticket.id} accessibilityRole="button" className="mr-2 flex-1 items-center rounded-2xl bg-[#C2410C] py-3">
                  <Text className="text-sm font-bold text-white">{t("trip.save")}</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    setEditId(ticket.id);
                    setDrop(ticket.dropoff);
                    setLines(ticket.lines.map((line) => ({ name: line.name, qty: line.qty })));
                  }}
                  accessibilityRole="button"
                  className="mr-2 flex-1 items-center rounded-2xl bg-[#1290F9] py-3"
                >
                  <Text className="text-sm font-bold text-white">{t("trip.edit")}</Text>
                </Pressable>
              )}
              <Pressable onPress={() => void cancel(ticket.id)} disabled={busy === ticket.id} accessibilityRole="button" className={`flex-1 items-center rounded-2xl py-3 ${night ? "bg-[#3A3A3A]" : "bg-[#121212]"}`}>
                <Text className="text-sm font-bold text-white">{t("food.cancel")}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function KitchenPanel({ userId, onSent }: { userId: string; onSent: () => void }) {
  const t = useT();
  const [desks, setDesks] = useState<KitchenDesk[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDesks(await api.listKitchen(userId));
    } catch {
      setDesks([]);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);
  useActivePoll(() => void load(), 15000);

  async function act(ticketId: string, work: () => Promise<unknown>, sentCourier = false) {
    setBusy(ticketId);
    setError(null);
    try {
      await work();
      await load();
      if (sentCourier) onSent();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(null);
    }
  }

  if (desks.length === 0) return null;

  return (
    <View className="mt-4">
      {desks.map((desk) => {
        const fresh = desk.tickets.filter((ticket) => ticket.status !== "rejected" && ticket.status !== "sent" && ticket.status !== "cancelled");
        return (
          <View key={desk.placeId} className="mb-3 overflow-hidden rounded-3xl border border-[#FED7AA] bg-[#FFF7ED]">
            <View className="flex-row items-center px-4 pt-4">
              <View className="h-9 w-9 items-center justify-center rounded-full bg-[#C2410C]">
                <Ionicons name="restaurant" size={18} color="#FFFFFF" />
              </View>
              <View className="ml-3 flex-1">
                <Text className="text-base font-bold text-ink" numberOfLines={1}>
                  {desk.placeName}
                </Text>
                <Text className="text-xs text-[#C2410C]">{t("food.kitchen")}</Text>
              </View>
            </View>
            {fresh.length === 0 ? (
              <Text className="px-4 py-4 text-sm text-muted">{t("food.kitchen_empty")}</Text>
            ) : (
              fresh.map((ticket) => (
                <View key={ticket.id} className="mx-3 mb-3 mt-3 rounded-2xl bg-card px-4 py-3">
                  {ticket.lines.map((line) => (
                    <Text key={`${ticket.id}-${line.name}`} className="text-sm font-semibold text-ink">
                      {line.qty} × {line.name}
                    </Text>
                  ))}
                  <Text className="mt-2 text-sm font-bold text-[#C2410C]">{formatMoney(ticket.foodTotal)}</Text>
                  <Text className="mt-2 text-sm text-ink">{ticket.customerName}</Text>
                  <Text className="text-sm text-muted">{ticket.customerPhone}</Text>
                  <Text className="mt-1 text-sm text-ink">
                    {ticket.handoff === "pickup" ? t("food.pickup_self") : ticket.dropoff}
                  </Text>
                  <Text className="mt-1 text-sm font-semibold text-ink">{ticket.pay === "card" ? t("food.pay_card") : t("food.pay_cash")}</Text>
                  <Text className="mt-2 text-xs font-bold text-[#C2410C]">{t(`food.status_${ticket.status}`)}</Text>
                  {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
                  {ticket.status === "new" ? (
                    <Pressable
                      onPress={() => void act(ticket.id, () => api.setKitchenStatus(userId, ticket.id, "accepted"))}
                      disabled={busy === ticket.id}
                      accessibilityRole="button"
                      className="mt-3 items-center rounded-full bg-[#C2410C] py-3 active:opacity-90"
                    >
                      <Text className="text-sm font-bold text-white">{t("food.accept")}</Text>
                    </Pressable>
                  ) : null}
                  {ticket.status === "accepted" ? (
                    <Pressable
                      onPress={() => void act(ticket.id, () => api.setKitchenStatus(userId, ticket.id, "preparing"))}
                      disabled={busy === ticket.id}
                      accessibilityRole="button"
                      className="mt-3 items-center rounded-full bg-[#C2410C] py-3 active:opacity-90"
                    >
                      <Text className="text-sm font-bold text-white">{t("food.preparing")}</Text>
                    </Pressable>
                  ) : null}
                  {ticket.status === "preparing" ? (
                    <Pressable
                      onPress={() => void act(ticket.id, () => api.setKitchenStatus(userId, ticket.id, "ready"))}
                      disabled={busy === ticket.id}
                      accessibilityRole="button"
                      className="mt-3 items-center rounded-full bg-[#121212] py-3 active:opacity-90"
                    >
                      <Text className="text-sm font-bold text-white">{t("food.ready")}</Text>
                    </Pressable>
                  ) : null}
                  {ticket.status === "ready" && ticket.handoff !== "pickup" ? (
                    <Pressable
                      onPress={() => void act(ticket.id, () => api.sendKitchenToCourier(userId, ticket.id), true)}
                      disabled={busy === ticket.id}
                      accessibilityRole="button"
                      className="mt-3 items-center rounded-full bg-[#C2410C] py-3 active:opacity-90"
                    >
                      <Text className="text-sm font-bold text-white">{busy === ticket.id ? "..." : t("food.to_courier")}</Text>
                    </Pressable>
                  ) : null}
                  {ticket.status === "ready" && ticket.handoff === "pickup" ? (
                    <Text className="mt-3 text-sm font-semibold text-ink">{t("food.ready_pickup")}</Text>
                  ) : null}
                </View>
              ))
            )}
          </View>
        );
      })}
    </View>
  );
}
