import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DayHeadBar, DayScreen } from "../components/DayPlaceWash";
import { useSession, useT } from "../context/Session";
import { CARE_MONTH, CARE_OFFERS, CARE_TIMES, CARE_WEEK, careDayKey, careUpcoming, type CareOffer } from "../data/careOffers";
import { bookCare, cancelCareBooking, readCareBookings, type CareBooking } from "../services/careBookings";
import { useNight } from "../services/theme";
import { useHardwareBack } from "../hooks/useHardwareBack";

export function CareScreen({ onBack, mineOnly = false, startOfferId = null }: { onBack: () => void; mineOnly?: boolean; startOfferId?: string | null }) {
  const t = useT();
  const night = useNight();
  const { locale } = useSession();
  const lang = locale === "ru" ? "ru" : "uz";
  const [rows, setRows] = useState<CareBooking[]>([]);
  const [offer, setOffer] = useState<CareOffer | null>(CARE_OFFERS.find((item) => item.id === startOfferId) ?? null);
  const days = careUpcoming();
  const [day, setDay] = useState(careDayKey(days[0]));
  const [time, setTime] = useState("");

  const load = useCallback(async () => {
    setRows(await readCareBookings());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useHardwareBack(() => {
    if (!mineOnly && offer) {
      setOffer(null);
      return true;
    }
    onBack();
    return true;
  });

  function labelDay(key: string) {
    const today = careDayKey(new Date());
    const tomorrow = careDayKey(days[1]);
    if (key === today) return t("care.today");
    if (key === tomorrow) return t("care.tomorrow");
    const [year, month, date] = key.split("-").map(Number);
    const when = new Date(year, month - 1, date, 12);
    return `${CARE_WEEK[lang][when.getDay()]}, ${date}-${CARE_MONTH[lang][month - 1]}`;
  }

  function passed(key: string, slot: string) {
    if (key !== careDayKey(new Date())) return false;
    const [hour, minute] = slot.split(":").map(Number);
    const now = new Date();
    return hour < now.getHours() || (hour === now.getHours() && minute <= now.getMinutes());
  }

  async function submit() {
    if (!offer || !time) return;
    await bookCare(offer.id, day, time);
    await load();
  }

  async function cancel(id: string) {
    await cancelCareBooking(id);
    await load();
  }

  const mine = rows.flatMap((row) => {
    const found = CARE_OFFERS.find((item) => item.id === row.offerId);
    return found ? [{ row, found }] : [];
  });
  const current = offer ? rows.find((row) => row.offerId === offer.id) : undefined;

  if (mineOnly) {
    return (
      <DayScreen place="care" compact>
        <View className="px-5 pb-8 pt-3">
          <Header title={t("city.tile_barber")} onBack={onBack} />
          {mine.length === 0 ? (
            <View className="mt-4 rounded-3xl bg-card px-5 py-8">
              <Text className="text-center text-base font-semibold text-ink">{t("care.mine_empty")}</Text>
            </View>
          ) : (
            mine.map(({ row, found }) => (
              <View key={row.id} className="mt-3 rounded-3xl bg-card px-4 py-4">
                <Text className="text-base font-bold text-ink">{found.name[lang]}</Text>
                <Text className="mt-1 text-sm text-muted">
                  {labelDay(row.day)}, {row.time}
                </Text>
                <Pressable onPress={() => void cancel(row.id)} accessibilityRole="button" className="mt-3 self-start">
                  <Text className="text-sm font-semibold text-[#C2410C]">{t("care.cancel")}</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      </DayScreen>
    );
  }

  if (!offer) {
    return (
      <DayScreen place="care" compact>
        <View className="px-5 pb-8 pt-3">
          <Header title={t("city.tile_barber")} onBack={onBack} />
          <Text className="mt-3 text-sm leading-5 text-muted">{t("care.note")}</Text>
          {CARE_OFFERS.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                setOffer(item);
                setTime("");
              }}
              accessibilityRole="button"
              className="mt-3 rounded-3xl bg-card px-4 py-4 active:opacity-90"
            >
              <View className="flex-row items-center">
                <View className={`h-12 w-12 items-center justify-center rounded-2xl ${night ? "bg-[#3A3A3A]" : "bg-[#EEF4FF]"}`}>
                  <Ionicons name={item.icon} size={24} color="#155EEF" />
                </View>
                <View className="ml-3 min-w-0 flex-1">
                  <View className="flex-row items-center">
                    <Text className="flex-1 text-base font-bold text-ink" numberOfLines={1}>
                      {item.name[lang]}
                    </Text>
                    <Text className="ml-2 rounded-full bg-[#FFF4E5] px-2 py-0.5 text-[11px] font-semibold text-[#C2410C]">{t("care.demo")}</Text>
                  </View>
                  <Text className="mt-1 text-sm text-muted">{item.line[lang]}</Text>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      </DayScreen>
    );
  }

  return (
    <DayScreen place="care" compact>
      <View className="px-5 pb-8 pt-3">
        <Header title={offer.name[lang]} onBack={() => setOffer(null)} />
        <Text className="mt-3 text-sm text-muted">{offer.line[lang]}</Text>
        <Text className="mt-5 text-sm font-semibold text-ink">{t("care.pick_day")}</Text>
        <View className="mt-2 flex-row flex-wrap" style={{ gap: 8 }}>
          {days.map((date) => {
            const key = careDayKey(date);
            const on = key === day;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  setDay(key);
                  setTime("");
                }}
                accessibilityRole="button"
                className={`rounded-full px-3 py-2 ${on ? "bg-[#FF8A00]" : night ? "bg-[#3A3A3A]" : "bg-slate-100"}`}
              >
                <Text className={`text-sm font-semibold ${on ? "text-[#171717]" : "text-ink"}`}>{labelDay(key)}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text className="mt-5 text-sm font-semibold text-ink">{t("care.pick_time")}</Text>
        <View className="mt-2 flex-row flex-wrap" style={{ gap: 8 }}>
          {CARE_TIMES.map((slot) => {
            const closed = passed(day, slot);
            const on = slot === time;
            return (
              <Pressable
                key={slot}
                disabled={closed}
                onPress={() => setTime(slot)}
                accessibilityRole="button"
                className={`rounded-full px-4 py-2 ${on ? "bg-[#FF8A00]" : night ? "bg-[#3A3A3A]" : "bg-slate-100"} ${closed ? "opacity-40" : ""}`}
              >
                <Text className={`text-sm font-semibold ${on ? "text-[#171717]" : "text-ink"}`}>{slot}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          disabled={!time}
          onPress={() => void submit()}
          accessibilityRole="button"
          className={`mt-6 items-center rounded-full bg-[#FF8A00] py-3.5 ${time ? "active:opacity-90" : "opacity-40"}`}
        >
          <Text className="text-base font-bold text-[#171717]">{t("care.submit")}</Text>
        </Pressable>
        {current ? (
          <View className="mt-4 rounded-3xl bg-card px-4 py-4">
            <Text className="text-base font-bold text-ink">{t("care.done")}</Text>
            <Text className="mt-1 text-sm text-muted">
              {labelDay(current.day)}, {current.time}
            </Text>
            <Pressable onPress={() => void cancel(current.id)} accessibilityRole="button" className="mt-3 self-start">
              <Text className="text-sm font-semibold text-[#C2410C]">{t("care.cancel")}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </DayScreen>
  );
}

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  const t = useT();
  return (
    <DayHeadBar className="flex-row items-center">
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("build.back")} className="h-10 w-10 items-center justify-center">
        <Ionicons name="chevron-back" size={22} color="#155EEF" />
      </Pressable>
      <Text className="flex-1 text-center text-lg font-bold text-ink" numberOfLines={1}>
        {title}
      </Text>
      <View className="h-10 w-10" />
    </DayHeadBar>
  );
}
