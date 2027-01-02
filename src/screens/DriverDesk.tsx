import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandSheet } from "../components/BrandSheet";
import { DriverProfile } from "../components/DriverProfile";
import { Screen } from "../components/Screen";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { formatMoney } from "../services/money";
import { pickAvatarPhoto } from "../services/photo";
import { PLACES, namesMatch, placeGroups, type Place } from "../server/places";
import { useInk } from "../services/theme";
import type { TripCard, TripPass } from "../types";
import { useHardwareBack } from "../hooks/useHardwareBack";

type PlacePick = "from" | "to" | "filterFrom" | "filterTo";

const defaultFrom = PLACES.find((place) => place.id === "shahrixon") ?? PLACES[0];
const defaultTo = PLACES.find((place) => place.id === "toshkent") ?? PLACES[1];

export function DriverDesk() {
  const { partner, setPartner, t } = useSession();
  const ink = useInk();
  const insets = useSafeAreaInsets();
  const [trips, setTrips] = useState<TripCard[]>([]);
  const [mine, setMine] = useState<TripCard[]>([]);
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [fromPlace, setFromPlace] = useState<Place>(defaultFrom);
  const [toPlace, setToPlace] = useState<Place>(defaultTo);
  const [filterFrom, setFilterFrom] = useState<Place | null>(null);
  const [filterTo, setFilterTo] = useState<Place | null>(null);
  const [picking, setPicking] = useState<PlacePick | null>(null);
  const [openRegion, setOpenRegion] = useState<string | null>(null);
  const [whenLabel, setWhenLabel] = useState("Bugun");
  const [seats, setSeats] = useState<number | null>(null);
  const [price, setPrice] = useState("");
  const [deal, setDeal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phones, setPhones] = useState<Record<string, string>>({});
  const [pass, setPass] = useState<TripPass | null>(null);
  const [passReady, setPassReady] = useState(false);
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
    setTrips(rows.filter((trip) => trip.offer !== "driver"));
    try {
      setMine(await api.listMyTrips(driverId));
    } catch {
      const card = await api.registerTripAccount("driver", partner.name, partner.phone);
      driverId = card.id;
      if (card.id !== partner.driverId) setPartner({ ...partner, driverId: card.id });
      setMine(await api.listMyTrips(card.id));
    }
    try {
      setPass(await api.tripPassStatus(driverId));
    } catch {
      // Eski tasdiqlangan holat saqlanadi. Bir marta yuklanmasa, ekran uni muddati tugagan deb ko'rsatmaydi.
    } finally {
      setPassReady(true);
    }
  }, [partner, setPartner]);

  useEffect(() => {
    void load().catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    });
    const timer = setInterval(() => void load().catch(() => undefined), 8000);
    return () => clearInterval(timer);
  }, [load, t]);

  const shown = useMemo(() => trips.filter((trip) => matchesRoute(trip, filterFrom, filterTo)), [trips, filterFrom, filterTo]);
  const filterOn = filterFrom != null || filterTo != null;
  const filterPick = picking === "filterFrom" || picking === "filterTo";

  function choosePlace(place: Place | null) {
    if (picking === "from") {
      if (place && place.id === toPlace.id) setToPlace(fromPlace);
      if (place) setFromPlace(place);
    } else if (picking === "to") {
      if (place && place.id === fromPlace.id) setFromPlace(toPlace);
      if (place) setToPlace(place);
    } else if (picking === "filterFrom") {
      setFilterFrom(place);
    } else if (picking === "filterTo") {
      setFilterTo(place);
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

  async function reveal(tripId: string) {
    if (!partner?.driverId) return;
    setError(null);
    try {
      const shown = await api.revealTripPhone(tripId, partner.driverId);
      if (shown.ok) setPhones((prev) => ({ ...prev, [tripId]: shown.phone }));
      else setError(t("profile.sub_contact_need"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    }
  }

  const onHardwareBack = useCallback(() => {
    if (open) {
      setOpen(false);
      return true;
    }
    if (profileOpen) {
      setProfileOpen(false);
      return true;
    }
    return false;
  }, [open, profileOpen]);
  useHardwareBack(onHardwareBack);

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
        {profileOpen && partner ? (
          <>
            {error ? <Text className="mb-2 text-sm text-[#DC4545]">{error}</Text> : null}
            <DriverProfile
              partner={partner}
              pass={pass}
              passReady={passReady}
              trips={mine}
              onClose={() => setProfileOpen(false)}
              onOpenPhoto={() => setPhotoOpen(true)}
            />
          </>
        ) : (
          <View className="flex-row items-center">
            <BrandSheet />
            <View className="ml-3 min-w-0 flex-1">
              <Text className="text-xl font-bold text-ink">{t("driver.section")}</Text>
              <Text className="text-sm font-bold text-ink" numberOfLines={1}>{partner?.name?.toLocaleUpperCase("uz-UZ")}</Text>
            </View>
            <Pressable
              onPress={() => setProfileOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t("nav.profile")}
              className="h-10 w-10 items-center justify-center rounded-full bg-card"
            >
              <Ionicons name="person-circle-outline" size={22} color={ink} />
            </Pressable>
          </View>
        )}
        {!profileOpen && error ? <Text className="mt-2 text-sm text-[#DC4545]">{error}</Text> : null}

        {!profileOpen ? (
        <Pressable
          onPress={() => setOpen((value) => !value)}
          accessibilityRole="button"
          className="mt-4 items-center rounded-2xl bg-brand px-4 py-4 active:opacity-90"
        >
          <Text className="text-center text-base font-bold text-white">{t("driver.post")}</Text>
        </Pressable>
        ) : null}

        {!profileOpen && open ? (
          <View className="mt-3 rounded-2xl bg-card px-4 py-4">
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
            <TextInput value={whenLabel} onChangeText={setWhenLabel} className="rounded-2xl border border-line bg-soft px-3 py-3 text-base text-ink" />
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
                className="flex-1 rounded-2xl border border-line bg-soft px-3 py-3 text-base text-ink"
              />
              <Pressable
                onPress={() => {
                  setDeal(true);
                  setPrice("");
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: deal }}
                className={`items-center justify-center rounded-2xl px-3 ${deal ? "bg-brand" : "bg-canvas"}`}
              >
                <Text className={`text-sm font-semibold ${deal ? "text-white" : "text-ink"}`}>{t("driver.deal")}</Text>
              </Pressable>
            </View>
            <Pressable
              onPress={() => void publish()}
              disabled={busy}
              accessibilityRole="button"
              className="mt-4 items-center rounded-2xl bg-brand py-3.5"
            >
              <Text className="text-base font-bold text-white">{busy ? t("auth.wait") : t("driver.publish")}</Text>
            </Pressable>
          </View>
        ) : null}

        {!profileOpen ? (
          <View className="mt-4 rounded-2xl bg-card px-4 py-3">
            <View className="flex-row items-center">
              <Text className="flex-1 text-sm font-bold text-ink">{t("driver.filter")}</Text>
              {filterOn ? (
                <Pressable
                  onPress={() => {
                    setFilterFrom(null);
                    setFilterTo(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t("driver.filter_clear")}
                >
                  <Text className="text-xs font-semibold text-brand">{t("driver.filter_clear")}</Text>
                </Pressable>
              ) : null}
            </View>
            <View className="mt-2 flex-row gap-2">
              <Pressable onPress={() => setPicking("filterFrom")} accessibilityRole="button" className="flex-1 rounded-2xl bg-canvas px-3 py-3">
                <Text className="text-xs text-muted">{t("driver.from")}</Text>
                <Text className="mt-1 text-sm font-bold text-ink">{filterFrom?.name ?? t("driver.filter_all")}</Text>
              </Pressable>
              <Pressable onPress={() => setPicking("filterTo")} accessibilityRole="button" className="flex-1 rounded-2xl bg-canvas px-3 py-3">
                <Text className="text-xs text-muted">{t("driver.to")}</Text>
                <Text className="mt-1 text-sm font-bold text-ink">{filterTo?.name ?? t("driver.filter_all")}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {!profileOpen ? <Text className="mb-2 mt-5 text-sm font-bold text-ink">{t("driver.passengers")}</Text> : null}
        {!profileOpen && shown.length === 0 ? (
          <View className="rounded-2xl bg-card px-4 py-6">
            <Text className="text-sm text-muted">{filterOn ? t("driver.empty_filter") : t("driver.empty")}</Text>
          </View>
        ) : !profileOpen ? (
          shown.map((trip) => (
            <View key={trip.id} className="mb-3 rounded-2xl bg-card px-4 py-4">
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
        ) : null}

        {!profileOpen && mine.length > 0 ? (
          <>
            <Text className="mb-2 mt-2 text-sm font-bold text-ink">{t("driver.mine")}</Text>
            {mine.map((trip) => (
              <View key={trip.id} className="mb-3 rounded-2xl bg-card px-4 py-4">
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
      </View>
      <Modal
        visible={picking != null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          if (openRegion) {
            setOpenRegion(null);
            return;
          }
          setPicking(null);
        }}
      >
        <View className={Platform.OS === "web" ? "flex-1 items-center" : "flex-1"}>
          <View className={Platform.OS === "web" ? "h-full w-full max-w-md flex-1" : "flex-1"}>
            <Pressable
              onPress={() => {
                setPicking(null);
                setOpenRegion(null);
              }}
              accessibilityRole="button"
              className="flex-1 justify-end bg-black/50"
            >
              <Pressable
                onPress={() => undefined}
                className="w-full max-h-[80%] rounded-t-2xl bg-card pt-4"
                style={{ paddingBottom: Math.max(insets.bottom, 16) }}
              >
                <Text className="mb-3 px-4 text-lg font-bold text-ink">
                  {picking === "from" || picking === "filterFrom" ? t("driver.from") : t("driver.to")}
                </Text>
                <ScrollView>
                  {filterPick ? (
                    <Pressable
                      onPress={() => choosePlace(null)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: picking === "filterFrom" ? filterFrom == null : filterTo == null }}
                      className={`border-t border-line px-4 py-3 ${(picking === "filterFrom" ? filterFrom == null : filterTo == null) ? "bg-brand" : "bg-card"}`}
                    >
                      <Text className={`text-sm font-semibold ${(picking === "filterFrom" ? filterFrom == null : filterTo == null) ? "text-white" : "text-ink"}`}>
                        {t("driver.filter_all")}
                      </Text>
                    </Pressable>
                  ) : null}
                  {placeGroups().map((group) => {
                    const open = openRegion === group.region;
                    return (
                      <View key={group.region}>
                        <Pressable
                          onPress={() => setOpenRegion(open ? null : group.region)}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: open }}
                          className="flex-row items-center border-t border-line bg-canvas px-4 py-3"
                        >
                          <Text className="flex-1 text-base font-bold text-ink">{group.region}</Text>
                          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color="#667085" />
                        </Pressable>
                        {open
                          ? group.places.map((place) => {
                              const selected =
                                picking === "from"
                                  ? fromPlace.id === place.id
                                  : picking === "to"
                                    ? toPlace.id === place.id
                                    : picking === "filterFrom"
                                      ? filterFrom?.id === place.id
                                      : filterTo?.id === place.id;
                              return (
                                <Pressable
                                  key={place.id}
                                  onPress={() => choosePlace(place)}
                                  accessibilityRole="button"
                                  className={`border-t border-line px-4 py-3 ${selected ? "bg-brand" : "bg-card"}`}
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
          </View>
        </View>
      </Modal>
      <Modal visible={photoOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setPhotoOpen(false)}>
        <View className={Platform.OS === "web" ? "flex-1 items-center" : "flex-1"}>
          <View className={Platform.OS === "web" ? "h-full w-full max-w-md flex-1" : "flex-1"}>
            <Pressable onPress={() => setPhotoOpen(false)} accessibilityRole="button" className="flex-1 justify-center bg-black/70">
              <Pressable onPress={() => undefined} className="w-full items-center border-y border-line bg-card px-5 py-5">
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
                  className="mt-5 w-full items-center rounded-2xl bg-brand py-4"
                >
                  <Text className="text-base font-bold text-white">{partner?.avatar ? t("profile.photo_change") : t("profile.photo_add")}</Text>
                </Pressable>
              </Pressable>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function matchesRoute(trip: TripCard, from: Place | null, to: Place | null): boolean {
  if (!from && !to) return true;
  const fromHit = from ? namesMatch(trip.from, from.name) : true;
  const toHit = to ? namesMatch(trip.to, to.name) : true;
  if (from && to) {
    const reverse = namesMatch(trip.from, to.name) && namesMatch(trip.to, from.name);
    return (fromHit && toHit) || reverse;
  }
  if (from) return namesMatch(trip.from, from.name) || namesMatch(trip.to, from.name);
  if (to) return namesMatch(trip.from, to.name) || namesMatch(trip.to, to.name);
  return true;
}

function Label({ text }: { text: string }) {
  return <Text className="mb-2 mt-3 text-sm font-medium text-ink">{text}</Text>;
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} className={`flex-1 items-center rounded-2xl px-2 py-3 ${on ? "bg-brand" : "bg-canvas"}`}>
      <Text className={`text-center text-xs font-semibold ${on ? "text-white" : "text-ink"}`}>{label}</Text>
    </Pressable>
  );
}
