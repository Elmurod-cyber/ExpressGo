import { useCallback, useEffect, useMemo, useState } from "react";
import { useDebounced } from "../hooks/useDebounced";
import { foldSearch, rankMatches } from "../services/uzbekAddress";
import { ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { DayHeadBar, DayScreen } from "../components/DayPlaceWash";
import { useSession, useT } from "../context/Session";
import { useArea } from "../context/Area";
import { matchesArea, placeGroups } from "../server/places";
import { api } from "../services/api";
import { getSessionToken } from "../services/sessionToken";
import type { BuildProfile } from "../services/buildProfile";
import { formatMoney } from "../services/money";
import { formatUzPhone } from "../services/phoneMask";
import { uploadJobImage } from "../services/jobImage";
import { useActivePoll } from "../hooks/useActivePoll";
import { useNight } from "../services/theme";
import type { BuilderCard, BuilderKind, BuilderPay, BuilderTerm } from "../types";

type Side = "entry" | "hire";
type Pane = "signup" | "list" | "form" | "mine";

const TRADES = ["builder", "brick", "plaster", "tile", "plumb", "electric", "weld", "paint", "roof", "universal"] as const;

function tradeLabel(t: (key: string) => string, trade: string): string {
  if (!trade) return "";
  const key = `build.t.${trade}`;
  const label = t(key);
  return label === key ? trade : label;
}

export function BuildScreen({ onBack, onNeedAccount, mineOnly = false }: { onBack: () => void; onNeedAccount?: () => void; mineOnly?: boolean }) {
  const t = useT();
  const { account } = useSession();
  const [side, setSide] = useState<Side>(mineOnly ? "hire" : "entry");
  const [pane, setPane] = useState<Pane>(mineOnly ? "mine" : "list");
  const [kind, setKind] = useState<BuilderKind>("job");
  const [draft, setDraft] = useState<BuilderCard | null>(null);
  const [fromMine, setFromMine] = useState(false);
  const profile: BuildProfile | null = account
    ? { name: account.name, phone: formatUzPhone(account.phone), token: getSessionToken() }
    : null;
  const ownKind: BuilderKind = "job";

  function leave() {
    if (mineOnly && pane === "mine") {
      onBack();
      return;
    }
    if (pane === "form") {
      setDraft(null);
      setPane(fromMine ? "mine" : "list");
      setFromMine(false);
      return;
    }
    if (pane === "mine" || pane === "signup") {
      setPane("list");
      if (pane === "signup") setSide("entry");
      return;
    }
    if (side !== "entry") {
      setSide("entry");
      setPane("list");
      return;
    }
    onBack();
  }

  function enter() {
    if (!profile) {
      onNeedAccount?.();
      return;
    }
    setSide("hire");
    setPane("list");
  }

  function openForm(nextKind: BuilderKind, nextDraft: BuilderCard | null, mine: boolean) {
    setKind(nextKind);
    setDraft(nextDraft);
    setFromMine(mine);
    setPane("form");
  }

  return (
    <DayScreen place="build" compact>
      <View className="px-4 pb-8 pt-2">
        <DayHeadBar className="mb-3 self-start">
          <Pressable onPress={leave} accessibilityRole="button" className="flex-row items-center py-1 pr-2">
            <Ionicons name="chevron-back" size={20} color="#C2410C" />
            <Text className="ml-1 text-sm font-semibold text-[#C2410C]">{t("build.back")}</Text>
          </Pressable>
        </DayHeadBar>

        {side === "entry" ? <BuildEntry onHire={() => enter()} /> : null}

        {side === "hire" && pane === "list" && profile ? (
          <Board
            title={t("build.hire")}
            actionLabel={t("build.post_job")}
            onPost={() => openForm(ownKind, null, false)}
            onMine={() => setPane("mine")}
          />
        ) : null}

        {pane === "form" && profile ? (
          <AdForm
            key={draft?.id ?? kind}
            kind={kind}
            draft={draft}
            ownerName={profile.name}
            ownerPhone={profile.phone}
            ownerToken={profile.token ?? ""}
            onDone={() => {
              setDraft(null);
              setPane(fromMine ? "mine" : "list");
              setFromMine(false);
            }}
          />
        ) : null}

        {pane === "mine" && profile ? (
          <MineAds kind={ownKind} phone={profile.phone} token={profile.token ?? ""} onEdit={(card) => openForm(card.kind, card, true)} />
        ) : null}
      </View>
    </DayScreen>
  );
}

function BuildEntry({ onHire }: { onHire: () => void }) {
  const t = useT();
  return (
    <View>
      <View className="overflow-hidden rounded-[28px] bg-[#121212]">
        <Image source={require("../../assets/build/build-site.jpg")} style={{ width: "100%", height: 280 }} resizeMode="cover" accessibilityLabel={t("build.entry_title")} />
        <View className="absolute inset-x-0 bottom-0 bg-black/55 px-5 pb-5 pt-10">
          <Text className="text-3xl font-bold text-white">{t("build.entry_title")}</Text>
          <Text className="mt-2 text-base leading-6 text-white">{t("build.entry_body")}</Text>
        </View>
      </View>
      <Pressable onPress={onHire} accessibilityRole="button" className="mt-5 flex-row items-center justify-center rounded-full bg-[#121212] py-4 active:opacity-90">
        <Ionicons name="business" size={20} color="#FFFFFF" />
        <Text className="ml-2 text-base font-bold text-white">{t("build.hire")}</Text>
      </Pressable>
      <PublicAds />
    </View>
  );
}

function PublicAds() {
  const t = useT();
  const area = useArea();
  const [rows, setRows] = useState<BuilderCard[]>([]);
  const [find, setFind] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const delayedFind = useDebounced(find, 160);

  const load = useCallback(async () => {
    try {
      setRows(await api.listBuilders(null));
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

  const shown = useMemo(() => {
    const local = rows.filter((card) => matchesArea(area.place, card.region, card.area));
    const needle = foldSearch(delayedFind);
    if (needle.length < 2) return local;
    return local
      .map((card) => {
        const fields = [card.name, card.text, card.region, card.area, card.trade, tradeLabel(t, card.trade)];
        const hay = foldSearch(fields.join(" "));
        return { card, score: rankMatches(delayedFind, fields) + (hay.includes(needle) ? 50 : 0) };
      })
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((row) => row.card);
  }, [area.place, delayedFind, rows, t]);

  return (
    <View className="mt-5">
      <View className="mb-3 flex-row items-center rounded-2xl border border-line bg-card px-3">
        <Ionicons name="search" size={18} color="#98A2B3" />
        <TextInput
          value={find}
          onChangeText={setFind}
          placeholder={t("build.search")}
          placeholderTextColor="#98A2B3"
          returnKeyType="search"
          accessibilityRole="search"
          className="ml-2 h-12 flex-1 bg-transparent text-base text-ink"
        />
      </View>
      {!area.place ? (
        <Pressable onPress={area.openPicker} accessibilityRole="button" className="rounded-2xl bg-card px-4 py-3">
          <Text className="text-sm font-semibold text-ink">{t("area.pick")}</Text>
          <Text className="mt-1 text-sm text-muted">{t("area.need")}</Text>
        </Pressable>
      ) : null}
      {error ? <Text className="mt-3 text-sm text-red-600">{error}</Text> : null}
      {loading && shown.length === 0 ? (
        <View className="mt-6 items-center">
          <ActivityIndicator color="#C2410C" />
        </View>
      ) : shown.length === 0 ? (
        <View className="mt-3 rounded-3xl bg-card px-5 py-6">
          <Text className="text-base font-semibold text-ink">{t("city.all_empty")}</Text>
        </View>
      ) : (
        shown.map((card) => <AdCard key={card.id} card={card} />)
      )}
    </View>
  );
}

function Board({
  title,
  actionLabel,
  onPost,
  onMine,
}: {
  title: string;
  actionLabel: string;
  onPost: () => void;
  onMine: () => void;
}) {
  const t = useT();
  return (
    <View>
      <DayHeadBar>
        <Text className="px-1 py-0.5 text-2xl font-bold text-ink">{title}</Text>
      </DayHeadBar>
      <Pressable onPress={onPost} accessibilityRole="button" className="mt-4 flex-row items-center justify-center rounded-full bg-[#C2410C] py-4 active:opacity-90">
        <Ionicons name="add" size={18} color="#FFFFFF" />
        <Text className="ml-2 text-base font-bold text-white">{actionLabel}</Text>
      </Pressable>
      <Pressable onPress={onMine} accessibilityRole="button" className="mt-3 items-center rounded-full bg-[#121212] py-4 active:opacity-90">
        <Text className="text-base font-bold text-white">{t("build.mine")}</Text>
      </Pressable>
    </View>
  );
}

function JobPhotos({ photos }: { photos: string[] }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState<number | null>(null);
  const [near, setNear] = useState(false);
  if (photos.length === 0) return null;
  const uri = index == null ? "" : photos[index] ?? "";
  const frameW = near ? width * 2.4 : width;
  const frameH = near ? height * 1.7 : Math.max(height - insets.top - insets.bottom - 120, 280);
  return (
    <>
      <View className="mt-2 flex-row flex-wrap">
        {photos.map((item, itemIndex) => (
          <Pressable
            key={`${itemIndex}-${item.length}`}
            onPress={() => {
              setNear(false);
              setIndex(itemIndex);
            }}
            accessibilityRole="button"
            accessibilityLabel={t("build.photo")}
          >
            <Image source={{ uri: item }} style={{ width: 72, height: 72, borderRadius: 12, marginRight: 8, marginBottom: 8 }} />
          </Pressable>
        ))}
      </View>
      <Modal visible={index != null} transparent animationType="fade" onRequestClose={() => setIndex(null)}>
        <View className="flex-1 bg-black" style={{ paddingTop: insets.top }}>
          <View className="flex-row items-center justify-between px-4 py-2">
            <Text className="text-sm font-semibold text-white">{index != null && photos.length > 1 ? `${index + 1} / ${photos.length}` : ""}</Text>
            <Pressable onPress={() => setIndex(null)} accessibilityRole="button" accessibilityLabel={t("close")} className="h-10 w-10 items-center justify-center rounded-full bg-white/15">
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
          <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent contentContainerStyle={{ alignItems: "center", justifyContent: "center", minHeight: height * 0.62 }}>
            {uri ? <Image source={{ uri }} resizeMode="contain" style={{ width: frameW, height: frameH }} /> : null}
          </ScrollView>
          <View className="flex-row items-center justify-center px-4" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
            {photos.length > 1 ? (
              <Pressable
                onPress={() => {
                  setNear(false);
                  setIndex((current) => (current == null ? 0 : (current + photos.length - 1) % photos.length));
                }}
                accessibilityRole="button"
                accessibilityLabel={t("build.photo_prev")}
                className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-white/15"
              >
                <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
              </Pressable>
            ) : null}
            <Pressable onPress={() => setNear((value) => !value)} accessibilityRole="button" className="rounded-full bg-card px-5 py-3">
              <Text className="text-sm font-bold text-ink">{near ? t("build.photo_fit") : t("build.photo_near")}</Text>
            </Pressable>
            {photos.length > 1 ? (
              <Pressable
                onPress={() => {
                  setNear(false);
                  setIndex((current) => (current == null ? 0 : (current + 1) % photos.length));
                }}
                accessibilityRole="button"
                accessibilityLabel={t("build.photo_next")}
                className="ml-3 h-11 w-11 items-center justify-center rounded-full bg-white/15"
              >
                <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

function AdCard({ card }: { card: BuilderCard }) {
  const t = useT();
  const night = useNight();
  const digits = card.phone.replace(/\D/g, "");
  const place = [card.region, card.area].filter(Boolean).join(", ");
  const street = card.contactOpen && card.address && card.address !== place ? card.address : "";
  const pay = card.payKind === "deal" ? t("build.pay_deal") : card.price != null ? formatMoney(card.price) : "";
  const term = card.term ? t(`build.term_${card.term}`) : "";
  const meta = [term, card.workers > 0 ? t("build.workers_n", { n: card.workers }) : "", card.experience].filter(Boolean).join(" · ");
  return (
    <View className={`mt-3 rounded-3xl px-4 py-2.5 ${night ? "bg-card" : "bg-[#F3F6E8]"}`}>
      <Text className="text-xs font-semibold uppercase text-[#C2410C]">{card.kind === "job" ? t("build.jobs_title") : t("build.offers_title")}</Text>
      <Text className="mt-1 text-base font-bold text-ink">{tradeLabel(t, card.trade) || card.name}</Text>
      {card.name ? <Text className="mt-1 text-sm text-muted">{card.name}</Text> : null}
      <Text className="mt-2 text-sm leading-5 text-ink">{card.text}</Text>
      <JobPhotos photos={card.photos ?? []} />
      {place ? <Text className="mt-2 text-sm text-muted">{place}</Text> : null}
      {card.kind === "offer" && street ? <Text className="mt-1 text-sm text-ink">{street}</Text> : null}
      {card.kind === "job" && !card.contactOpen ? <Text className="mt-1 text-sm text-muted">{t("build.locked_address")}</Text> : null}
      {card.kind === "job" && card.contactOpen && street ? <Text className="mt-1 text-sm text-ink">{street}</Text> : null}
      {meta ? <Text className="mt-1 text-sm font-semibold text-ink">{meta}</Text> : null}
      {card.contactOpen ? (
        <Pressable
          onPress={() => void Linking.openURL(`tel:+${digits}`)}
          accessibilityRole="button"
          className="mt-3 flex-row items-center self-start rounded-full bg-[#121212] px-4 py-2.5 active:opacity-90"
        >
          <Ionicons name="call" size={16} color="#FFFFFF" />
          <Text className="ml-2 text-sm font-bold text-white">{card.phone}</Text>
        </Pressable>
      ) : (
        <View className={`mt-3 flex-row items-center self-start rounded-full px-4 py-2.5 ${night ? "bg-[#3A3A3A]" : "bg-[#E7E5E4]"}`}>
          <Ionicons name="lock-closed" size={16} color={night ? "#A3A3A3" : "#57534E"} />
          <Text className="ml-2 text-sm font-bold text-ink">{card.phone}</Text>
        </View>
      )}
      {pay ? <Text className="mt-2 self-end text-[21px] font-extrabold text-[#C2410C]">{pay}</Text> : null}
    </View>
  );
}

function AdForm({
  kind,
  draft,
  ownerName,
  ownerPhone,
  ownerToken = "",
  onDone,
}: {
  kind: BuilderKind;
  draft: BuilderCard | null;
  ownerName: string;
  ownerPhone: string;
  ownerToken?: string;
  onDone: () => void;
}) {
  const t = useT();
  const name = draft?.name || ownerName;
  const [phone] = useState(formatUzPhone(ownerPhone));
  const [trade, setTrade] = useState(TRADES.includes(draft?.trade as (typeof TRADES)[number]) ? (draft?.trade ?? "") : draft?.trade ? "other" : "");
  const [custom, setCustom] = useState(draft && !TRADES.includes(draft.trade as (typeof TRADES)[number]) ? draft.trade : "");
  const [experience, setExperience] = useState(draft?.experience ?? "");
  const [region, setRegion] = useState(draft?.region ?? "");
  const [area, setArea] = useState(draft?.area ?? "");
  const [text, setText] = useState(draft?.text ?? "");
  const [price, setPrice] = useState(draft?.price != null ? String(draft.price) : "");
  const [payKind, setPayKind] = useState<BuilderPay>(draft?.payKind || "deal");
  const [term, setTerm] = useState<BuilderTerm>(draft?.term || "day");
  const [workers, setWorkers] = useState(draft?.workers && draft.workers > 0 ? draft.workers : 1);
  const joinedPlace = [draft?.region, draft?.area].filter(Boolean).join(", ");
  const [street, setStreet] = useState(draft && draft.address && draft.address !== joinedPlace ? draft.address : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [photos, setPhotos] = useState<string[]>(() => (draft?.photos?.length ? draft.photos.slice(0, 4) : draft?.photo ? [draft.photo] : []));
  const chosen = trade === "other" ? custom.trim() : trade;
  const tradeName = trade === "other" ? custom.trim() || t("build.other") : trade ? t(`build.t.${trade}`) : "";

  async function addPhoto() {
    if (photos.length >= 4) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(t("build.photo_need"));
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });
    const uri = picked.canceled ? "" : picked.assets[0]?.uri ?? "";
    if (!uri) return;
    try {
      const stored = await uploadJobImage(uri);
      setPhotos((prev) => (prev.length >= 4 ? prev : [...prev, stored]));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("build.photo_big"));
    }
  }

  async function submit() {
    if (chosen.length < 2) {
      setError(t("build.trade"));
      return;
    }
    if (!region || !area) {
      setError(t("build.pick_area"));
      return;
    }
    setBusy(true);
    setError(null);
    const amount = Number(price.replace(/\s/g, ""));
    const payload = {
      kind,
      name,
      phone,
      trade: chosen,
      region,
      area,
      address: kind === "job" && street.trim() ? street.trim() : `${region}, ${area}`,
      text,
      experience: kind === "offer" ? experience : "",
      price: kind === "job" ? (payKind === "fixed" ? amount : null) : price.trim() ? amount : null,
      payKind: kind === "job" ? payKind : price.trim() ? "fixed" : "",
      term: kind === "job" ? term : "",
      workers: kind === "job" ? workers : 0,
      photos: kind === "job" ? photos : [],
      guestToken: kind === "job" ? ownerToken : null,
    };
    try {
      if (draft) await api.updateBuilder(draft.id, ownerPhone || phone, payload);
      else await api.postBuilder(payload);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <Text className="text-2xl font-bold text-ink">{kind === "offer" ? t("build.offer_btn") : t("build.post_job")}</Text>
      <Text className="mt-2 text-sm font-semibold text-ink">{t("profile.using", { name, phone })}</Text>
      <Text className="mb-1 mt-3 text-sm font-medium text-ink">{t("build.trade")}</Text>
      <Pressable
        onPress={() => setTradeOpen((value) => !value)}
        accessibilityRole="button"
        className="flex-row items-center rounded-2xl border border-line bg-card px-3 py-3"
      >
        <Text className={`flex-1 text-base ${tradeName ? "text-ink" : "text-[#98A2B3]"}`}>{tradeName || t("build.trade_ph")}</Text>
        <Ionicons name={tradeOpen ? "chevron-up" : "chevron-down"} size={18} color="#667085" />
      </Pressable>
      {tradeOpen ? (
        <View className="mt-2 overflow-hidden rounded-2xl border border-line bg-card">
          {TRADES.map((item) => (
            <Pressable
              key={item}
              onPress={() => {
                setTrade(item);
                setTradeOpen(false);
              }}
              accessibilityRole="button"
              className="border-b border-line px-3 py-3"
            >
              <Text className={`text-base ${trade === item ? "font-bold text-[#C2410C]" : "text-ink"}`}>{t(`build.t.${item}`)}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => {
              setTrade("other");
              setTradeOpen(false);
            }}
            accessibilityRole="button"
            className="px-3 py-3"
          >
            <Text className={`text-base ${trade === "other" ? "font-bold text-[#C2410C]" : "text-ink"}`}>{t("build.other")}</Text>
          </Pressable>
        </View>
      ) : null}
      {trade === "other" ? <Field label={t("build.other")} value={custom} onChange={setCustom} placeholder={t("build.trade_ph")} /> : null}
      {kind === "job" ? (
        <View className="mt-2">
          <Text className="mb-1 text-sm font-medium text-ink">{t("build.about")}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t("build.about_job")}
            placeholderTextColor="#98A2B3"
            multiline
            className="min-h-[88px] rounded-2xl border border-line bg-card px-3 py-2.5 text-base text-ink"
          />
        </View>
      ) : null}
      {kind === "job" ? (
        <View className="mt-3">
          <Text className="text-sm font-medium text-ink">{t("build.photo")}</Text>
          <Text className="mt-0.5 text-xs text-muted">{t("build.photos_hint")}</Text>
          <View className="mt-2 flex-row flex-wrap">
            {photos.map((uri, index) => (
              <View key={`${index}-${uri.length}`} className="relative mb-2 mr-2">
                <Image source={{ uri }} style={{ width: 72, height: 72, borderRadius: 12 }} />
                <Pressable
                  onPress={() => setPhotos((prev) => prev.filter((_, item) => item !== index))}
                  accessibilityRole="button"
                  accessibilityLabel={t("close")}
                  className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/70"
                >
                  <Ionicons name="close" size={14} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}
            {photos.length < 4 ? (
              <Pressable
                onPress={() => void addPhoto()}
                accessibilityRole="button"
                accessibilityLabel={t("build.photo_add")}
                className="mb-2 h-[72px] w-[72px] items-center justify-center rounded-xl border border-dashed border-[#C2410C] bg-card"
              >
                <Ionicons name="image-outline" size={22} color="#C2410C" />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      {kind === "offer" ? <Field label={t("build.experience")} value={experience} onChange={setExperience} placeholder={t("build.experience_ph")} /> : null}
      <AreaPick region={region} area={area} onChange={(nextRegion, nextArea) => { setRegion(nextRegion); setArea(nextArea); }} />
      {kind === "job" ? <Field label={t("build.street")} value={street} onChange={setStreet} placeholder={t("build.street_ph")} /> : (
        <View className="mt-2">
          <Text className="mb-1 text-sm font-medium text-ink">{t("build.about")}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t("build.about_offer")}
            placeholderTextColor="#98A2B3"
            multiline
            className="min-h-[88px] rounded-2xl border border-line bg-card px-3 py-2.5 text-base text-ink"
          />
        </View>
      )}
      {kind === "job" ? (
        <>
          <Text className="mb-1 mt-3 text-sm font-medium text-ink">{t("build.pay")}</Text>
          <View className="flex-row">
            <Chip label={t("build.pay_deal")} on={payKind === "deal"} onPress={() => setPayKind("deal")} />
            <Chip label={t("build.pay_fixed")} on={payKind === "fixed"} onPress={() => setPayKind("fixed")} />
          </View>
          {payKind === "fixed" ? <Field label={t("build.price_optional")} value={price} onChange={setPrice} placeholder="200000" keyboard="number-pad" /> : null}
          <Text className="mb-1 mt-3 text-sm font-medium text-ink">{t("build.term")}</Text>
          <View className="flex-row flex-wrap">
            <Chip label={t("build.term_day")} on={term === "day"} onPress={() => setTerm("day")} />
            <Chip label={t("build.term_temp")} on={term === "temp"} onPress={() => setTerm("temp")} />
            <Chip label={t("build.term_steady")} on={term === "steady"} onPress={() => setTerm("steady")} />
          </View>
          <Text className="mb-1 mt-3 text-sm font-medium text-ink">{t("build.workers")}</Text>
          <View className="flex-row items-center">
            <Pressable onPress={() => setWorkers((value) => Math.max(1, value - 1))} accessibilityRole="button" className="h-10 w-10 items-center justify-center rounded-xl bg-card">
              <Text className="text-lg font-bold text-ink">-</Text>
            </Pressable>
            <Text className="mx-4 text-base font-bold text-ink">{workers}</Text>
            <Pressable onPress={() => setWorkers((value) => Math.min(50, value + 1))} accessibilityRole="button" className="h-10 w-10 items-center justify-center rounded-xl bg-card">
              <Text className="text-lg font-bold text-ink">+</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Field label={t("build.price_optional")} value={price} onChange={setPrice} placeholder="150000" keyboard="number-pad" />
      )}
      {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
      <Pressable onPress={() => void submit()} disabled={busy} accessibilityRole="button" className={`mt-4 items-center rounded-full py-4 ${busy ? "bg-slate-200" : "bg-[#C2410C] active:opacity-90"}`}>
        <Text className={`text-base font-bold ${busy ? "text-slate-500" : "text-white"}`}>{draft ? t("trip.save") : t("build.send")}</Text>
      </Pressable>
    </View>
  );
}

function MineAds({
  kind,
  phone,
  token = "",
  onEdit,
}: {
  kind: BuilderKind;
  phone: string;
  token?: string;
  onEdit: (card: BuilderCard) => void;
}) {
  const t = useT();
  const night = useNight();
  const [rows, setRows] = useState<BuilderCard[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = phone.replace(/\D/g, "").length >= 12;

  const load = useCallback(async () => {
    if (!ready) {
      setRows([]);
      return;
    }
    try {
      setRows(await api.listMyBuilders(phone, kind, kind === "job" ? token : null));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    }
  }, [kind, phone, ready, t, token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(card: BuilderCard) {
    setBusy(true);
    setError(null);
    try {
      if (card.kind === "job") await api.closeBuilder(card.id, phone, token);
      else await api.deleteBuilder(card.id, phone);
      setConfirmId(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <Text className="text-2xl font-bold text-ink">{t("build.mine")}</Text>
      <Text className="mt-1 text-sm text-muted">{t("build.mine_hint")}</Text>
      <Text className="mt-3 text-base font-semibold text-ink">{formatUzPhone(phone)}</Text>
      {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
      {ready && rows.length === 0 && !error ? <Text className="mt-4 text-sm text-muted">{t("build.mine_empty")}</Text> : null}
      {rows.map((card) => (
        <View key={card.id} className={`mt-3 rounded-3xl px-4 py-2.5 ${night ? "bg-card" : "bg-[#F3F6E8]"}`}>
          <Text className="text-base font-bold text-ink">{tradeLabel(t, card.trade) || card.name}</Text>
          <Text className="mt-1 text-sm text-muted">{[card.region, card.area].filter(Boolean).join(", ")}</Text>
          {card.address ? <Text className="mt-1 text-sm text-ink">{card.address}</Text> : null}
          <JobPhotos photos={card.photos ?? []} />
          <Text className="mt-1 text-sm font-semibold text-ink">{card.phone}</Text>
          {card.status === "filled" ? <Text className="mt-2 text-sm font-semibold text-[#C2410C]">{t("build.closed")}</Text> : null}
          {card.status === "filled" ? null : confirmId === card.id ? (
            <View className="mt-3">
              <Text className="text-sm font-semibold text-ink">{card.kind === "job" ? t("build.found_ask") : t("build.delete_ask")}</Text>
              <View className="mt-2 flex-row">
                <Pressable onPress={() => void remove(card)} disabled={busy} accessibilityRole="button" className="mr-2 flex-1 items-center rounded-2xl bg-[#121212] py-3">
                  <Text className="text-sm font-bold text-white">{card.kind === "job" ? t("build.found") : t("build.delete_yes")}</Text>
                </Pressable>
                <Pressable onPress={() => setConfirmId(null)} disabled={busy} accessibilityRole="button" className="flex-1 items-center rounded-2xl bg-card py-3">
                  <Text className="text-sm font-bold text-ink">{t("no")}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="mt-3 flex-row">
              <Pressable onPress={() => onEdit(card)} accessibilityRole="button" className="mr-2 flex-1 items-center rounded-2xl bg-[#C2410C] py-3">
                <Text className="text-sm font-bold text-white">{t("build.edit")}</Text>
              </Pressable>
              <Pressable onPress={() => setConfirmId(card.id)} accessibilityRole="button" className="flex-1 items-center rounded-2xl bg-card py-3">
                <Text className="text-sm font-bold text-ink">{card.kind === "job" ? t("build.found") : t("build.delete")}</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function AreaPick({ region, area, onChange }: { region: string; area: string; onChange: (region: string, area: string) => void }) {
  const t = useT();
  const groups = placeGroups();
  const [step, setStep] = useState<"closed" | "region" | "area">("closed");
  const places = groups.find((group) => group.region === region)?.places ?? [];
  return (
    <View className="mt-2">
      <Text className="mb-1 text-sm font-medium text-ink">{t("build.region")}</Text>
      <Pressable onPress={() => setStep(step === "region" ? "closed" : "region")} accessibilityRole="button" className="rounded-2xl border border-line bg-card px-3 py-3">
        <Text className={region ? "text-base text-ink" : "text-base text-[#98A2B3]"}>{region || t("build.pick_region")}</Text>
      </Pressable>
      {step === "region" ? (
        <ScrollView className="mt-2 max-h-52 rounded-2xl bg-card" nestedScrollEnabled>
          {groups.map((group) => (
            <Pressable key={group.region} onPress={() => { onChange(group.region, ""); setStep("area"); }} accessibilityRole="button" className="px-3 py-2.5">
              <Text className="text-base text-ink">{group.region}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <Text className="mb-1 mt-2 text-sm font-medium text-ink">{t("build.area")}</Text>
      <Pressable onPress={() => { if (region) setStep(step === "area" ? "closed" : "area"); }} accessibilityRole="button" className="rounded-2xl border border-line bg-card px-3 py-3">
        <Text className={area ? "text-base text-ink" : "text-base text-[#98A2B3]"}>{area || t("build.pick_area")}</Text>
      </Pressable>
      {step === "area" ? (
        <ScrollView className="mt-2 max-h-52 rounded-2xl bg-card" nestedScrollEnabled>
          {places.map((place) => (
            <Pressable key={place.id} onPress={() => { onChange(region, place.name); setStep("closed"); }} accessibilityRole="button" className="px-3 py-2.5">
              <Text className="text-base text-ink">{place.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className={`mb-2 mr-2 rounded-full px-4 py-2 ${on ? "bg-[#C2410C]" : "bg-card"}`}>
      <Text className={`text-sm font-semibold ${on ? "text-white" : "text-ink"}`}>{label}</Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboard,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  keyboard?: "phone-pad" | "number-pad";
}) {
  return (
    <View className="mt-2">
      <Text className="mb-1 text-sm font-medium text-ink">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#98A2B3"
        keyboardType={keyboard}
        accessibilityLabel={label}
        className="rounded-2xl border border-line bg-card px-3 py-2.5 text-base text-ink"
      />
    </View>
  );
}
