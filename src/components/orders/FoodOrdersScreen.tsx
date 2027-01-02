import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../../context/Session";
import { useActivePoll } from "../../hooks/useActivePoll";
import { useHardwareBack } from "../../hooks/useHardwareBack";
import { api } from "../../services/api";
import { getSessionToken } from "../../services/sessionToken";
import { useNight } from "../../services/theme";
import type { FoodTicket } from "../../types";
import { DayHeadBar, DayScreen } from "../DayPlaceWash";
import { EmptyOrdersState } from "./EmptyOrdersState";
import { FoodOrderDetail } from "./FoodOrderDetail";
import { OrderCard } from "./OrderCard";
import { foodInHistory } from "./foodOrderView";

export function FoodOrders({
  onBack,
  onBrowse,
  onReorder,
}: {
  onBack?: () => void;
  onBrowse?: () => void;
  onReorder?: (ticket: FoodTicket) => void;
}) {
  const t = useT();
  const night = useNight();
  const token = getSessionToken();
  const [section, setSection] = useState<"active" | "history">("active");
  const [rows, setRows] = useState<FoodTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const expiredRef = useRef(false);

  const load = useCallback(async () => {
    try {
      setRows(await api.listMyFood(token));
      setError(null);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : t("fail.generic");
      if (message.includes("Telefon tasdiqlanmagan")) expiredRef.current = true;
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [t, token]);

  useEffect(() => {
    void load();
  }, [load]);
  useActivePoll(() => void load(), 15000);

  const shown = useMemo(
    () => rows.filter((ticket) => (section === "history" ? foodInHistory(ticket) : !foodInHistory(ticket))),
    [rows, section],
  );
  const opened = openedId ? shown.find((ticket) => ticket.id === openedId) ?? rows.find((ticket) => ticket.id === openedId) ?? null : null;

  useHardwareBack(() => {
    if (opened) {
      setOpenedId(null);
      return true;
    }
    if (section === "history") {
      setSection("active");
      return true;
    }
    if (!onBack) return false;
    onBack();
    return true;
  });

  function browse() {
    if (onBrowse) onBrowse();
    else onBack?.();
  }

  if (opened) {
    return (
      <DayScreen place="food" scroll={false}>
        <FoodOrderDetail
          ticket={opened}
          token={token}
          history={section === "history" || foodInHistory(opened)}
          onBack={() => setOpenedId(null)}
          onChanged={() => void load()}
          onReorder={onReorder ? () => onReorder(opened) : undefined}
        />
      </DayScreen>
    );
  }

  return (
    <DayScreen place="food" scroll={false}>
      <View className="flex-1">
        <View className="px-4 pt-3">
          <DayHeadBar className="flex-row items-center">
            <Pressable onPress={() => onBack?.()} accessibilityRole="button" accessibilityLabel={t("food.back")} className="h-10 w-10 items-center justify-center">
              <Ionicons name="chevron-back" size={22} color="#155EEF" />
            </Pressable>
            <Text className="flex-1 text-center text-lg font-bold text-ink" numberOfLines={1}>
              {t("food.mine")}
            </Text>
            <View className="h-10 w-10" />
          </DayHeadBar>
          <View className={`mt-3 flex-row rounded-2xl p-1 ${night ? "bg-[#2C2C2C]" : "bg-card"}`}>
            {(["active", "history"] as const).map((item) => {
              const on = section === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setSection(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  className={`flex-1 items-center rounded-xl py-3 ${on ? "bg-[#C2410C]" : ""}`}
                >
                  <Text className={`text-sm font-bold ${on ? "text-white" : "text-ink"}`} numberOfLines={1}>
                    {item === "active" ? t("food.orders_active") : t("food.orders_history")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {error ? <Text className="mt-3 text-sm text-red-600">{error}</Text> : null}
        </View>
        {loading && shown.length === 0 ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#C2410C" />
          </View>
        ) : shown.length === 0 ? (
          <EmptyOrdersState section={section} onBrowse={onBrowse || onBack ? browse : undefined} />
        ) : (
          <FlatList
            className="flex-1"
            data={shown}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 }}
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={() => <View className="h-3" />}
            renderItem={({ item }) => (
              <OrderCard
                ticket={item}
                history={section === "history"}
                onDetails={() => setOpenedId(item.id)}
                onReorder={onReorder ? () => onReorder(item) : undefined}
              />
            )}
          />
        )}
      </View>
    </DayScreen>
  );
}
