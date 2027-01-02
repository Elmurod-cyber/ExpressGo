import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../../context/Session";
import { api } from "../../services/api";
import { formatMoney } from "../../services/money";
import { useNight } from "../../services/theme";
import type { FoodTicket } from "../../types";
import { DayHeadBar } from "../DayPlaceWash";
import { OrderStatusStepper } from "./OrderStatusStepper";
import { foodBadgeKey, foodCancelReason, foodOrderCode, foodOrderWhen, isPickupOrder } from "./foodOrderView";

export function FoodOrderDetail({
  ticket,
  token,
  history = false,
  onBack,
  onChanged,
  onReorder,
}: {
  ticket: FoodTicket;
  token: string;
  history?: boolean;
  onBack: () => void;
  onChanged: () => void;
  onReorder?: () => void;
}) {
  const t = useT();
  const night = useNight();
  const pickup = isPickupOrder(ticket);
  const failed = ticket.status === "cancelled" || ticket.status === "rejected";
  const reason = foodCancelReason(ticket);
  const canEdit = ticket.status === "new";
  const [edit, setEdit] = useState(false);
  const [drop, setDrop] = useState(ticket.dropoff);
  const [lines, setLines] = useState(ticket.lines.map((line) => ({ ...line })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = edit ? lines : ticket.lines;
  const total = shown.reduce((sum, line) => sum + line.qty * line.price, 0);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.updateMyFood(token, ticket.id, {
        dropoff: drop,
        handoff: ticket.handoff,
        lines: lines.map((line) => ({ name: line.name, qty: line.qty })),
      });
      setEdit(false);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await api.cancelMyFood(token, ticket.id);
      onChanged();
      onBack();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="flex-1">
      <View className="px-4 pt-3">
        <DayHeadBar className="flex-row items-center">
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("food.back")} className="h-10 w-10 items-center justify-center">
            <Ionicons name="chevron-back" size={22} color="#155EEF" />
          </Pressable>
          <Text className="flex-1 text-center text-lg font-bold text-ink" numberOfLines={1}>
            {t("food.details")}
          </Text>
          <View className="h-10 w-10" />
        </DayHeadBar>
      </View>
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
        <View className="px-4 pt-4">
          <View className={`rounded-2xl px-4 py-4 ${night ? "border border-[#3A3A3A] bg-[#242424]" : "bg-card"}`}>
            <Text className="text-lg font-bold text-ink">{ticket.placeName}</Text>
            <Text className="mt-1 text-xs font-semibold text-muted">
              {t("food.order_meta", { code: foodOrderCode(ticket.id), when: foodOrderWhen(ticket.at, history) })}
            </Text>
            <Text className="mt-2 text-sm font-extrabold text-[#C2410C]">{t(foodBadgeKey(ticket))}</Text>
            {failed && reason ? (
              <View className={`mt-3 rounded-xl px-3 py-2 ${night ? "bg-[#3A2222]" : "bg-[#FEF2F2]"}`}>
                <Text className={`text-xs font-bold ${night ? "text-[#FCA5A5]" : "text-[#B42318]"}`}>{t("food.cancel_reason")}</Text>
                <Text className={`mt-1 text-sm ${night ? "text-[#FECACA]" : "text-[#7A271A]"}`}>{reason}</Text>
              </View>
            ) : (
              <OrderStatusStepper ticket={ticket} history={history} />
            )}
            {pickup && ticket.status === "ready" && !history ? (
              <Text className="mt-3 text-sm font-semibold text-[#067647]">{t("food.pickup_ready_hint")}</Text>
            ) : null}
          </View>

          <View className={`mt-3 rounded-2xl px-4 py-4 ${night ? "border border-[#3A3A3A] bg-[#242424]" : "bg-card"}`}>
            {shown.map((line) => (
              <View key={`${ticket.id}-${line.name}`} className="mt-2 flex-row items-center">
                <Text className="min-w-0 flex-1 text-sm text-ink">
                  {line.qty}× {line.name}
                </Text>
                <Text className="mx-2 text-xs font-bold text-[#C2410C]">{formatMoney(line.price * line.qty)}</Text>
                {edit ? (
                  <View className="flex-row items-center">
                    <Pressable
                      onPress={() => setLines((prev) => prev.map((item) => (item.name === line.name ? { ...item, qty: Math.max(1, item.qty - 1) } : item)))}
                      accessibilityRole="button"
                      className="h-8 w-8 items-center justify-center"
                    >
                      <Text className="text-lg font-bold text-[#C2410C]">-</Text>
                    </Pressable>
                    <Text className="text-sm font-bold text-ink">{line.qty}</Text>
                    <Pressable
                      onPress={() => setLines((prev) => prev.map((item) => (item.name === line.name ? { ...item, qty: Math.min(20, item.qty + 1) } : item)))}
                      accessibilityRole="button"
                      className="h-8 w-8 items-center justify-center"
                    >
                      <Text className="text-lg font-bold text-[#C2410C]">+</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
            <View className="mt-3 flex-row items-center justify-between">
              <Text className="text-sm font-bold text-ink">{t("food.total")}</Text>
              <Text className="text-base font-extrabold text-[#C2410C]">{formatMoney(total)}</Text>
            </View>
          </View>

          <View className={`mt-3 rounded-2xl px-4 py-4 ${night ? "border border-[#3A3A3A] bg-[#242424]" : "bg-card"}`}>
            <Text className="text-xs text-muted">{t("food.take_way")}</Text>
            <Text className="mt-1 text-sm font-bold text-ink">{pickup ? t("food.pickup_self") : t("food.courier_go")}</Text>
            {edit && !pickup ? (
              <TextInput
                value={drop}
                onChangeText={setDrop}
                placeholder={t("food.drop")}
                placeholderTextColor="#98A2B3"
                className="mt-3 rounded-2xl bg-canvas px-3 py-2 text-sm text-ink"
              />
            ) : (
              <Text className="mt-2 text-sm text-muted">{pickup ? ticket.pickup : ticket.dropoff}</Text>
            )}
            <Text className="mt-3 text-xs text-muted">{t("food.pay_way")}</Text>
            <Text className="mt-1 text-sm font-bold text-ink">{ticket.pay === "card" ? t("food.pay_card") : t("food.pay_cash")}</Text>
          </View>

          {error ? <Text className="mt-3 text-sm text-red-600">{error}</Text> : null}

          {canEdit ? (
            <View className="mt-4 flex-row">
              {edit ? (
                <Pressable onPress={() => void save()} disabled={busy} accessibilityRole="button" className="mr-2 flex-1 items-center rounded-2xl bg-[#C2410C] py-3.5">
                  <Text className="text-sm font-bold text-white">{t("trip.save")}</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    setDrop(ticket.dropoff);
                    setLines(ticket.lines.map((line) => ({ ...line })));
                    setEdit(true);
                  }}
                  accessibilityRole="button"
                  className="mr-2 flex-1 items-center rounded-2xl bg-[#1290F9] py-3.5"
                >
                  <Text className="text-sm font-bold text-white">{t("trip.edit")}</Text>
                </Pressable>
              )}
              <Pressable onPress={() => void cancel()} disabled={busy} accessibilityRole="button" className={`flex-1 items-center rounded-2xl py-3.5 ${night ? "bg-[#3A3A3A]" : "bg-[#121212]"}`}>
                <Text className="text-sm font-bold text-white">{t("food.cancel")}</Text>
              </Pressable>
            </View>
          ) : null}

          {history && onReorder ? (
            <Pressable onPress={onReorder} accessibilityRole="button" className="mt-4 items-center rounded-2xl bg-[#C2410C] py-3.5 active:opacity-90">
              <Text className="text-sm font-bold text-white">{t("food.reorder")}</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
