import { ImageBackground, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../context/Session";
import { BrandSheet } from "./BrandSheet";
import type { OrderStatus } from "../types";

const promoArt = require("../../assets/brand/promo-registon.jpg");

export type HomeActiveCard = {
  kind: "order" | "errand";
  id: string;
  orderNo: string;
  status: OrderStatus;
  pickup: string;
  dropoff: string;
  etaMin: number | null;
  primaryLabel: string | null;
  primaryDisabled: boolean;
};

export type HomeNextCard = {
  kind: "order" | "errand";
  id: string;
  orderNo: string;
  window: string;
  place: string;
};

export function CourierHomeDesk({
  firstName,
  online,
  unread,
  loading,
  active,
  next,
  todayCount,
  doneCount,
  income,
  busy,
  onBell,
  onOpenActive,
  onOpenNext,
  onSeeAll,
  onNavigator,
  onPrimary,
}: {
  firstName: string;
  online: boolean;
  unread: number;
  loading: boolean;
  active: HomeActiveCard | null;
  next: HomeNextCard | null;
  todayCount: number;
  doneCount: number;
  income: string;
  busy: boolean;
  onBell: () => void;
  onOpenActive: () => void;
  onOpenNext: () => void;
  onSeeAll: () => void;
  onNavigator: () => void;
  onPrimary: () => void;
}) {
  const t = useT();
  return (
    <View className="flex-1 px-4 pb-3 pt-2">
      <View className="flex-row items-center">
        <BrandSheet size={44} />
        <View className="ml-3 min-w-0 flex-1">
          <Text className="text-lg font-extrabold text-ink" numberOfLines={1}>
            {t("home.hi", { name: firstName })}
          </Text>
          <Text className="text-sm text-muted">{t("home.wish")}</Text>
        </View>
        <Pressable
          onPress={onBell}
          accessibilityRole="button"
          accessibilityLabel={t("inbox")}
          className="h-10 w-10 items-center justify-center rounded-full bg-card"
        >
          <Ionicons name="notifications-outline" size={22} color="#25282D" />
          {unread > 0 ? (
            <View className="absolute right-0.5 top-0.5 min-w-[16px] items-center rounded-full bg-[#DC4545] px-1">
              <Text className="text-[10px] font-bold text-white">{unread > 9 ? "9+" : String(unread)}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {loading && !active ? (
        <View className="mt-5 rounded-3xl bg-card px-5 py-8">
          <Text className="text-base font-semibold text-ink">{t("home.loading")}</Text>
        </View>
      ) : active ? (
        <View className="mt-5 rounded-3xl bg-card px-4 py-4">
          <Pressable onPress={onOpenActive} accessibilityRole="button">
          <View className="flex-row items-center">
            <View className="min-w-0 flex-1">
              <Text className="text-xs font-bold uppercase tracking-wide text-[#FF6A00]">{t("home.active")}</Text>
              <Text className="mt-0.5 text-sm font-semibold text-muted">{t("home.order_no", { n: active.orderNo })}</Text>
            </View>
            {active.etaMin != null ? (
              <View className="rounded-full bg-[#FFF1E6] px-3 py-1">
                <Text className="text-xs font-extrabold text-[#C2410C]">{t("home.eta", { n: active.etaMin })}</Text>
              </View>
            ) : null}
          </View>

          <View className="mt-4">
            <View className="flex-row">
              <View className="mr-3 w-6 items-center">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-[#D1E9FF]">
                  <Ionicons name="arrow-up" size={14} color="#1570EF" />
                </View>
                <View className="my-1 w-px flex-1 bg-[#D0D5DD]" style={{ minHeight: 18 }} />
              </View>
              <View className="min-w-0 flex-1 pb-3">
                <Text className="text-xs font-semibold text-muted">{t("home.pickup")}</Text>
                <Text className="mt-0.5 text-base font-bold text-ink">{active.pickup}</Text>
              </View>
            </View>
            <View className="flex-row">
              <View className="mr-3 w-6 items-center">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-[#D1FADF]">
                  <Ionicons name="location" size={14} color="#027A48" />
                </View>
              </View>
              <View className="min-w-0 flex-1">
                <Text className="text-xs font-semibold text-muted">{t("home.drop")}</Text>
                <Text className="mt-0.5 text-base font-bold text-ink">{active.dropoff}</Text>
              </View>
            </View>
          </View>
          </Pressable>

          <Pressable
            onPress={onNavigator}
            accessibilityRole="button"
            accessibilityLabel={t("home.nav")}
            className="mt-4 flex-row items-center justify-center rounded-2xl bg-[#FF6A00] py-3.5 active:opacity-90"
          >
            <Ionicons name="navigate" size={16} color="#FFFFFF" />
            <Text className="ml-2 text-sm font-extrabold text-white">{t("home.nav")}</Text>
          </Pressable>

          {active.primaryLabel ? (
            <Pressable
              onPress={onPrimary}
              disabled={busy || active.primaryDisabled}
              accessibilityRole="button"
              className={`mt-2 items-center rounded-2xl py-3.5 ${busy || active.primaryDisabled ? "bg-[#A6F4C5]" : "bg-[#16A36A] active:opacity-90"}`}
            >
              <Text className="text-base font-extrabold text-white">{active.primaryLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View className="mt-5 items-center justify-center rounded-3xl bg-card px-5 py-10">
          <Text className="text-center text-lg font-bold text-ink">{t("home.wait")}</Text>
          {online ? <Text className="mt-2 text-center text-sm text-muted">{t("home.wait_online")}</Text> : null}
        </View>
      )}

      <View className="mt-6 flex-row items-center justify-between">
        <Text className="text-base font-extrabold text-ink">{t("home.next")}</Text>
        <Pressable onPress={onSeeAll} accessibilityRole="button" hitSlop={8}>
          <Text className="text-sm font-bold text-[#FF6A00]">{t("home.see_all")} ›</Text>
        </Pressable>
      </View>
      {next ? (
        <Pressable onPress={onOpenNext} accessibilityRole="button" className="mt-3 flex-row items-center rounded-2xl bg-card px-4 py-3.5">
          <View className="h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF1E6]">
            <Ionicons name="time-outline" size={22} color="#FF6A00" />
          </View>
          <View className="ml-3 min-w-0 flex-1">
            <Text className="text-sm font-bold text-ink">{next.window}</Text>
            <Text className="mt-0.5 text-sm text-muted" numberOfLines={1}>
              {next.place}
            </Text>
          </View>
          <View className="rounded-full bg-[#F2F4F7] px-2.5 py-1">
            <Text className="text-xs font-bold text-[#667085]">#{next.orderNo}</Text>
          </View>
        </Pressable>
      ) : (
        <View className="mt-3 rounded-2xl bg-card px-4 py-4">
          <Text className="text-sm text-muted">{t("courier.empty")}</Text>
        </View>
      )}

      <View className="mt-4 flex-row">
        <StatCard
          label={t("home.stat_today")}
          value={String(todayCount)}
          icon="cube"
          iconColor="#B54708"
        />
        <View className="w-2" />
        <StatCard
          label={t("home.stat_done")}
          value={String(doneCount)}
          icon="checkmark-circle"
          iconColor="#16A36A"
        />
        <View className="w-2" />
        <StatCard
          label={t("home.stat_earn")}
          value={income}
          compact
          icon="wallet"
          iconColor="#FF6A00"
        />
      </View>

      <View className="min-h-3 flex-1" />

      <ImageBackground
        source={promoArt}
        accessibilityLabel={t("home.promo")}
        className="mt-4 overflow-hidden rounded-3xl"
        imageStyle={{ borderRadius: 24 }}
        resizeMode="cover"
        style={{ minHeight: 132 }}
      >
        <View className="max-w-[58%] justify-center px-4 py-4">
          <Text className="text-base font-extrabold text-white">{t("home.promo")}</Text>
          <Text className="mt-1 text-xs leading-4 text-white/85">{t("home.promo_sub")}</Text>
        </View>
      </ImageBackground>
    </View>
  );
}

function StatCard({
  label,
  value,
  compact,
  icon,
  iconColor,
}: {
  label: string;
  value: string;
  compact?: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
}) {
  return (
    <View className="min-w-0 flex-1 rounded-2xl bg-card px-3 py-3">
      <Ionicons name={icon} size={26} color={iconColor} />
      <Text className={`mt-2 font-extrabold text-ink ${compact ? "text-sm" : "text-lg"}`} numberOfLines={2}>
        {value}
      </Text>
      <Text className="mt-1 text-[11px] font-semibold leading-4 text-muted">{label}</Text>
    </View>
  );
}
