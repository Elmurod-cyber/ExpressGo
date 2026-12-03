import { useCallback, useEffect, useState } from "react";
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../components/Screen";
import { RoleSwitcher } from "../components/RoleSwitcher";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { formatMoney } from "../services/money";
import { formatUzPhone } from "../services/phoneMask";
import { pickAvatarPhoto } from "../services/photo";
import { PLACES, placeGroups, type Place } from "../server/places";
import { TOPUP_PAY } from "../server/rules";
import type { TripCard } from "../types";

const DRIVER_PLAN = 70_000;

const defaultFrom = PLACES.find((place) => place.id === "shahrixon") ?? PLACES[0];
const defaultTo = PLACES.find((place) => place.id === "toshkent") ?? PLACES[1];

export function DriverDesk() {
  const { partner, setPartner, t } = useSession();
  const [trips, setTrips] = useState<TripCard[]>([]);
  const [mine, setMine] = useState<TripCard[]>([]);
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [fromPlace, setFromPlace] = useState<Place>(defaultFrom);
  const [toPlace, setToPlace] = useState<Place>(defaultTo);
  const [picking, setPicking] = useState<"from" | "to" | null>(null);
  const [openRegion, setOpenRegion] = useState<string | null>(null);
  const [whenLabel, setWhenLabel] = useState("Bugun");
  const [seats, setSeats] = useState<number | null>(null);
  const [price, setPrice] = useState("");
  const [deal, setDeal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phones, setPhones] = useState<Record<string, string>>({});
  const [daysLeft, setDaysLeft] = useState(18);
  const [photoOpen, setPhotoOpen] = useState(false);

  const load = useCallback(async () => {
    if (!partner) return;
    let driverId = partner.driverId;
    if (!driverId || driverId === "demo-driver") {
      const card = await api.registerTripAccount("driver", partner.name, partner.phone);
      driverId = card.id;
      setPartner({ ...partner, driverId });
    }
    const rows = await api.listTrips({ mode: "route" });
    setTrips(rows.filter((trip) => trip.offer !== "driver" && corridor(trip)));
    try {
      setMine(await api.listMyTrips(driverId));
    } catch {
      const card = await api.registerTripAccount("driver", partner.name, partner.phone);
      if (card.id !== driverId) setPartner({ ...partner, driverId: card.id });
      setMine(await api.listMyTrips(card.id));
    }
  }, [partner, setPartner]);

  useEffect(() => {
    void load().catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    });
    const timer = setInterval(() => void load().catch(() => undefined), 8000);
    return () => clearInterval(timer);
  }, [load, t]);

  function choosePlace(place: Place) {
    if (picking === "from") {
      if (place.id === toPlace.id) setToPlace(fromPlace);
      setFromPlace(place);
    } else if (picking === "to") {
      if (place.id === fromPlace.id) setFromPlace(toPlace);
      setToPlace(place);
    }
    setPicking(null);
    setOpenRegion(null);
  }

  async function publish() {
    if (!partner || fromPlace.id === toPlace.id) return;
    if (seats == null) {
      setError(t("driver.seats_need"));
      return;
    }
    const from = fromPlace;
    const to = toPlace;
    const digits = price.replace(/\D/g, "");
    const amount = deal || digits.length === 0 ? 0 : Number(digits);
    setBusy(true);
    setError(null);
    try {
      let driverId = partner.driverId;
      if (!driverId) {
        const card = await api.registerTripAccount("driver", partner.name, partner.phone);
        driverId = card.id;
        setPartner({ ...partner, driverId });
      }
      await api.postTrip({
        name: partner.name,
        phone: partner.phone,
        accountId: driverId,
        from: from.name,
        to: to.name,
        fromLat: from.lat,
        fromLng: from.lng,
        toLat: to.lat,
        toLng: to.lng,
        whenLabel: whenLabel.trim(),
        seats,
        price: amount,
        note: "",
        vehicle: "mashina",
      });
      setPrice("");
      setSeats(null);
      setDeal(false);
      setOpen(false);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function renewPass() {
    if (!partner) return;
    const driverId = partner.driverId;
    if (!driverId) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.startTripPass(driverId);
      if (next.until) setDaysLeft(Math.max(0, Math.ceil((next.until - Date.now()) / 86_400_000)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function reveal(tripId: string) {
    if (!partner?.driverId) return;
    setError(null);
    try {
      let shown = await api.revealTripPhone(tripId, partner.driverId);
      if (!shown.ok) {
        await api.startTripPass(partner.driverId);
        shown = await api.revealTripPhone(tripId, partner.driverId);
      }
      if (shown.ok) setPhones((prev) => ({ ...prev, [tripId]: shown.phone }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    }
  }

  async function choosePhoto() {
    if (!partner) return;
    setError(null);
    try {
      const uri = await pickAvatarPhoto();
      if (!uri) return;
      setPartner({ ...partner, avatar: uri });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
      setPhotoOpen(false);
    }
  }

  return (
    <Screen>
      <View className="px-4 pb-8 pt-3">
        {profileOpen ? (
          <View className="rounded-3xl bg-white px-4 py-4">
            <View className="flex-row items-center">
              <Pressable
                onPress={() => setPhotoOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={partner?.avatar ? t("profile.photo_change") : t("profile.photo_add")}
              >
                {partner?.avatar ? (
                  <Image source={{ uri: partner.avatar }} style={{ width: 56, height: 56, borderRadius: 28 }} />
                ) : (
                  <View className="h-14 w-14 items-center justify-center rounded-full bg-canvas">
                    <Ionicons name="person" size={26} color="#667085" />
                  </View>
                )}
              </Pressable>
              <View className="ml-3 flex-1">
                <Text className="text-lg font-bold text-ink">{partner?.name?.toLocaleUpperCase("uz-UZ")}</Text>
                {partner?.phone ? <Text className="text-sm text-muted">{formatUzPhone(partner.phone)}</Text> : null}
              </View>
              <Pressable
                onPress={() => setProfileOpen(false)}
                accessibilityRole="button"
                accessibilityLabel={t("close")}
                className="h-10 w-10 items-center justify-center"
              >
                <Ionicons name="close" size={22} color="#171717" />
              </Pressable>
            </View>
            <View className="mt-3 flex-row">
              <Text className="flex-1 text-sm font-semibold text-[#12B76A]">{t("master.days", { n: daysLeft })}</Text>
              <Text className="text-sm font-semibold text-ink">{formatMoney(DRIVER_PLAN)}</Text>
            </View>
          </View>
        ) : (
          <View className="flex-row items-center">
            <View className="flex-1">
              <Text className="text-xl font-bold text-ink">{t("driver.section")}</Text>
              <Text className="text-sm font-bold text-ink">{partner?.name?.toLocaleUpperCase("uz-UZ")}</Text>
            </View>
            <Pressable
              onPress={() => setProfileOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t("nav.profile")}
              className="h-10 w-10 items-center justify-center rounded-full bg-white"
            >
              <Ionicons name="person-circle-outline" size={22} color="#171717" />
            </Pressable>
          </View>
        )}
        {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}

        {!profileOpen ? (
        <Pressable
          onPress={() => setOpen((value) => !value)}
          accessibilityRole="button"
          className="mt-4 items-center rounded-2xl bg-[#121212] px-4 py-4 active:opacity-90"
        >
          <Text className="text-center text-base font-bold text-white">{t("driver.post")}</Text>
        </Pressable>
        ) : null}

        {!profileOpen && open ? (
          <View className="mt-3 rounded-3xl bg-white px-4 py-4">
            <Text className="text-sm font-medium text-ink">{t("driver.direction")}</Text>
            <View className="mt-2 flex-row gap-2">
              <Pressable onPress={() => setPicking("from")} accessibilityRole="button" className="flex-1 rounded-2xl bg-canvas px-3 py-3">
                <Text className="text-xs text-muted">{t("driver.from")}</Text>
                <Text className="mt-1 text-sm font-bold text-ink">{fromPlace.name}</Text>
              </Pressable>
              <Pressable onPress={() => setPicking("to")} accessibilityRole="button" className="flex-1 rounded-2xl bg-canvas px-3 py-3">
                <Text className="text-xs text-muted">{t("driver.to")}</Text>
                <Text className="mt-1 text-sm font-bold text-ink">{toPlace.name}</Text>
              </Pressable>
            </View>
            <Label text={t("driver.when")} />
            <TextInput value={whenLabel} onChangeText={setWhenLabel} className="rounded-2xl border border-line bg-canvas px-3 py-3 text-base text-ink" />
            <Label text={t("driver.seats")} />
            <View className="flex-row gap-2">
              {[1, 2, 3, 4].map((count) => (
                <Choice key={count} label={String(count)} on={seats === count} onPress={() => setSeats(count)} />
              ))}
            </View>
            <Label text={t("driver.price")} />
            <View className="flex-row gap-2">
              <TextInput
                value={deal ? "" : price}
                onChangeText={(value) => {
                  setDeal(false);
                  setPrice(value.replace(/\D/g, "").slice(0, 7));
                }}
                placeholder={deal ? t("driver.deal") : ""}
                placeholderTextColor="#98A2B3"
                keyboardType="number-pad"
                className="flex-1 rounded-2xl border border-line bg-canvas px-3 py-3 text-base text-ink"
              />
              <Pressable
                onPress={() => {
                  setDeal(true);
                  setPrice("");
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: deal }}
                className={`items-center justify-center rounded-2xl px-3 ${deal ? "bg-[#121212]" : "bg-canvas"}`}
              >
                <Text className={`text-sm font-semibold ${deal ? "text-white" : "text-ink"}`}>{t("driver.deal")}</Text>
              </Pressable>
            </View>
            <Pressable
              onPress={() => void publish()}
              disabled={busy}
              accessibilityRole="button"
              className="mt-4 items-center rounded-2xl bg-[#12B76A] py-3.5"
            >
              <Text className="text-base font-bold text-white">{busy ? t("auth.wait") : t("driver.publish")}</Text>
            </Pressable>
          </View>
        ) : null}

        {profileOpen ? (
            <View className="mt-3 rounded-3xl bg-white px-4 py-4">
              <Text className="text-sm font-bold text-ink">{t("master.sub")}</Text>
              <Text className="mt-2 text-sm text-muted">
                {t("driver.plan")} ({formatMoney(DRIVER_PLAN)})
              </Text>
              <Text className="mt-2 text-xs text-muted">{TOPUP_PAY.card}</Text>
              <Text className="text-xs text-muted">{TOPUP_PAY.phone}</Text>
              <Pressable
                onPress={() => void renewPass()}
                disabled={busy}
                accessibilityRole="button"
                className="mt-3 items-center rounded-2xl bg-[#12B76A] py-3.5"
              >
                <Text className="text-center text-sm font-bold text-white">{busy ? t("auth.wait") : t("master.pay")}</Text>
              </Pressable>
            </View>
        ) : null}

        <Text className="mb-2 mt-5 text-sm font-bold text-ink">{t("driver.passengers")}</Text>
        {trips.length === 0 ? (
          <View className="rounded-3xl bg-white px-4 py-6">
            <Text className="text-sm text-muted">{t("driver.empty")}</Text>
          </View>
        ) : (
          trips.map((trip) => (
            <View key={trip.id} className="mb-3 rounded-3xl bg-white px-4 py-4">
              <Text className="text-base font-bold text-ink">
                {trip.from} → {trip.to}
              </Text>
              <Text className="mt-1 text-sm text-muted">
                {trip.whenLabel} · {trip.seats} · {trip.price > 0 ? formatMoney(trip.price) : t("driver.deal")}
              </Text>
              {trip.note ? <Text className="mt-1 text-sm text-ink">{trip.note}</Text> : null}
              {phones[trip.id] ? (
                <Text className="mt-2 text-base font-semibold text-ink">{phones[trip.id]}</Text>
              ) : (
                <Pressable onPress={() => void reveal(trip.id)} accessibilityRole="button" className="mt-3 self-start rounded-xl bg-canvas px-3 py-2">
                  <Text className="text-sm font-semibold text-ink">{t("driver.reveal")}</Text>
                </Pressable>
              )}
            </View>
          ))
        )}

        {mine.length > 0 ? (
          <>
            <Text className="mb-2 mt-2 text-sm font-bold text-ink">{t("driver.mine")}</Text>
            {mine.map((trip) => (
              <View key={trip.id} className="mb-3 rounded-3xl bg-white px-4 py-4">
                <Text className="text-base font-bold text-ink">
                  {trip.from} → {trip.to}
                </Text>
                <Text className="mt-1 text-sm text-muted">
                  {trip.whenLabel} · {t("driver.seats")} {trip.seats} · {trip.price > 0 ? formatMoney(trip.price) : t("driver.deal")}
                </Text>
              </View>
            ))}
          </>
        ) : null}
        {profileOpen ? <RoleSwitcher /> : null}
      </View>
      <Modal
        visible={picking != null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPicking(null);
          setOpenRegion(null);
        }}
      >
        <Pressable
          onPress={() => {
            setPicking(null);
            setOpenRegion(null);
          }}
          accessibilityRole="button"
          className="flex-1 justify-end bg-black/50"
        >
          <Pressable onPress={() => undefined} className="max-h-[80%] rounded-t-3xl bg-white px-4 pb-8 pt-4">
            <Text className="mb-3 text-lg font-bold text-ink">{picking === "from" ? t("driver.from") : t("driver.to")}</Text>
            <ScrollView>
              {placeGroups().map((group) => {
                const open = openRegion === group.region;
                return (
                  <View key={group.region} className="mb-2">
                    <Pressable
                      onPress={() => setOpenRegion(open ? null : group.region)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      className="flex-row items-center rounded-2xl bg-canvas px-3 py-3"
                    >
                      <Text className="flex-1 text-base font-bold text-ink">{group.region}</Text>
                      <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color="#667085" />
                    </Pressable>
                    {open
                      ? group.places.map((place) => {
                          const selected = (picking === "from" ? fromPlace.id : toPlace.id) === place.id;
                          return (
                            <Pressable
                              key={place.id}
                              onPress={() => choosePlace(place)}
                              accessibilityRole="button"
                              className={`mt-1 rounded-2xl px-3 py-3 ${selected ? "bg-[#121212]" : "bg-white"}`}
                            >
                              <Text className={`text-sm font-semibold ${selected ? "text-white" : "text-ink"}`}>{place.name}</Text>
                            </Pressable>
                          );
                        })
                      : null}
                  </View>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={photoOpen} transparent animationType="fade" onRequestClose={() => setPhotoOpen(false)}>
        <Pressable onPress={() => setPhotoOpen(false)} accessibilityRole="button" className="flex-1 items-center justify-center bg-black/70 px-6">
          <Pressable onPress={() => undefined} className="w-full items-center rounded-3xl bg-white px-5 py-5">
            {partner?.avatar ? (
              <Image source={{ uri: partner.avatar }} style={{ width: 280, height: 280, borderRadius: 24 }} />
            ) : (
              <View className="h-52 w-52 items-center justify-center rounded-full bg-canvas">
                <Ionicons name="person" size={72} color="#667085" />
              </View>
            )}
            <Pressable
              onPress={() => void choosePhoto()}
              accessibilityRole="button"
              className="mt-5 w-full items-center rounded-2xl bg-[#121212] py-4"
            >
              <Text className="text-base font-bold text-white">{partner?.avatar ? t("profile.photo_change") : t("profile.photo_add")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function corridor(trip: TripCard): boolean {
  const from = trip.from.toLowerCase();
  const to = trip.to.toLowerCase();
  const hit = (name: string) => from.includes(name) || to.includes(name);
  return hit("toshkent") && hit("shahrixon");
}

function Label({ text }: { text: string }) {
  return <Text className="mb-2 mt-3 text-sm font-medium text-ink">{text}</Text>;
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} className={`flex-1 items-center rounded-2xl px-2 py-3 ${on ? "bg-[#121212]" : "bg-canvas"}`}>
      <Text className={`text-center text-xs font-semibold ${on ? "text-white" : "text-ink"}`}>{label}</Text>
    </Pressable>
  );
}
