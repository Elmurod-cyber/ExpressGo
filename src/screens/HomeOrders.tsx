import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { FoodMine } from "../components/FoodBoard";
import { MarketMine } from "./MarketScreen";
import { Screen } from "../components/Screen";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { formatMoney } from "../services/money";
import { getSessionToken } from "../services/sessionToken";
import { tashkentDayStart } from "../services/tashkentDay";
import type { BuilderCard, SenderOrder, TripCard } from "../types";

export function HomeOrders() {
  const { account, t } = useSession();
  const token = getSessionToken();
  const [trips, setTrips] = useState<TripCard[]>([]);
  const [builders, setBuilders] = useState<BuilderCard[]>([]);
  const [orders, setOrders] = useState<SenderOrder[]>([]);
  const [ready, setReady] = useState(false);
  const [foodCount, setFoodCount] = useState(-1);
  const [marketCount, setMarketCount] = useState(-1);

  useEffect(() => {
    if (!account) return;
    let stop = false;
    const phone = account.phone;
    const name = account.name.trim().length >= 2 ? account.name : "Mijoz";
    void (async () => {
      const [delivery, jobs, tripAccount] = await Promise.all([
        api.listSenderOrders(account.id).catch(() => [] as SenderOrder[]),
        api.listMyBuilders(phone, "job", token).catch(() => [] as BuilderCard[]),
        api.registerTripAccount("rider", name, phone, null).catch(() => null),
      ]);
      const mine = tripAccount ? await api.listMyTrips(tripAccount.id).catch(() => [] as TripCard[]) : [];
      if (stop) return;
      setOrders(delivery);
      setBuilders(jobs.filter((row) => row.status === "active"));
      setTrips(mine);
      setReady(true);
    })();
    return () => {
      stop = true;
    };
  }, [account, token]);

  const today = tashkentDayStart();
  const live = orders.filter((order) => {
    if (order.status === "posted" || order.status === "accepted" || order.status === "picked_up") return true;
    if (order.status !== "delivered" && order.status !== "cancelled") return false;
    const at = order.deliveredAt ?? order.cancelledAt;
    return at != null && at >= today;
  });
  const empty = ready && foodCount === 0 && marketCount === 0 && trips.length === 0 && builders.length === 0 && live.length === 0;

  return (
    <Screen>
      <View className="px-4 pb-8 pt-4">
        <Text className="text-xl font-bold text-ink">{t("nav.jobs")}</Text>
        {empty ? <Text className="mt-4 text-base text-muted">{t("orders.none")}</Text> : null}
        <FoodMine token={token} title={t("city.tile_food")} onCount={setFoodCount} />
        <MarketMine onCount={setMarketCount} />
        {trips.length > 0 ? (
          <View className="mt-3 rounded-3xl bg-card px-4 py-4">
            <Text className="text-base font-bold text-ink">{t("city.tile_trip")}</Text>
            {trips.map((trip) => (
              <Text key={trip.id} className="mt-2 text-sm font-semibold text-ink">
                {trip.from} → {trip.to}
              </Text>
            ))}
          </View>
        ) : null}
        {builders.length > 0 ? (
          <View className="mt-3 rounded-3xl bg-card px-4 py-4">
            <Text className="text-base font-bold text-ink">{t("city.tile_builder")}</Text>
            {builders.map((card) => (
              <Text key={card.id} className="mt-2 text-sm font-semibold text-ink">
                {card.trade || card.name}
              </Text>
            ))}
          </View>
        ) : null}
        {live.length > 0 ? (
          <View className="mt-3 rounded-3xl bg-card px-4 py-4">
            <Text className="text-base font-bold text-ink">{t("city.tile_delivery")}</Text>
            {live.map((order) => (
              <Text key={order.id} className="mt-2 text-sm font-semibold text-ink">
                {order.pickup} → {order.dropoff}
                {order.deliveryFee > 0 ? ` · ${formatMoney(order.deliveryFee)}` : ""}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
