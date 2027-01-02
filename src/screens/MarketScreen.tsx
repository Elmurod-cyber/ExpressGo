import { useCallback, useEffect, useMemo, useState } from "react";
import { useDebounced } from "../hooks/useDebounced";
import { foldSearch, rankMatches } from "../services/uzbekAddress";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DayHeadBar, DayScreen } from "../components/DayPlaceWash";
import { Field } from "../components/Field";
import { MarketHeader } from "../components/MarketHeader";
import { MarketProductCard } from "../components/MarketProductCard";
import { MarketQty } from "../components/MarketQty";
import { useArea } from "../context/Area";
import { useSession, useT } from "../context/Session";
import {
  canCancelMarketOrder,
  cartCount,
  cancelMarketOrder,
  listMarketOrders,
  loadMarketCatalog,
  placeMarketOrder,
  quoteMarket,
  readMarketCart,
  saveMarketCart,
  slotStillOpen,
  type MarketCart,
  type MarketCatalog,
} from "../services/market";
import { formatMoney } from "../services/money";
import { editUzPhone, formatUzPhone } from "../services/phoneMask";
import { tashkentDayStart } from "../services/tashkentDay";
import { useNight } from "../services/theme";
import { useHardwareBack } from "../hooks/useHardwareBack";
import { RegisterScreen } from "./RegisterScreen";
import type { MarketCategoryId, MarketOrder } from "../types";

type Page = "shop" | "cart" | "checkout" | "done";
type CatFilter = "all" | MarketCategoryId;

