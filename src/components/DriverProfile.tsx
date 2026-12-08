import { Image, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "../context/Session";
import { formatMoney } from "../services/money";
import { formatUzPhone } from "../services/phoneMask";
import { formatDay, subscriptionView, type PassSnapshot } from "../services/subscriptionView";
import { palette, useInk, useMuted } from "../services/theme";
import { TOPUP_PAY } from "../server/rules";
import type { PartnerProfile } from "../services/partner";
import type { TripCard } from "../types";
import { DeleteAccountButton } from "./DeleteAccountButton";
import { LogoutButton } from "./LogoutButton";
import { RoleSwitcher } from "./RoleSwitcher";

export function DriverProfile({
  partner,
  pass,
  passReady,
  pending,
  trips,
  busy,
  onClose,
  onOpenPhoto,
  onRenew,
}: {
  partner: PartnerProfile;
  pass: PassSnapshot | null;
  passReady: boolean;
  pending: boolean;
  trips: TripCard[];
  busy: boolean;
  onClose: () => void;
  onOpenPhoto: () => void;
  onRenew: () => void;
}) {
  const { t } = useSession();
  const ink = useInk();
  const muted = useMuted();
  const waiting = Boolean(pass?.payPending) || pending;
  const view = subscriptionView(pass, Date.now(), waiting);
  const statusKey = !passReady
    ? "profile.sub_loading"
      : waiting && !view.confirmed
      ? "profile.sub_pending"
      : !pass
        ? "profile.sub_unknown"
        : view.tone === "active"
          ? "profile.sub_active"
          : view.tone === "expiring"
            ? "profile.sub_expiring"
            : "profile.sub_expired";
  const statusColor = statusKey === "profile.sub_expired" ? palette.danger : statusKey === "profile.sub_expiring" ? palette.orange : ink;

  return (
    <View>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} className="mb-3 flex-row items-center self-start py-1">
        <Ionicons name="chevron-back" size={22} color={ink} />
        <Text className="text-base font-bold text-ink">{t("nav.profile")}</Text>
      </Pressable>

      <Pressable onPress={onOpenPhoto} accessibilityRole="button" accessibilityLabel={t("profile.details")} className="flex-row items-center rounded-2xl border border-line bg-card px-4 py-4">
        {partner.avatar ? (
          <Image source={{ uri: partner.avatar }} style={{ width: 56, height: 56, borderRadius: 28 }} />
        ) : (
          <View className="h-14 w-14 items-center justify-center rounded-full bg-canvas">
            <Ionicons name="person" size={26} color={muted} />
          </View>
        )}
        <View className="ml-3 min-w-0 flex-1">
          <Text className="text-lg font-bold text-ink" numberOfLines={2}>
            {partner.name ? partner.name.toLocaleUpperCase("uz-UZ") : t("partner.name_title")}
          </Text>
          {partner.phone ? <Text className="mt-0.5 text-sm text-muted">{formatUzPhone(partner.phone)}</Text> : null}
          <View className="mt-1.5 flex-row items-center">
            <View className="mr-1.5 h-2 w-2 rounded-full" style={{ backgroundColor: palette.success }} />
            <Text className="text-xs font-semibold text-muted">{t("profile.status_on")}</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={muted} />
      </Pressable>

      <Text className="mb-2 mt-5 text-sm font-bold text-ink">{t("profile.section_sub")}</Text>
      <View className="rounded-2xl bg-card px-4 py-4">
        <Text className="text-base font-bold text-ink">{t("driver.plan")}</Text>
        {view.price > 0 ? <Text className="mt-1 text-sm text-muted">{formatMoney(view.price)} · {t("profile.sub_month")}</Text> : null}
        {view.confirmed ? (
          <View className="mt-4">
            <Text className="text-4xl font-bold text-ink">{view.remaining}</Text>
            <Text className="text-sm text-muted">{t("profile.sub_days_label")}</Text>
            <View className="mt-3 h-2 overflow-hidden rounded-full bg-line">
              <View className="h-2 rounded-full bg-brand" style={{ width: `${Math.round(view.progress * 100)}%`, minWidth: 6 }} />
            </View>
          </View>
        ) : null}
        <Text className="mt-3 text-sm font-semibold" style={{ color: statusColor }}>
          {t(statusKey)}
        </Text>
        {view.confirmed && view.until ? <Text className="mt-1 text-xs text-muted">{t("profile.sub_until", { date: formatDay(view.until) })}</Text> : null}
        <Pressable
          onPress={onRenew}
          disabled={busy || waiting}
          accessibilityRole="button"
          className="mt-4 items-center rounded-2xl bg-brand py-3.5 active:opacity-90"
          style={busy || waiting ? { opacity: 0.7 } : undefined}
        >
          <Text className="text-center text-base font-bold text-white">
            {busy ? t("auth.wait") : waiting ? t("profile.sub_pending") : t("profile.sub_renew")}
          </Text>
        </Pressable>
        {waiting ? <Text className="mt-3 text-xs text-muted">{t("profile.sub_pay_wait")}</Text> : <Text className="mt-3 text-xs text-muted">{t("profile.sub_pay_hint", { money: formatMoney(pass?.price ?? 0) })}</Text>}
        <Text className="mt-1 text-xs text-muted">{pass?.payCard ?? TOPUP_PAY.card}</Text>
        <Text className="text-xs text-muted">{pass?.payPhone ?? TOPUP_PAY.phone}</Text>
      </View>

      <Text className="mb-2 mt-5 text-sm font-bold text-ink">{t("profile.section_ads")}</Text>
      {trips.length === 0 ? (
        <View className="flex-row items-center rounded-2xl bg-card px-4 py-4">
          <Ionicons name="megaphone-outline" size={22} color={muted} />
          <View className="ml-3 min-w-0 flex-1">
            <Text className="text-sm font-bold text-ink">{t("profile.ads_empty")}</Text>
            <Text className="mt-1 text-xs leading-4 text-muted">{t("profile.ads_empty_hint")}</Text>
          </View>
        </View>
      ) : (
        trips.map((trip) => (
          <View key={trip.id} className="mb-2 rounded-2xl bg-card px-4 py-3">
            <View className="flex-row items-start">
              <Text className="min-w-0 flex-1 text-base font-bold text-ink" numberOfLines={2}>
                {trip.from} → {trip.to}
              </Text>
              <Text className="ml-2 text-xs font-semibold text-brand">{t("profile.ad_active")}</Text>
            </View>
            <Text className="mt-1 text-sm text-muted" numberOfLines={2}>
              {trip.whenLabel} · {t("driver.seats")} {trip.seats} · {trip.price > 0 ? formatMoney(trip.price) : t("driver.deal")}
            </Text>
            <Text className="mt-1 text-xs text-muted">{formatDay(trip.at)}</Text>
          </View>
        ))
      )}

      <RoleSwitcher />

      <Text className="mb-2 mt-5 text-sm font-bold text-ink">{t("profile.section_account")}</Text>
      <View className="rounded-2xl bg-card px-4 py-2">
        <LogoutButton />
        {partner.phone ? <DeleteAccountButton phone={partner.phone} /> : null}
      </View>
    </View>
  );
}
