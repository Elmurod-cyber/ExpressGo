import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { DayHeadBar, DayScreen } from "../components/DayPlaceWash";
import { useSession, useT } from "../context/Session";
import { api } from "../services/api";
import { getSessionToken } from "../services/sessionToken";
import { formatMoney } from "../services/money";
import { formatUzPhone } from "../services/phoneMask";
import type { TripProfile, TripSide } from "../services/tripProfile";
import type { MapPoint } from "../services/distance";
import { nearestPlace, placeByName, placeGroups } from "../server/places";
import { findPlace } from "../services/geo";
import { RegisterScreen } from "./RegisterScreen";
import type { TripCard } from "../types";
import { useActivePoll } from "../hooks/useActivePoll";
import { useHardwareBack } from "../hooks/useHardwareBack";

type Side = "pick" | "rider";
type RiderPane = "home" | "post" | "mine";

export function IntercityScreen({
  onBack,
  start = "pick",
  pane = "home",
}: {
  onBack: () => void;
  start?: Side;
  pane?: RiderPane;
}) {
  const t = useT();
  const { account } = useSession();
  const [side, setSide] = useState<Side>(start);
  const [riderPane, setRiderPane] = useState<RiderPane>(pane);
  const [editing, setEditing] = useState<TripCard | null>(null);
  const [profiles, setProfiles] = useState<Partial<Record<TripSide, TripProfile>>>({});
  const [loaded, setLoaded] = useState(false);
  const [tripError, setTripError] = useState<string | null>(null);
  const [signing, setSigning] = useState<TripSide | null>(null);
  const [askLogin, setAskLogin] = useState(false);
  const pendingPane = useRef<RiderPane | null>(null);
  const rider = profiles.rider ?? null;

  useEffect(() => {
    let stop = false;
    if (!account) {
      setLoaded(true);
      return;
    }
    const name = account.name.trim().length >= 2 ? account.name : "Mijoz";
    void api.registerTripAccount("rider", name, account.phone, null).then((card) => {
      if (stop) return;
      setProfiles({
        rider: { id: card.id, name, phone: formatUzPhone(account.phone), token: getSessionToken() },
      });
      setLoaded(true);
    }).catch((caught: unknown) => {
      if (!stop) {
        setTripError(caught instanceof Error ? caught.message : t("fail.generic"));
        setLoaded(true);
      }
    });
    return () => {
      stop = true;
    };
  }, [account, t]);

  useEffect(() => {
    if (!account || pendingPane.current == null) return;
    setRiderPane(pendingPane.current);
    pendingPane.current = null;
    setAskLogin(false);
  }, [account]);

  function choose() {
    setSigning(null);
    setSide("rider");
  }

  function openRiderPane(next: RiderPane) {
    if (!account || !rider) {
      pendingPane.current = next;
      setAskLogin(true);
      return;
    }
    setEditing(null);
    setRiderPane(next);
  }

  function leave() {
    if (pane === "mine" && side === "rider" && riderPane === "mine" && !editing) {
      onBack();
      return;
    }
    if (signing) {
      setSigning(null);
      if (start === "pick") setSide("pick");
      else onBack();
      return;
    }
    if (side === "rider" && editing) {
      setEditing(null);
      setRiderPane("mine");
      return;
    }
    if (side === "rider" && riderPane !== "home") {
      setRiderPane("home");
      return;
    }
    if (side === start) onBack();
    else setSide(start);
  }

  useHardwareBack(() => {
    if (askLogin && !account) {
      pendingPane.current = null;
      setAskLogin(false);
      return true;
    }
    leave();
    return true;
  });

  if (askLogin && !account) {
    return (
      <RegisterScreen
        role="sender"
        onBack={() => {
          pendingPane.current = null;
          setAskLogin(false);
        }}
      />
    );
  }

  return (
    <DayScreen place="trip" compact>
      <View className="px-5 pt-2">
        <DayHeadBar className="mb-3">
          <Pressable onPress={leave} accessibilityRole="button" className="flex-row items-center py-0.5">
            <Ionicons name="chevron-back" size={20} color="#155EEF" />
            <Text className="ml-1 text-sm font-semibold text-brand">{t("trip.back")}</Text>
          </Pressable>
          <Text className="px-1 pb-1 text-2xl font-bold text-ink">{t("welcome.trip")}</Text>
        </DayHeadBar>

        {side === "pick" && !signing ? (
          <View className="mt-5">
            <Choice icon="person" title={t("trip.rider")} body={t("trip.rider_body")} onPress={() => choose()} />
          </View>
        ) : null}
        {tripError ? <Text className="mt-3 text-sm text-red-600">{tripError}</Text> : null}
        {loaded && !account && side === "rider" ? (
          <RiderHome onPost={() => openRiderPane("post")} onMine={() => openRiderPane("mine")} />
        ) : null}
        {loaded && !signing && side === "rider" && rider && riderPane === "home" && !editing ? (
          <RiderHome
            onPost={() => {
              setEditing(null);
              setRiderPane("post");
            }}
            onMine={() => setRiderPane("mine")}
          />
        ) : null}
        {loaded && !signing && side === "rider" && rider && riderPane === "post" ? (
          <RiderForm
            key={editing?.id ?? "new"}
            draft={editing}
            account={rider}
            onSaved={() => {
              setEditing(null);
              setRiderPane(editing ? "mine" : "home");
            }}
          />
        ) : null}
        {loaded && !signing && side === "rider" && rider && riderPane === "mine" && !editing ? (
          <MyTrips
            account={rider}
            onEdit={(trip) => {
              setEditing(trip);
              setRiderPane("post");
            }}
          />
        ) : null}
      </View>
    </DayScreen>
  );
}