export function MarketScreen({
  onBack,
  mineOnly = false,
  startProductId = null,
}: {
  onBack: () => void;
  mineOnly?: boolean;
  startProductId?: string | null;
}) {
  const t = useT();
  const night = useNight();
  const area = useArea();
  const { account } = useSession();
  const [page, setPage] = useState<Page>("shop");
  const [catalog, setCatalog] = useState<MarketCatalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [items, setItems] = useState<MarketCart>({});
  const [ready, setReady] = useState(false);
  const [find, setFind] = useState("");
  const [cat, setCat] = useState<CatFilter>("all");
  const [focusId, setFocusId] = useState<string | null>(startProductId);
  const [askLogin, setAskLogin] = useState(false);
  const [placed, setPlaced] = useState<MarketOrder | null>(null);

  useEffect(() => {
    let stop = false;
    void (async () => {
      try {
        const next = await loadMarketCatalog();
        if (!stop) {
          setCatalog(next);
          setLoadError(null);
        }
      } catch (caught) {
        if (!stop) setLoadError(caught instanceof Error ? caught.message : t("fail.generic"));
      }
    })();
    void readMarketCart().then((saved) => {
      if (stop) return;
      setItems(saved);
      setReady(true);
    });
    return () => {
      stop = true;
    };
  }, [t]);

  useEffect(() => {
    if (!ready) return;
    void saveMarketCart(items);
  }, [items, ready]);

  useEffect(() => {
    if (!focusId) return;
    const timer = setTimeout(() => setFocusId(null), 4000);
    return () => clearTimeout(timer);
  }, [focusId]);

  function setQty(id: string, next: number) {
    setItems((prev) => {
      const copy = { ...prev };
      if (next <= 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }

  const products = catalog?.products ?? [];
  const config = catalog?.config;
  const quote = config ? quoteMarket(items, products, config) : null;
  const count = cartCount(items);
  const openCart = () => setPage(count > 0 ? "cart" : "shop");
  const shopCart = page === "shop" && count > 0 && quote;
  const dockCart = Boolean(account) && shopCart;
  const guestCart = !account && shopCart;

  function goBack() {
    if (mineOnly) {
      onBack();
      return;
    }
    if (askLogin && !account) {
      setAskLogin(false);
      return;
    }
    if (placed && page === "done") {
      setPlaced(null);
      setPage("shop");
      return;
    }
    if (page === "checkout") {
      setPage("cart");
      return;
    }
    if (page === "cart") {
      setPage("shop");
      return;
    }
    onBack();
  }

  useHardwareBack(() => {
    goBack();
    return true;
  });

  if (mineOnly) {
    return <MarketOrders onBack={onBack} />;
  }
  if (askLogin && !account) {
    return <RegisterScreen role="sender" onBack={() => setAskLogin(false)} />;
  }
  if (placed && page === "done") {
    return (
      <PlacedCard
        order={placed}
        onShop={() => {
          setPlaced(null);
          setPage("shop");
        }}
        onBack={onBack}
      />
    );
  }

  const headerBack = goBack;

  return (
    <DayScreen
      place="market"
      compact
      footer={
        dockCart && quote ? (
          <CartStrip count={count} total={formatMoney(quote.goodsTotal)} onPress={() => setPage("cart")} docked />
        ) : null
      }
    >
      <View className="px-4 pb-5 pt-2">
        <MarketHeader title={t("city.tile_market")} onBack={headerBack} cartCount={count} onCart={openCart} />
        {guestCart && quote ? <CartStrip count={count} total={formatMoney(quote.goodsTotal)} onPress={() => setPage("cart")} /> : null}
        {page === "shop" ? (
          <ShopPane
            catalog={catalog}
            loadError={loadError}
            items={items}
            find={find}
            cat={cat}
            focusId={focusId}
            quote={quote}
            onFind={setFind}
            onCat={setCat}
            onQty={setQty}
            onAddress={area.openPicker}
            addressLabel={area.place ? t("area.here", { name: area.place.name, region: area.place.region }) : t("area.pick")}
          />
        ) : null}
        {page === "cart" && quote ? (
          <CartPane
            catalog={catalog}
            items={items}
            quote={quote}
            onQty={setQty}
            onShop={() => setPage("shop")}
            onCheckout={() => {
              if (!account) {
                setAskLogin(true);
                return;
              }
              setPage("checkout");
            }}
          />
        ) : null}
        {page === "checkout" && catalog && quote ? (
          <CheckoutPane
            catalog={catalog}
            items={items}
            quote={quote}
            night={night}
            defaultAddress={account?.saved.home?.label || (area.place ? `${area.place.name}, ${area.place.region}` : "")}
            defaultPhone={account?.phone ?? ""}
            onQty={setQty}
            onPlaced={(order) => {
              setItems({});
              setPlaced(order);
              setPage("done");
            }}
            onNeedLogin={() => setAskLogin(true)}
          />
        ) : null}
      </View>
    </DayScreen>
  );
}

function ShopPane({
  catalog,
  loadError,
  items,
  find,
  cat,
  focusId,
  quote,
  onFind,
  onCat,
  onQty,
  onAddress,
  addressLabel,
}: {
  catalog: MarketCatalog | null;
  loadError: string | null;
  items: MarketCart;
  find: string;
  cat: CatFilter;
  focusId: string | null;
  quote: ReturnType<typeof quoteMarket> | null;
  onFind: (value: string) => void;
  onCat: (value: CatFilter) => void;
  onQty: (id: string, next: number) => void;
  onAddress: () => void;
  addressLabel: string;
}) {
  const t = useT();
  const night = useNight();
  const delayedFind = useDebounced(find, 160);
  const needle = foldSearch(delayedFind);
  const shown = useMemo(() => {
    if (!catalog) return [];
    const rows = catalog.products
      .filter((product) => cat === "all" || product.categoryId === cat)
      .map((product) => {
        const fields = [t(product.nameKey), ...product.search];
        const hay = foldSearch(fields.join(" "));
        const score = needle.length < 2 ? 1 : rankMatches(delayedFind, fields) + (hay.includes(needle) ? 50 : 0);
        return { product, score };
      })
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score);
    return rows.map((row) => row.product);
  }, [catalog, cat, delayedFind, needle, t]);
  const selected = catalog?.categories.find((item) => item.id === cat) ?? null;

  return (
    <>
      <Pressable
        onPress={onAddress}
        accessibilityRole="button"
        className={`mt-2.5 flex-row items-center rounded-2xl px-2.5 py-2 ${night ? "bg-[#1A2E24]" : "bg-white"}`}
      >
        <View className="h-8 w-8 items-center justify-center rounded-full bg-[#059669]">
          <Ionicons name="location" size={15} color="#FFFFFF" />
        </View>
        <View className="ml-2.5 min-w-0 flex-1">
          <Text className="text-[11px] font-semibold text-muted">{t("market.deliver_to")}</Text>
          <Text className="mt-px text-[13px] font-semibold text-ink" numberOfLines={1}>
            {addressLabel}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color="#98A2B3" />
      </Pressable>
      <View className={`mt-2 flex-row items-center rounded-2xl px-3 ${night ? "border border-[#14532D] bg-[#1A2E24]" : "border border-[#D1FAE5] bg-white"}`}>
        <Ionicons name="search" size={16} color="#059669" />
        <TextInput
          value={find}
          onChangeText={onFind}
          placeholder={t("market.search")}
          placeholderTextColor="#98A2B3"
          returnKeyType="search"
          accessibilityRole="search"
          className="ml-2 h-9 flex-1 bg-transparent text-sm text-ink"
          style={{ padding: 0 }}
        />
        {find.trim() ? (
          <Pressable onPress={() => onFind("")} accessibilityRole="button" accessibilityLabel={t("cancel")} className="h-8 w-8 items-center justify-center">
            <Ionicons name="close" size={16} color="#98A2B3" />
          </Pressable>
        ) : null}
      </View>
      {catalog ? <FreeDeliveryNote min={catalog.config.freeDeliveryMin} quote={quote} /> : null}

      <View className="mt-2.5 overflow-hidden rounded-2xl bg-[#065F46]">
        <View className="absolute -right-6 -top-8 h-24 w-24 rounded-full bg-[#047857]" />
        <View className="absolute -bottom-10 right-8 h-20 w-20 rounded-full bg-[#059669]/40" />
        <View className="flex-row items-center px-3.5 py-2.5">
          <View className="min-w-0 flex-1 pr-2">
            <Text className="text-[10px] font-semibold uppercase tracking-wide text-[#6EE7B7]">{t("city.tile_market")}</Text>
            <Text className="mt-0.5 text-[14px] font-bold leading-5 text-white" numberOfLines={2}>
              {t("market.banner_title")}
            </Text>
            <Text className="mt-0.5 text-[11px] leading-4 text-white/75" numberOfLines={2}>
              {t("market.banner_body")}
            </Text>
          </View>
          <View className="ml-1 flex-row items-center">
            {(catalog?.products ?? []).slice(0, 3).map((product, index) => (
              <Image
                key={product.id}
                source={product.image}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  marginLeft: index === 0 ? 0 : -8,
                  borderWidth: 2,
                  borderColor: "#065F46",
                }}
                resizeMode="cover"
              />
            ))}
          </View>
        </View>
      </View>

      <ScrollView
        horizontal
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -16, marginTop: 12, flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: "center" }}
      >
        <Chip label={t("build.all")} selected={cat === "all"} onPress={() => onCat("all")} />
        {(catalog?.categories ?? []).map((item) => (
          <Chip key={item.id} label={t(item.nameKey)} selected={cat === item.id} onPress={() => onCat(item.id)} />
        ))}
      </ScrollView>

      {loadError ? <Text className="mt-4 text-sm text-red-600">{loadError}</Text> : null}
      {!catalog && !loadError ? (
        <View className="mt-8 items-center">
          <ActivityIndicator color="#059669" />
        </View>
      ) : null}
      {selected?.comingSoon ? (
        <View className="mt-4 items-center rounded-3xl bg-card px-5 py-8">
          <Ionicons name="leaf-outline" size={28} color="#059669" />
          <Text className="mt-3 text-center text-base font-semibold text-ink">{t("market.other_soon")}</Text>
          <Text className="mt-1 text-center text-sm text-muted">{t("market.soon")}</Text>
        </View>
      ) : catalog && shown.length === 0 ? (
        <View className="mt-4 items-center rounded-3xl bg-card px-5 py-8">
          <Text className="text-center text-base font-semibold text-ink">{t("market.search_empty")}</Text>
        </View>
      ) : (
        shown.map((product) => (
          <MarketProductCard key={product.id} product={product} qty={items[product.id] ?? 0} marked={focusId === product.id} onChange={(next) => onQty(product.id, next)} />
        ))
      )}
    </>
  );
}

