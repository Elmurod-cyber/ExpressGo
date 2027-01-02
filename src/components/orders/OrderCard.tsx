import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../../context/Session";
import { formatMoney } from "../../services/money";
import { useNight } from "../../services/theme";
import type { FoodTicket } from "../../types";
import { OrderStatusStepper } from "./OrderStatusStepper";
import {
  foodBadgeKey,
  foodCancelReason,
  foodOrderCode,
  foodOrderWhen,
  isPickupOrder,
} from "./foodOrderView";

const PREVIEW_LINES = 3;

export function OrderCard({
  ticket,
  history = false,
  compact = false,
  onDetails,
  onReorder,
}: {
  ticket: FoodTicket;
  history?: boolean;
  compact?: boolean;
  onDetails?: () => void;
  onReorder?: () => void;
}) {
  const t = useT();
  const night = useNight();
  const failed = ticket.status === "cancelled" || ticket.status === "rejected";
  const pickup = isPickupOrder(ticket);
  const reason = foodCancelReason(ticket);
  const readyHint = pickup && ticket.status === "ready" && !history;
  const extra = Math.max(0, ticket.lines.length - PREVIEW_LINES);
  const lines = compact ? ticket.lines.slice(0, 2) : ticket.lines.slice(0, PREVIEW_LINES);
  const badge = badgeTone(ticket.status, night);
  const card = night
    ? failed
      ? "border border-[#5C2B2B] bg-[#2A1C1C]"
      : "border border-[#3A3A3A] bg-[#242424]"
    : failed
      ? "border border-[#FECACA] bg-[#FEF2F2]"
      : "bg-card";

  return (
    <View
      className={`rounded-2xl px-4 py-4 ${card}`}
      style={
        night
          ? undefined
          : {
              shadowColor: "#101828",
              shadowOpacity: 0.08,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 8 },
              elevation: 3,
            }
      }
    >
      <View className="flex-row items-start">
        <View className="min-w-0 flex-1 pr-3">
          <Text className="text-base font-bold text-ink" numberOfLines={1}>
            {ticket.placeName}
          </Text>
          <Text className="mt-1 text-xs font-semibold text-muted">
            {t("food.order_meta", { code: foodOrderCode(ticket.id), when: foodOrderWhen(ticket.at, history) })}
          </Text>
        </View>
        <View className={`rounded-full px-2.5 py-1 ${badge.wrap}`}>
          <Text className={`text-[11px] font-extrabold ${badge.text}`}>{t(foodBadgeKey(ticket))}</Text>
        </View>
      </View>

      {failed && reason ? (
        <View className={`mt-3 rounded-xl px-3 py-2 ${night ? "bg-[#3A2222]" : "bg-white"}`}>
          <Text className={`text-xs font-bold ${night ? "text-[#FCA5A5]" : "text-[#B42318]"}`}>{t("food.cancel_reason")}</Text>
          <Text className={`mt-1 text-sm ${night ? "text-[#FECACA]" : "text-[#7A271A]"}`}>{reason}</Text>
        </View>
      ) : compact ? null : (
        <OrderStatusStepper ticket={ticket} history={history} />
      )}

      <View className="mt-3">
        {lines.map((line) => (
          <View key={`${ticket.id}-${line.name}`} className="mt-1.5 flex-row items-center">
            <Text className="min-w-0 flex-1 text-sm text-ink" numberOfLines={1}>
              {line.qty}× {line.name}
            </Text>
            <Text className="ml-2 text-sm font-semibold text-ink">{formatMoney(line.price * line.qty)}</Text>
          </View>
        ))}
        {extra > 0 && !compact ? (
          <Text className="mt-1 text-xs font-semibold text-muted">{t("food.more_items", { n: extra })}</Text>
        ) : null}
      </View>

      <View className={`mt-3 rounded-xl px-3 py-2 ${night ? "bg-[#2C2C2C]" : "bg-[#F8FAFC]"}`}>
        <View className="flex-row items-center justify-between">
          <Text className="text-xs text-muted">{t("food.take_way")}</Text>
          <Text className="text-xs font-bold text-ink">{pickup ? t("food.pickup_self") : t("food.courier_go")}</Text>
        </View>
        <View className="mt-1 flex-row items-center justify-between">
          <Text className="text-xs text-muted">{t("food.pay_way")}</Text>
          <Text className="text-xs font-bold text-ink">{ticket.pay === "card" ? t("food.pay_card") : t("food.pay_cash")}</Text>
        </View>
        <View className="mt-2 flex-row items-center justify-between">
          <Text className="text-sm font-bold text-ink">{t("food.total")}</Text>
          <Text className="text-base font-extrabold text-[#C2410C]">{formatMoney(ticket.foodTotal)}</Text>
        </View>
      </View>

      {readyHint ? (
        <View className={`mt-3 flex-row items-center rounded-xl px-3 py-2 ${night ? "bg-[#14301F]" : "bg-[#ECFDF3]"}`}>
          <Ionicons name="checkmark-circle" size={18} color="#12B76A" />
          <Text className={`ml-2 flex-1 text-sm font-semibold ${night ? "text-[#A6F4C5]" : "text-[#067647]"}`}>
            {t("food.pickup_ready_hint")}
          </Text>
        </View>
      ) : null}

      {compact ? null : history ? (
        onReorder ? (
          <Pressable
            onPress={onReorder}
            accessibilityRole="button"
            className="mt-3 items-center rounded-2xl bg-[#C2410C] py-3.5 active:opacity-90"
          >
            <Text className="text-sm font-bold text-white">{t("food.reorder")}</Text>
          </Pressable>
        ) : null
      ) : onDetails ? (
        <Pressable
          onPress={onDetails}
          accessibilityRole="button"
          className="mt-3 items-center rounded-2xl bg-[#C2410C] py-3.5 active:opacity-90"
        >
          <Text className="text-sm font-bold text-white">{t("food.details")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function badgeTone(status: FoodTicket["status"], night: boolean): { wrap: string; text: string } {
  if (status === "cancelled" || status === "rejected") {
    return night ? { wrap: "bg-[#3A2222]", text: "text-[#FCA5A5]" } : { wrap: "bg-[#FEE4E2]", text: "text-[#B42318]" };
  }
  if (status === "ready") {
    return night ? { wrap: "bg-[#14301F]", text: "text-[#A6F4C5]" } : { wrap: "bg-[#DCFAE6]", text: "text-[#067647]" };
  }
  if (status === "sent") {
    return night ? { wrap: "bg-[#102A56]", text: "text-[#B2DDFF]" } : { wrap: "bg-[#EFF8FF]", text: "text-[#175CD3]" };
  }
  if (status === "preparing" || status === "accepted") {
    return night ? { wrap: "bg-[#3A2A1C]", text: "text-[#FFB067]" } : { wrap: "bg-[#FFF6ED]", text: "text-[#C2410C]" };
  }
  return night ? { wrap: "bg-[#1D2939]", text: "text-[#D0D5DD]" } : { wrap: "bg-[#F2F4F7]", text: "text-[#344054]" };
}