export function TripEntry({
  onBack,
  onRider,
}: {
  onBack: () => void;
  onRider: () => void;
}) {
  const t = useT();
  useHardwareBack(() => {
    onBack();
    return true;
  });
  return (
    <DayScreen place="trip" compact>
      <View className="px-4 pt-2 pb-6">
        <DayHeadBar className="mb-3 self-start">
          <Pressable onPress={onBack} accessibilityRole="button" className="flex-row items-center py-1 pr-2">
            <Ionicons name="chevron-back" size={20} color="#C2410C" />
            <Text className="ml-1 text-sm font-semibold text-[#C2410C]">{t("trip.back")}</Text>
          </Pressable>
        </DayHeadBar>
        <View className="rounded-[28px] bg-black/40 px-5 py-5">
          <Text className="text-3xl font-bold text-white">{t("trip.entry_title")}</Text>
          <Text className="mt-2 text-base leading-6 text-white">{t("trip.entry_body")}</Text>
        </View>
        <Pressable
          onPress={onRider}
          accessibilityRole="button"
          className="mt-5 flex-row items-center justify-center rounded-full bg-[#C2410C] py-4 active:opacity-90"
        >
          <Ionicons name="person" size={20} color="#FFFFFF" />
          <Text className="ml-2 text-base font-bold text-white">{t("city.rider")}</Text>
        </Pressable>
        <LiveTrips />
      </View>
    </DayScreen>
  );
}

function RiderHome({ onPost, onMine }: { onPost: () => void; onMine: () => void }) {
  const t = useT();
  return (
    <View className="mt-5">
      <Pressable onPress={onPost} accessibilityRole="button" className="mb-2 items-center rounded-full bg-[#1290F9] py-3.5 active:opacity-90">
        <Text className="text-base font-bold text-white">{t("trip.hub_post")}</Text>
      </Pressable>
      <Pressable onPress={onMine} accessibilityRole="button" className="items-center rounded-full bg-[#121212] py-3.5 active:opacity-90">
        <Text className="text-base font-bold text-white">{t("trip.my")}</Text>
      </Pressable>
      <LiveTrips />
    </View>
  );
}

function Choice({
  icon,
  title,
  body,
  onPress,
}: {
  icon: "person" | "car-sport";
  title: string;
  body: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="mb-2 flex-row items-center rounded-3xl bg-card p-3.5 active:opacity-90">
      <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft">
        <Ionicons name={icon} size={24} color="#155EEF" />
      </View>
      <View className="ml-4 flex-1">
        <Text className="text-base font-semibold text-ink">{title}</Text>
        <Text className="mt-0.5 text-sm text-muted">{body}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#98A2B3" />
    </Pressable>
  );
}