function CartPane({
  catalog,
  items,
  quote,
  onQty,
  onShop,
  onCheckout,
}: {
  catalog: MarketCatalog | null;
  items: MarketCart;
  quote: ReturnType<typeof quoteMarket>;
  onQty: (id: string, next: number) => void;
  onShop: () => void;
  onCheckout: () => void;
}) {
  const t = useT();
  const lines = (catalog?.products ?? []).filter((product) => (items[product.id] ?? 0) > 0);
  if (lines.length === 0) {
    return (
      <View className="mt-6 items-center rounded-3xl bg-card px-5 py-10">
        <Ionicons name="basket-outline" size={36} color="#059669" />
        <Text className="mt-3 text-center text-base font-semibold text-ink">{t("market.empty")}</Text>
        <Text className="mt-2 text-center text-sm leading-5 text-muted">{t("market.empty_hint")}</Text>
        <Pressable onPress={onShop} accessibilityRole="button" className="mt-5 items-center rounded-full bg-[#FF8A00] px-6 py-3 active:opacity-90">
          <Text className="text-sm font-bold text-[#171717]">{t("market.shop")}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View className="mt-3 rounded-3xl bg-canvas px-4 py-4">
      <Text className="text-base font-bold text-ink">{t("market.cart")}</Text>
      {lines.map((product) => {
        const qty = items[product.id] ?? 0;
        return (
          <View key={product.id} className="mt-3 flex-row items-center rounded-3xl bg-card p-3">
            <Image source={product.image} style={{ width: 64, height: 64, borderRadius: 16 }} resizeMode="cover" />
            <View className="ml-3 min-w-0 flex-1">
              <Text className="text-base font-bold text-ink">{t(product.nameKey)}</Text>
              <Text className="mt-0.5 text-xs text-muted">
                {formatMoney(product.price)} / {t(product.unit === "kg" ? "market.kg" : "market.piece")}
              </Text>
              <Text className="mt-1 text-sm font-bold text-[#C2410C]">{formatMoney(product.price * qty)}</Text>
            </View>
            <MarketQty qty={qty} onChange={(next) => onQty(product.id, next)} />
          </View>
        );
      })}
      <Totals quote={quote} />
      <Pressable onPress={onCheckout} accessibilityRole="button" className="mt-4 items-center rounded-2xl bg-[#FF8A00] py-4 active:opacity-90">
        <Text className="text-base font-bold text-[#171717]">{t("market.checkout")}</Text>
      </Pressable>
    </View>
  );
}

function CheckoutPane({
  catalog,
  items,
  quote,
  night,
  defaultAddress,
  defaultPhone,
  onQty,
  onNeedLogin,
  onPlaced,
}: {
  catalog: MarketCatalog;
  items: MarketCart;
  quote: ReturnType<typeof quoteMarket>;
  night: boolean;
  defaultAddress: string;
  defaultPhone: string;
  onQty: (id: string, next: number) => void;
  onNeedLogin: () => void;
  onPlaced: (order: MarketOrder) => void;
}) {
  const t = useT();
  const { account } = useSession();
  const [address, setAddress] = useState(defaultAddress);
  const [phone, setPhone] = useState(defaultPhone ? formatUzPhone(defaultPhone) : formatUzPhone(""));
  const [note, setNote] = useState("");
  const [slot, setSlot] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lines = catalog.products.filter((product) => (items[product.id] ?? 0) > 0);
  const openSlots = catalog.config.slots.filter((item) => slotStillOpen(item));

  async function submit() {
    if (!account) {
      onNeedLogin();
      return;
    }
    if (lines.length === 0) {
      setError(t("market.need_cart"));
      return;
    }
    if (address.trim().length < 2) {
      setError(t("market.need_address"));
      return;
    }
    if (phone.replace(/\D/g, "").length < 12) {
      setError(t("market.need_phone"));
      return;
    }
    if (!slot) {
      setError(t("market.need_slot"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const order = await placeMarketOrder({
        userId: account.id,
        address,
        phone,
        note,
        slot,
        items,
      });
      onPlaced(order);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="mt-3 rounded-3xl bg-canvas px-4 py-4">
      <Text className="text-base font-bold text-ink">{t("market.checkout")}</Text>
      <View className="mt-3">
        <Field label={t("market.address")} value={address} onChangeText={setAddress} placeholder={t("market.address_ph")} />
        <Field
          label={t("market.phone")}
          value={phone}
          onChangeText={(next) => setPhone(editUzPhone(next, phone))}
          placeholder="+998"
          keyboardType="phone-pad"
        />
        <Field label={t("market.note")} value={note} onChangeText={setNote} placeholder={t("market.note_ph")} />
      </View>
      <Text className="mb-2 text-sm font-medium text-ink">{t("market.slot")}</Text>
      <View className="flex-row flex-wrap" style={{ gap: 8 }}>
        {openSlots.length === 0 ? <Text className="text-sm text-muted">{t("market.slot_today")}</Text> : null}
        {openSlots.map((item) => {
          const on = item === slot;
          return (
            <Pressable
              key={item}
              onPress={() => setSlot(item)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              className={`rounded-full px-3 py-2 ${on ? "bg-[#FF8A00]" : night ? "bg-[#3A3A3A]" : "bg-slate-100"}`}
            >
              <Text className={`text-sm font-semibold ${on ? "text-[#171717]" : "text-ink"}`}>{item}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text className="mt-5 text-sm font-semibold text-ink">{t("market.goods")}</Text>
      {lines.map((product) => {
        const qty = items[product.id] ?? 0;
        return (
          <View key={product.id} className="mt-2 flex-row items-center">
            <Text className="min-w-0 flex-1 text-sm font-semibold text-ink" numberOfLines={1}>
              {t(product.nameKey)} · {qty} {t(product.unit === "kg" ? "market.kg" : "market.piece")}
            </Text>
            <Text className="mx-2 text-xs font-bold text-[#C2410C]">{formatMoney(product.price * qty)}</Text>
            <MarketQty qty={qty} onChange={(next) => onQty(product.id, next)} />
          </View>
        );
      })}
      <Totals quote={quote} />
      <Text className="mt-3 text-xs leading-4 text-muted">{t("market.pay_later")}</Text>
      {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
      <Pressable
        onPress={() => void submit()}
        disabled={busy || lines.length === 0}
        accessibilityRole="button"
        className={`mt-4 items-center rounded-2xl py-4 ${busy || lines.length === 0 ? "bg-slate-200" : "bg-[#FF8A00] active:opacity-90"}`}
      >
        <Text className={`text-base font-bold ${busy || lines.length === 0 ? "text-slate-500" : "text-[#171717]"}`}>
          {busy ? t("market.placing") : t("market.place")}
        </Text>
      </Pressable>
    </View>
  );
}

function Totals({ quote }: { quote: ReturnType<typeof quoteMarket> }) {
  const t = useT();
  return (
    <View className="mt-4 rounded-3xl bg-card px-4 py-4">
      <Row label={t("market.goods")} value={formatMoney(quote.goodsTotal)} />
      <Row
        label={t("market.delivery")}
        value={quote.free || quote.goodsTotal === 0 ? t("market.delivery_free") : formatMoney(quote.deliveryFee)}
      />
      <View className="mt-3 flex-row items-center justify-between border-t border-line pt-3">
        <Text className="text-base font-bold text-ink">{t("market.total")}</Text>
        <Text className="text-lg font-extrabold text-[#C2410C]">{formatMoney(quote.total)}</Text>
      </View>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="mt-1 flex-row items-center justify-between">
      <Text className="text-sm text-muted">{label}</Text>
      <Text className="text-sm font-semibold text-ink">{value}</Text>
    </View>
  );
}

function CartStrip({
  count,
  total,
  onPress,
  docked = false,
}: {
  count: number;
  total: string;
  onPress: () => void;
  docked?: boolean;
}) {
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`${docked ? "mx-4 mb-3" : "mt-3"} flex-row items-center rounded-2xl bg-[#047857] px-4 py-3.5 active:opacity-90`}
    >
      <Ionicons name="cart" size={18} color="#FFFFFF" />
      <Text className="ml-2 flex-1 text-sm font-bold text-white">
        {t("market.cart")} · {count}
      </Text>
      <Text className="text-sm font-bold text-white">{total}</Text>
    </Pressable>
  );
}

function FreeDeliveryNote({ min, quote }: { min: number; quote: ReturnType<typeof quoteMarket> | null }) {
  const t = useT();
  const night = useNight();
  const spent = quote?.goodsTotal ?? 0;
  const ratio = min <= 0 ? 1 : Math.min(1, spent / min);
  const reached = spent >= min;
  const label =
    spent <= 0
      ? t("market.free_note", { money: formatMoney(min) })
      : reached
        ? t("market.free_congrats")
        : t("market.free_left", { money: formatMoney(quote?.remaining ?? Math.max(0, min - spent)) });
  return (
    <View className={`mt-2 rounded-2xl px-3 py-2 ${night ? "bg-[#1A2E24]" : "bg-[#ECFDF5]"}`}>
      <Text className={`text-[12px] font-semibold ${night ? "text-[#6EE7B7]" : "text-[#047857]"}`}>{label}</Text>
      <View className={`mt-1.5 h-1 overflow-hidden rounded-full ${night ? "bg-[#14532D]" : "bg-[#A7F3D0]"}`}>
        <View style={{ width: `${Math.round(ratio * 100)}%`, height: "100%", backgroundColor: reached ? "#059669" : "#34D399" }} />
      </View>
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`shrink-0 rounded-full px-3.5 py-2 ${selected ? "bg-[#059669]" : "bg-[#374151]"}`}
    >
      <Text className="text-sm font-semibold text-white" numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function PlacedCard({
  order,
  onShop,
  onBack,
}: {
  order: MarketOrder;
  onShop: () => void;
  onBack: () => void;
}) {
  const t = useT();
  return (
    <DayScreen place="market" compact>
      <View className="px-4 pb-8 pt-3">
        <MarketHeader title={t("city.tile_market")} onBack={onBack} cartCount={0} onCart={() => undefined} />
        <View className="mt-6 items-center rounded-3xl bg-card px-5 py-8">
          <Ionicons name="checkmark-circle" size={42} color="#059669" />
          <Text className="mt-3 text-center text-lg font-bold text-ink">{t("market.placed")}</Text>
          <Text className="mt-2 text-center text-sm leading-5 text-muted">{t("market.placed_body")}</Text>
          <Text className="mt-3 text-sm font-bold text-[#059669]">{t(`market.status_${order.status}`)}</Text>
          <Text className="mt-4 text-xl font-extrabold text-[#C2410C]">{formatMoney(order.total)}</Text>
          <Text className="mt-2 text-center text-xs leading-4 text-muted">{t("market.pay_later")}</Text>
        </View>
        <Pressable onPress={onShop} accessibilityRole="button" className="mt-4 items-center rounded-2xl bg-[#FF8A00] py-4 active:opacity-90">
          <Text className="text-base font-bold text-[#171717]">{t("market.shop")}</Text>
        </Pressable>
      </View>
    </DayScreen>
  );
}

export function MarketOrders({ onBack }: { onBack?: () => void }) {
  const t = useT();
  const { account } = useSession();
  const night = useNight();
  useHardwareBack(() => {
    if (!onBack) return false;
    onBack();
    return true;
  }, Boolean(onBack));
  const [rows, setRows] = useState<MarketOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [section, setSection] = useState<"active" | "history">("active");

  const load = useCallback(async () => {
    if (!account) {
      setRows([]);
      setLoading(false);
      return;
    }
    try {
      setRows(await listMarketOrders(account.id));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setLoading(false);
    }
  }, [account, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = rows.filter((row) => (section === "history" ? marketInHistory(row) : !marketInHistory(row)));

  async function cancel(id: string) {
    if (!account) return;
    setBusy(id);
    try {
      await cancelMarketOrder(account.id, id);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <DayScreen place="market" compact>
      <View className="px-4 pb-8 pt-3">
        {onBack ? (
          <MarketHeader title={t("market.mine")} onBack={onBack} cartCount={0} onCart={() => undefined} />
        ) : (
          <DayHeadBar>
            <Text className="px-2 py-1 text-xl font-bold text-ink">{t("market.mine")}</Text>
          </DayHeadBar>
        )}
        <View className="mt-3 flex-row">
          <Pressable
            onPress={() => setSection("active")}
            accessibilityRole="button"
            className={`mr-2 flex-1 items-center rounded-2xl py-3 ${section === "active" ? "bg-[#059669]" : "bg-card"}`}
          >
            <Text className={`text-sm font-bold ${section === "active" ? "text-white" : "text-ink"}`}>{t("tab.active")}</Text>
          </Pressable>
          <Pressable
            onPress={() => setSection("history")}
            accessibilityRole="button"
            className={`flex-1 items-center rounded-2xl py-3 ${section === "history" ? "bg-[#059669]" : "bg-card"}`}
          >
            <Text className={`text-sm font-bold ${section === "history" ? "text-white" : "text-ink"}`}>{t("tab.history")}</Text>
          </Pressable>
        </View>
        {error ? <Text className="mt-3 text-sm text-red-600">{error}</Text> : null}
        {loading ? (
          <View className="mt-8 items-center">
            <ActivityIndicator color="#059669" />
          </View>
        ) : shown.length === 0 ? (
          <View className="mt-4 items-center rounded-3xl bg-card px-5 py-8">
            <Text className="text-center text-base font-semibold text-ink">{t("market.mine_empty")}</Text>
          </View>
        ) : (
          shown.map((order) => (
            <View key={order.id} className={`mt-3 rounded-3xl px-4 py-4 ${night ? "border border-[#3A3A3A] bg-[#2C2C2C]" : "bg-card"}`}>
              <View className="flex-row items-start justify-between">
                <Text className="flex-1 text-base font-bold text-ink">{formatMoney(order.total)}</Text>
                <Text className="text-xs font-bold text-[#059669]">{t(`market.status_${order.status}`)}</Text>
              </View>
              <Text className="mt-1 text-sm text-muted">{order.address}</Text>
              <Text className="mt-1 text-xs text-muted">{order.slot}</Text>
              {order.lines.map((line) => (
                <Text key={`${order.id}-${line.productId}`} className="mt-1 text-sm text-ink">
                  {t(line.name)} · {line.qty} {t(line.unit === "kg" ? "market.kg" : "market.piece")}
                </Text>
              ))}
              {canCancelMarketOrder(order.status) ? (
                <Pressable
                  onPress={() => void cancel(order.id)}
                  disabled={busy === order.id}
                  accessibilityRole="button"
                  className="mt-3 self-start"
                >
                  <Text className="text-sm font-semibold text-[#C2410C]">{busy === order.id ? t("auth.wait") : t("market.cancel")}</Text>
                </Pressable>
              ) : null}
            </View>
          ))
        )}
      </View>
    </DayScreen>
  );
}

export function MarketMine({ onCount }: { onCount?: (count: number) => void }) {
  const t = useT();
  const { account } = useSession();
  const [rows, setRows] = useState<MarketOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stop = false;
    if (!account) {
      setRows([]);
      setLoading(false);
      onCount?.(0);
      return;
    }
    void listMarketOrders(account.id)
      .then((next) => {
        if (stop) return;
        setRows(next);
        setLoading(false);
      })
      .catch(() => {
        if (stop) return;
        setRows([]);
        setLoading(false);
      });
    return () => {
      stop = true;
    };
  }, [account, onCount]);

  const live = rows.filter((row) => !marketInHistory(row));
  useEffect(() => {
    if (!loading) onCount?.(live.length);
  }, [live.length, loading, onCount]);
  if (!loading && live.length === 0) return null;

  return (
    <View className="mt-3 rounded-3xl bg-card px-4 py-4">
      <Text className="text-base font-bold text-ink">{t("city.tile_market")}</Text>
      {live.map((order) => (
        <Text key={order.id} className="mt-2 text-sm font-semibold text-ink">
          {formatMoney(order.total)} · {t(`market.status_${order.status}`)}
        </Text>
      ))}
    </View>
  );
}

function marketInHistory(order: MarketOrder, now = Date.now()): boolean {
  const done = order.status === "delivered" || order.status === "cancelled" || order.status === "unavailable";
  if (!done) return false;
  const stamp = order.closedAt ?? order.at;
  return stamp < tashkentDayStart(now);
}