function pointOfPlace(name: string): MapPoint | null {
  const place = placeByName(name);
  return place ? { lat: place.lat, lng: place.lng } : null;
}

function RiderForm({
  draft = null,
  account,
  onSaved,
}: {
  draft?: TripCard | null;
  account: TripProfile;
  onSaved?: () => void;
}) {
  const t = useT();
  const name = draft?.passengerName || account.name;
  const phone = account.phone;
  const [fromName, setFromName] = useState(draft?.from ?? "Shahrixon");
  const [toName, setToName] = useState(draft?.to ?? "Toshkent");
  const [fromPoint, setFromPoint] = useState<MapPoint | null>(
    draft?.fromLat != null && draft.fromLng != null ? { lat: draft.fromLat, lng: draft.fromLng } : pointOfPlace(draft?.from ?? "Shahrixon"),
  );
  const [toPoint, setToPoint] = useState<MapPoint | null>(
    draft?.toLat != null && draft.toLng != null ? { lat: draft.toLat, lng: draft.toLng } : pointOfPlace(draft?.to ?? "Toshkent"),
  );
  const [hereName, setHereName] = useState<string | null>(null);
  const [whenLabel, setWhenLabel] = useState(draft?.whenLabel ?? "");
  const [seats, setSeats] = useState(draft?.seats ?? 1);
  const [price, setPrice] = useState(draft && draft.price > 0 ? String(draft.price) : "");
  const [note, setNote] = useState(draft?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function choose(which: "from" | "to", placeName: string, point: MapPoint | null) {
    if (!point) return;
    if (which === "from") {
      setFromName(placeName);
      setFromPoint(point);
      setHereName(null);
    } else {
      setToName(placeName);
      setToPoint(point);
    }
  }

  async function useHere() {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setError(t("trip.gps_off"));
        return;
      }
      const here = await Location.getCurrentPositionAsync({});
      const point = { lat: here.coords.latitude, lng: here.coords.longitude };
      const near = nearestPlace(point);
      setFromName(near.place.name);
      setFromPoint(point);
      setHereName(near.place.name);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("trip.gps_off"));
    }
  }

  async function post() {
    if (!fromPoint || !toPoint) {
      setError(t("trip.gps_off"));
      return;
    }
    setBusy(true);
    setError(null);
    let saved = false;
    try {
      const payload = {
        name,
        phone,
        from: fromName,
        to: toName,
        fromLat: fromPoint.lat,
        fromLng: fromPoint.lng,
        toLat: toPoint.lat,
        toLng: toPoint.lng,
        whenLabel,
        seats,
        price: Number(price.replace(/\s/g, "")) || 0,
        note,
        vehicle: "",
        photo: null,
        accountId: account.id,
      };
      if (draft) await api.updateTrip(draft.id, account.id, payload);
      else await api.postTrip(payload);
      saved = true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
    if (saved) onSaved?.();
  }

  return (
    <View className="mt-3">
      <Text className="text-sm font-semibold text-ink">{t("profile.using", { name, phone })}</Text>
      <PlacePick compact label={t("trip.from")} value={fromName} onChange={(place, point) => choose("from", place, point)} onHere={() => void useHere()} />
      {hereName ? <Text className="mt-1 text-xs font-semibold text-brand">{t("trip.here_on", { place: hereName })}</Text> : null}
      <PlacePick compact label={t("trip.to")} value={toName} onChange={(place, point) => choose("to", place, point)} />
      <Field compact label={t("trip.when")} value={whenLabel} onChange={setWhenLabel} placeholder={t("trip.when_ph")} />
      <Text className="mb-1.5 mt-2 text-sm font-medium text-ink">{t("trip.seats")}</Text>
      <View className="flex-row">
        {[1, 2, 3, 4].map((n) => (
          <Pressable
            key={n}
            onPress={() => setSeats(n)}
            accessibilityRole="button"
            className={`mr-2 h-10 w-10 items-center justify-center rounded-xl ${seats === n ? "bg-brand" : "bg-card"}`}
          >
            <Text className={`text-base font-bold ${seats === n ? "text-white" : "text-ink"}`}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <Field compact label={t("trip.price")} value={price} onChange={setPrice} placeholder={t("trip.deal")} keyboard="number-pad" />
      <Text className="mt-1 text-xs text-muted">{t("trip.price_hint")}</Text>
      <Field compact label={t("trip.note")} value={note} onChange={setNote} placeholder={t("trip.note_ph")} />
      {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
      <Pressable
        onPress={() => void post()}
        disabled={busy}
        accessibilityRole="button"
        className={`mt-3 items-center rounded-2xl py-3 ${busy ? "bg-slate-200" : "bg-brand active:opacity-90"}`}
      >
        <Text className={`text-base font-bold ${busy ? "text-slate-500" : "text-white"}`}>{draft ? t("trip.save") : t("trip.post")}</Text>
      </Pressable>
    </View>
  );
}

function MyTrips({
  account,
  onEdit,
}: {
  account: TripProfile;
  onEdit: (trip: TripCard) => void;
}) {
  const t = useT();
  const [rows, setRows] = useState<TripCard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await api.listMyTrips(account.id));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    }
  }, [account.id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      await api.deleteTrip(id, account.id);
      setConfirmId(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="mt-4">
      <Text className="text-base font-bold text-ink">{t("trip.my")}</Text>
      <Text className="mt-1 text-sm text-muted">{t("trip.mine_hint")}</Text>
      <Text className="mt-2 text-sm font-semibold text-ink">{account.phone}</Text>
      {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
      {rows.length === 0 && !error ? <Text className="mt-4 text-sm text-muted">{t("trip.mine_empty")}</Text> : null}
      {rows.map((trip) => (
        <View key={trip.id} className="mt-3 rounded-3xl bg-[#FFF1E6] px-4 py-2.5">
          <View className="flex-row items-center">
            {trip.photo ? <Image source={{ uri: trip.photo }} style={{ width: 48, height: 48, borderRadius: 24, marginRight: 12 }} /> : null}
            <Text className="flex-1 text-base font-bold text-ink">
              {trip.from} → {trip.to}
            </Text>
          </View>
          <Text className="mt-1 text-sm text-muted">{trip.whenLabel}</Text>
          {trip.vehicle ? <Text className="mt-1 text-sm font-semibold text-ink">{trip.vehicle}</Text> : null}
          <Text className="mt-1 text-lg font-bold text-[#C2410C]">
            {t("trip.seats")}: {trip.seats}
          </Text>
          {trip.note ? <Text className="mt-1 text-sm text-muted">{trip.note}</Text> : null}
          <Text className="mt-2 self-end text-[21px] font-extrabold text-[#C2410C]">{trip.price > 0 ? formatMoney(trip.price) : t("trip.deal")}</Text>
          {confirmId === trip.id ? (
            <View className="mt-3">
              <Text className="text-sm font-semibold text-ink">{t("trip.delete_ask")}</Text>
              <View className="mt-2 flex-row">
                <Pressable
                  onPress={() => void remove(trip.id)}
                  disabled={busy}
                  accessibilityRole="button"
                  className="mr-2 flex-1 items-center rounded-2xl bg-[#121212] py-3"
                >
                  <Text className="text-sm font-bold text-white">{t("trip.delete_yes")}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setConfirmId(null)}
                  disabled={busy}
                  accessibilityRole="button"
                  className="flex-1 items-center rounded-2xl bg-card py-3"
                >
                  <Text className="text-sm font-bold text-ink">{t("no")}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="mt-3 flex-row">
              <Pressable
                onPress={() => onEdit(trip)}
                accessibilityRole="button"
                className="mr-2 flex-1 items-center rounded-2xl bg-[#1290F9] py-3"
              >
                <Text className="text-sm font-bold text-white">{t("trip.edit")}</Text>
              </Pressable>
              <Pressable
                onPress={() => setConfirmId(trip.id)}
                accessibilityRole="button"
                className="flex-1 items-center rounded-2xl bg-[#121212] py-3"
              >
                <Text className="text-sm font-bold text-white">{t("trip.delete")}</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function LiveTrips() {
  const t = useT();
  const [trips, setTrips] = useState<TripCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setTrips(await api.listTrips({ mode: "route" }));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);
  useActivePoll(() => void load(), 18000);

  if (loading && trips.length === 0) {
    return (
      <View className="mt-5 items-center">
        <ActivityIndicator color="#C2410C" />
      </View>
    );
  }
  if (trips.length === 0) {
    return (
      <View className="mt-5">
        <Text className="text-base font-bold text-ink">{t("trip.live")}</Text>
        {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : <Text className="mt-2 text-sm text-muted">{t("trip.empty_hint")}</Text>}
      </View>
    );
  }

  return (
    <View className="mt-5">
      <Text className="text-base font-bold text-ink">{t("trip.live")}</Text>
      {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
      {trips.map((trip) => (
        <TripRow key={trip.id} trip={trip} />
      ))}
    </View>
  );
}

function TripRow({
  trip,
  phone,
  address,
  onPhone,
}: {
  trip: TripCard;
  phone?: string;
  address?: string;
  onPhone?: () => void;
}) {
  const t = useT();
  return (
    <View className="mt-3 rounded-3xl bg-[#FFF1E6] px-4 py-2.5">
      <View className="flex-row items-center">
        {trip.offer === "driver" && trip.photo ? (
          <Image source={{ uri: trip.photo }} style={{ width: 56, height: 56, borderRadius: 28, marginRight: 12 }} />
        ) : null}
        <View className="min-w-0 flex-1">
          <Text className="text-xs font-bold uppercase text-[#C2410C]">{trip.offer === "driver" ? t("trip.driver") : t("trip.rider")}</Text>
          <Text className="mt-1 text-base font-bold text-ink">
            {trip.from} → {trip.to}
          </Text>
          {trip.vehicle ? <Text className="mt-0.5 text-sm font-semibold text-ink">{trip.vehicle}</Text> : null}
        </View>
      </View>
      <Text className="mt-1 text-sm text-muted">
        {trip.passengerName} · {trip.whenLabel}
      </Text>
      {trip.km != null ? <Text className="mt-1 text-sm font-semibold text-brand">{t("trip.km", { n: trip.km })}</Text> : null}
      <Text className="mt-2 text-lg font-bold text-[#C2410C]">
        {t("trip.seats")}: {trip.seats}
      </Text>
      {address ? <Text className="mt-2 text-sm text-muted">{address}</Text> : null}
      <Pressable onPress={onPhone} disabled={!onPhone} accessibilityRole="button" className="mt-3 flex-row items-center">
        <Ionicons name="call" size={16} color="#155EEF" />
        <Text className="ml-2 text-base font-semibold text-brand">{phone ?? trip.phoneMasked}</Text>
      </Pressable>
      {!phone ? <Text className="mt-1 text-xs text-muted">{onPhone ? t("trip.open_phone") : t("trip.phone_hint")}</Text> : null}
      {trip.note ? <Text className="mt-2 text-sm text-muted">{trip.note}</Text> : null}
      <Text className="mt-2 self-end text-[21px] font-extrabold text-[#C2410C]">{trip.price > 0 ? formatMoney(trip.price) : t("trip.deal")}</Text>
    </View>
  );
}

function PlacePick({
  label,
  value,
  onChange,
  onHere,
  allowAny = false,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (name: string, point: MapPoint | null) => void;
  onHere?: () => void;
  allowAny?: boolean;
  compact?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [region, setRegion] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const [draft, setDraft] = useState("");
  const [miss, setMiss] = useState(false);
  const [busy, setBusy] = useState(false);
  const shown = value || (allowAny ? t("trip.any") : "");
  const cities = placeGroups().find((group) => group.region === region)?.places ?? [];

  function close() {
    setOpen(false);
    setRegion(null);
    setOther(false);
    setDraft("");
    setMiss(false);
  }

  function choose(name: string, point: MapPoint | null) {
    onChange(name, point);
    close();
  }

  async function submitOther() {
    const text = draft.trim();
    if (text.length < 2) {
      setMiss(true);
      return;
    }
    setBusy(true);
    setMiss(false);
    try {
      const found = await findPlace(text);
      if (!found) {
        setMiss(true);
        return;
      }
      choose(found.label, found.point);
    } catch {
      setMiss(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className={compact ? "mt-2" : "mt-4"}>
      <View className={`${compact ? "mb-1" : "mb-2"} flex-row items-center justify-between`}>
        <Text className="text-sm font-medium text-ink">{label}</Text>
        {onHere ? (
          <Pressable onPress={() => { close(); onHere(); }} accessibilityRole="button">
            <Text className="text-sm font-semibold text-brand">{t("trip.here")}</Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        onPress={() => (open ? close() : setOpen(true))}
        accessibilityRole="button"
        className={`flex-row items-center rounded-2xl border border-line bg-card ${compact ? "px-3 py-2.5" : "px-4 py-3.5"}`}
      >
        <Text className={`flex-1 text-base ${shown ? "text-ink" : "text-muted"}`}>{shown}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color="#98A2B3" />
      </Pressable>
      {open ? (
        <View className="mt-2 rounded-2xl bg-card px-3 py-2">
          {other ? (
            <View className="py-2">
              <Pressable onPress={() => setOther(false)} accessibilityRole="button" className="mb-2 flex-row items-center">
                <Ionicons name="chevron-back" size={16} color="#155EEF" />
                <Text className="ml-1 text-sm font-semibold text-brand">{region}</Text>
              </Pressable>
              <TextInput
                value={draft}
                onChangeText={(text) => {
                  setDraft(text);
                  setMiss(false);
                }}
                placeholder={t("trip.other_ph")}
                placeholderTextColor="#98A2B3"
                className="rounded-2xl border border-line bg-canvas px-4 py-3 text-base text-ink"
              />
              {miss ? <Text className="mt-2 text-sm text-red-600">{t("trip.other_miss")}</Text> : null}
              <Pressable
                onPress={() => void submitOther()}
                disabled={busy}
                accessibilityRole="button"
                className={`mt-3 items-center rounded-2xl py-3 ${busy ? "bg-slate-200" : "bg-brand"}`}
              >
                <Text className={`text-sm font-semibold ${busy ? "text-slate-500" : "text-white"}`}>{t("trip.other_ok")}</Text>
              </Pressable>
            </View>
          ) : region ? (
            <View>
              <Pressable onPress={() => setRegion(null)} accessibilityRole="button" className="flex-row items-center py-2.5">
                <Ionicons name="chevron-back" size={16} color="#155EEF" />
                <Text className="ml-1 text-sm font-semibold text-brand">{region}</Text>
              </Pressable>
              {cities.map((place) => (
                <PlaceRow key={place.id} label={place.name} selected={value === place.name} onPress={() => choose(place.name, { lat: place.lat, lng: place.lng })} />
              ))}
              <PlaceRow label={t("trip.other")} selected={false} onPress={() => setOther(true)} />
            </View>
          ) : (
            <View>
              {allowAny ? <PlaceRow label={t("trip.any")} selected={value === ""} onPress={() => choose("", null)} /> : null}
              {placeGroups().map((group) => (
                <PlaceRow key={group.region} label={group.region} selected={false} onPress={() => setRegion(group.region)} />
              ))}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

function PlaceRow({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="py-2">
      <Text className={`text-base ${selected ? "font-semibold text-brand" : "text-ink"}`}>{label}</Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboard,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  keyboard?: "phone-pad" | "number-pad";
  compact?: boolean;
}) {
  return (
    <View className={compact ? "mt-2" : "mt-4"}>
      <Text className={`${compact ? "mb-1" : "mb-2"} text-sm font-medium text-ink`}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#98A2B3"
        keyboardType={keyboard}
        className={`rounded-2xl border border-line bg-card text-base text-ink ${compact ? "px-3 py-2.5" : "px-4 py-3.5"}`}
      />
    </View>
  );
}

function dayStamp(at: number): string {
  const date = new Date(at);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
