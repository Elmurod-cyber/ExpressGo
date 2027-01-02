import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandSheet } from "../components/BrandSheet";
import { DeleteAccountButton } from "../components/DeleteAccountButton";
import { LogoutButton } from "../components/LogoutButton";
import { Screen } from "../components/Screen";
import { RoleSwitcher } from "../components/RoleSwitcher";
import { SupportContact } from "../components/SupportContact";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { callPhone, openPhoneTelegram, phoneCanDial } from "../services/contact";
import { formatUzPhone } from "../services/phoneMask";
import { pickAvatarPhoto } from "../services/photo";
import { placeGroups } from "../server/places";
import { useInk } from "../services/theme";
import type { BuilderCard, MasterPass } from "../types";
import { useHardwareBack } from "../hooks/useHardwareBack";

const BOARD_POLL_MS = 45_000;

export function MasterDesk() {
  const { partner, setPartner, t } = useSession();
  const ink = useInk();
  const insets = useSafeAreaInsets();
  const partnerRef = useRef(partner);
  partnerRef.current = partner;
  const [pass, setPass] = useState<MasterPass | null>(null);
  const [card, setCard] = useState<BuilderCard | null>(null);
  const [offers, setOffers] = useState<BuilderCard[]>([]);
  const [editing, setEditing] = useState(false);
  const [profileOpen, setProfileOpen] = useState(true);
  const [trade, setTrade] = useState(partner?.trade ?? "");
  const [about, setAbout] = useState(partner?.about ?? "");
  const [region, setRegion] = useState("");
  const [area, setArea] = useState("");
  const [pickingArea, setPickingArea] = useState<"region" | "area" | null>(null);
  const [openRegion, setOpenRegion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const current = partnerRef.current;
    if (!current) return;
    await api.registerMaster(current.name, current.phone);
    const [nextPass, mine, board] = await Promise.all([
      api.masterSubStatus(current.phone),
      api.listMyBuilders(current.phone, "offer"),
      api.listBuilders("job", current.phone),
    ]);
    setPass(nextPass);
    setOffers(board);
    const found = mine.find((item) => item.id === current.cardId) ?? mine[0] ?? null;
    setCard(found);
    if (found && found.id !== current.cardId) setPartner({ ...current, cardId: found.id });
  }, [setPartner]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setRefreshing(false);
    }
  }, [load, t]);

  useEffect(() => {
    void load().catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    });
  }, [load, partner?.phone, t]);

  useEffect(() => {
    if (!profileOpen) {
      void load().catch(() => undefined);
    }
  }, [profileOpen, load]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void load().catch(() => undefined);
    }, BOARD_POLL_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void load().catch(() => undefined);
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [load]);

  const days = pass?.until ? Math.max(0, Math.ceil((pass.until - Date.now()) / 86_400_000)) : 0;
  const gallery = partner?.gallery ?? [];
  const placeLabel = [card?.region, card?.area].filter(Boolean).join(" · ");

  const onHardwareBack = useCallback(() => {
    if (editing) {
      setEditing(false);
      return true;
    }
    if (profileOpen) {
      setProfileOpen(false);
      return true;
    }
    return false;
  }, [editing, profileOpen]);
  useHardwareBack(onHardwareBack);

  function startEdit() {
    if (!editing) {
      setTrade(partner?.trade || card?.trade || "");
      setAbout(partner?.about || card?.text || "");
      setRegion(card?.region ?? "");
      setArea(card?.area ?? "");
    }
    setEditing((value) => !value);
  }

  async function saveProfile() {
    if (!partner) return;
    const cleanTrade = trade.trim();
    const cleanAbout = about.trim();
    if (cleanTrade.length < 2 || cleanAbout.length < 8) {
      setError(t("master.need_about"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const input = {
        kind: "offer" as const,
        name: partner.name,
        phone: partner.phone,
        trade: cleanTrade,
        text: cleanAbout,
        photo: partner.avatar,
        region: region.trim(),
        area: area.trim(),
      };
      const saved = partner.cardId
        ? await api.updateBuilder(partner.cardId, partner.phone, input)
        : await api.postBuilder(input);
      setCard(saved);
      setPartner({ ...partner, cardId: saved.id, trade: cleanTrade, about: cleanAbout });
      setEditing(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function addPhoto() {
    if (!partner || gallery.length >= 8) return;
    setError(null);
    try {
      const uri = await pickAvatarPhoto();
      if (!uri) return;
      const nextGallery = [...gallery, uri];
      const avatar = partner.avatar ?? uri;
      setPartner({ ...partner, gallery: nextGallery, avatar });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    }
  }

  function removePhoto(index: number) {
    if (!partner) return;
    const nextGallery = gallery.filter((_, item) => item !== index);
    setPartner({ ...partner, gallery: nextGallery, avatar: partner.avatar && nextGallery.includes(partner.avatar) ? partner.avatar : nextGallery[0] ?? null });
  }

  return (
    <Screen compact refreshing={refreshing} onRefresh={() => void refresh()}>
      <View className="px-4 pb-8 pt-3">
        {profileOpen ? (
          <Pressable
            onPress={() => setProfileOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t("master.back")}
            className="mb-3 flex-row items-center self-start py-1"
          >
            <Ionicons name="chevron-back" size={22} color={ink} />
            <Text className="text-base font-bold text-ink">{t("master.back")}</Text>
          </Pressable>
        ) : (
          <View className="mb-3 flex-row items-center">
            <BrandSheet />
            <View className="ml-3 flex-1">
              <Text className="text-xl font-bold text-ink">{t("master.board")}</Text>
              <Text className="text-sm font-bold text-ink">{partner?.name?.toLocaleUpperCase("uz-UZ")}</Text>
            </View>
            <Pressable
              onPress={() => void refresh()}
              accessibilityRole="button"
              accessibilityLabel={t("master.refresh")}
              className="mr-2 h-10 w-10 items-center justify-center rounded-full bg-card"
            >
              <Ionicons name="refresh" size={18} color={ink} />
            </Pressable>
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
        {profileOpen ? (
        <>
        <View className="rounded-2xl bg-card px-4 py-4">
          <View className="flex-row items-center">
            {partner?.avatar ? (
              <Image source={{ uri: partner.avatar }} style={{ width: 56, height: 56, borderRadius: 28 }} />
            ) : (
              <View className="h-14 w-14 items-center justify-center rounded-full bg-canvas">
                <Ionicons name="person" size={26} color="#667085" />
              </View>
            )}
            <View className="ml-3 flex-1">
              <Text className="text-lg font-bold text-ink">{partner?.name?.toLocaleUpperCase("uz-UZ")}</Text>
              <Text className="text-sm text-muted">{partner?.trade || t("master.trade")}</Text>
              {placeLabel ? <Text className="text-sm text-muted">{placeLabel}</Text> : null}
              {partner?.phone ? <Text className="text-sm text-muted">{formatUzPhone(partner.phone)}</Text> : null}
            </View>
            <Pressable onPress={() => setProfileOpen(false)} accessibilityRole="button" accessibilityLabel={t("close")}>
              <Ionicons name="close" size={22} color={ink} />
            </Pressable>
          </View>
          <View className="mt-3 flex-row">
            <Text className="flex-1 text-sm font-semibold text-[#16A36A]">
              {pass?.active ? t("master.days", { n: days }) : t("master.inactive")}
            </Text>
          </View>
        </View>

        {error ? <Text className="mt-3 text-sm text-[#DC4545]">{error}</Text> : null}

        <View className="mt-3 flex-row gap-2">
          <Pressable onPress={startEdit} accessibilityRole="button" className="flex-1 items-center rounded-2xl bg-card py-3">
            <Text className="text-xs font-bold text-ink">{t("master.edit")}</Text>
          </Pressable>
          <Pressable onPress={() => void addPhoto()} accessibilityRole="button" className="flex-1 items-center rounded-2xl bg-card py-3">
            <Text className="text-xs font-bold text-ink">{t("master.gallery")}</Text>
          </Pressable>
        </View>

        {editing ? (
          <View className="mt-3 rounded-2xl bg-card px-4 py-4">
            <Text className="text-sm font-medium text-ink">{t("master.trade")}</Text>
            <TextInput value={trade} onChangeText={setTrade} placeholder="Santexnika" placeholderTextColor="#98A2B3" className="mt-2 rounded-2xl border border-line bg-soft px-3 py-3 text-base text-ink" />
            <Text className="mt-3 text-sm font-medium text-ink">{t("master.about")}</Text>
            <TextInput
              value={about}
              onChangeText={setAbout}
              multiline
              placeholder={t("master.about")}
              placeholderTextColor="#98A2B3"
              className="mt-2 min-h-[88px] rounded-2xl border border-line bg-soft px-3 py-3 text-base text-ink"
            />
            <Text className="mt-3 text-sm font-medium text-ink">{t("master.area")}</Text>
            <View className="mt-2 flex-row gap-2">
              <Pressable onPress={() => setPickingArea("region")} accessibilityRole="button" className="flex-1 rounded-2xl bg-canvas px-3 py-3">
                <Text className="text-xs text-muted">{t("build.region")}</Text>
                <Text className="mt-1 text-sm font-bold text-ink">{region || t("master.area_none")}</Text>
              </Pressable>
              <Pressable onPress={() => setPickingArea("area")} accessibilityRole="button" className="flex-1 rounded-2xl bg-canvas px-3 py-3">
                <Text className="text-xs text-muted">{t("build.area")}</Text>
                <Text className="mt-1 text-sm font-bold text-ink">{area || t("master.area_none")}</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => void saveProfile()} disabled={busy} accessibilityRole="button" className="mt-3 items-center rounded-2xl bg-brand py-3">
              <Text className="font-bold text-white">{busy ? t("auth.wait") : t("master.save")}</Text>
            </Pressable>
          </View>
        ) : null}

        <View className="mt-3 rounded-2xl bg-card px-4 py-4">
          <Text className="text-sm font-bold text-ink">{t("master.stats")}</Text>
          <Stat label={t("master.views")} value={t("master.people", { n: partner?.views ?? 0 })} />
          <Stat label={t("master.calls")} value={t("master.people", { n: partner?.calls ?? 0 })} />
          <Stat
            label={t("master.rating")}
            value={card?.stars != null ? `${card.stars.toFixed(1)} (${t("master.reviews", { n: card.ratingCount })})` : "—"}
          />
        </View>

        <View className="mt-3 rounded-2xl bg-card px-4 py-4">
          <Text className="text-sm font-bold text-ink">
            {t("master.works")} ({gallery.length}/8)
          </Text>
          <View className="mt-3 flex-row flex-wrap gap-2">
            <Pressable onPress={() => void addPhoto()} accessibilityRole="button" className="h-20 w-20 items-center justify-center rounded-2xl bg-canvas">
              <Text className="px-1 text-center text-[11px] font-semibold text-ink">{t("master.add_photo")}</Text>
            </Pressable>
            {gallery.map((uri, index) => (
              <View key={`${index}-${uri.slice(0, 24)}`} className="h-20 w-20">
                <Image source={{ uri }} style={{ width: 80, height: 80, borderRadius: 16 }} />
                <Pressable
                  onPress={() => removePhoto(index)}
                  accessibilityRole="button"
                  accessibilityLabel={t("close")}
                  className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-card"
                >
                  <Ionicons name="trash" size={12} color="#DC4545" />
                </Pressable>
              </View>
            ))}
          </View>
        </View>

        <View className="mt-3 rounded-2xl bg-card px-4 py-4">
          <Text className="text-sm font-bold text-ink">{t("master.sub")}</Text>
          <SupportContact />
        </View>
        <RoleSwitcher />
        <Text className="mb-2 mt-5 text-sm font-bold text-ink">{t("profile.section_account")}</Text>
        <View className="rounded-2xl bg-card px-4 py-2">
          <LogoutButton />
          {partner?.phone ? <DeleteAccountButton phone={partner.phone} /> : null}
        </View>
        </>
        ) : (
          <>
            {error ? <Text className="mb-3 text-sm text-[#DC4545]">{error}</Text> : null}
            <View className="mb-3 rounded-2xl bg-card px-4 py-3">
              <Text className="text-sm leading-5 text-muted">{t("master.care_note")}</Text>
            </View>
            {offers.length === 0 ? (
              <View className="rounded-2xl bg-card px-4 py-6">
                <Text className="text-sm text-muted">{t("build.empty_job")}</Text>
              </View>
            ) : (
              offers.map((item) => <JobCard key={item.id} item={item} />)
            )}
          </>
        )}
      </View>
      <Modal
        visible={pickingArea != null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          if (openRegion) {
            setOpenRegion(null);
            return;
          }
          setPickingArea(null);
        }}
      >
        <View className={Platform.OS === "web" ? "flex-1 items-center" : "flex-1"}>
          <View className={Platform.OS === "web" ? "h-full w-full max-w-md flex-1" : "flex-1"}>
            <Pressable
              onPress={() => {
                setPickingArea(null);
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
                <Text className="mb-3 px-4 text-lg font-bold text-ink">{pickingArea === "region" ? t("build.region") : t("build.area")}</Text>
                <ScrollView>
                  <Pressable
                    onPress={() => {
                      if (pickingArea === "region") {
                        setRegion("");
                        setArea("");
                      } else {
                        setArea("");
                      }
                      setPickingArea(null);
                      setOpenRegion(null);
                    }}
                    accessibilityRole="button"
                    className="border-t border-line px-4 py-3"
                  >
                    <Text className="text-sm font-semibold text-ink">{t("master.area_none")}</Text>
                  </Pressable>
                  {placeGroups().map((group) => {
                    const open = pickingArea === "area" ? group.region === (region || openRegion) : openRegion === group.region;
                    if (pickingArea === "area" && region && group.region !== region) return null;
                    return (
                      <View key={group.region}>
                        {pickingArea === "region" ? (
                          <Pressable
                            onPress={() => {
                              setRegion(group.region);
                              if (area && !group.places.some((place) => place.name === area)) setArea("");
                              setPickingArea(null);
                              setOpenRegion(null);
                            }}
                            accessibilityRole="button"
                            className={`border-t border-line px-4 py-3 ${region === group.region ? "bg-brand" : "bg-card"}`}
                          >
                            <Text className={`text-sm font-semibold ${region === group.region ? "text-white" : "text-ink"}`}>{group.region}</Text>
                          </Pressable>
                        ) : (
                          <>
                            {!region ? (
                              <Pressable
                                onPress={() => setOpenRegion(open ? null : group.region)}
                                accessibilityRole="button"
                                className="flex-row items-center border-t border-line bg-canvas px-4 py-3"
                              >
                                <Text className="flex-1 text-base font-bold text-ink">{group.region}</Text>
                                <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color="#667085" />
                              </Pressable>
                            ) : null}
                            {open || region === group.region
                              ? group.places.map((place) => (
                                  <Pressable
                                    key={place.id}
                                    onPress={() => {
                                      setRegion(place.region);
                                      setArea(place.name);
                                      setPickingArea(null);
                                      setOpenRegion(null);
                                    }}
                                    accessibilityRole="button"
                                    className={`border-t border-line px-4 py-3 ${area === place.name ? "bg-brand" : "bg-card"}`}
                                  >
                                    <Text className={`text-sm font-semibold ${area === place.name ? "text-white" : "text-ink"}`}>{place.name}</Text>
                                  </Pressable>
                                ))
                              : null}
                          </>
                        )}
                      </View>
                    );
                  })}
                </ScrollView>
              </Pressable>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function JobCard({ item }: { item: BuilderCard }) {
  const { t } = useSession();
  const open = item.contactOpen && phoneCanDial(item.phone);
  const place = [item.region, item.area].filter(Boolean).join(" · ");
  return (
    <View className="mb-3 rounded-2xl bg-card px-4 py-4">
      <Text className="text-base font-bold text-ink">{item.name.toLocaleUpperCase("uz-UZ")}</Text>
      <Text className="mt-1 text-sm text-muted">{[item.trade, place].filter(Boolean).join(" · ")}</Text>
      {item.text ? <Text className="mt-2 text-sm text-ink">{item.text}</Text> : null}
      {item.phone ? (
        <Text className="mt-2 text-sm font-semibold text-ink">{item.phone.includes("*") ? item.phone : formatUzPhone(item.phone)}</Text>
      ) : null}
      {!item.contactOpen ? <Text className="mt-1 text-xs text-muted">{t("build.sub_off")}</Text> : null}
      {open ? (
        <View className="mt-3 gap-2">
          <Pressable
            onPress={() => void callPhone(item.phone)}
            accessibilityRole="button"
            accessibilityLabel={t("support.call")}
            className="items-center rounded-2xl bg-brand py-3 active:opacity-90"
          >
            <View className="flex-row items-center">
              <Ionicons name="call-outline" size={16} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-bold text-white">{t("support.call")}</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => void openPhoneTelegram(item.phone)}
            accessibilityRole="button"
            accessibilityLabel={t("master.telegram")}
            className="items-center rounded-2xl border border-line bg-canvas py-3 active:opacity-90"
          >
            <View className="flex-row items-center">
              <FontAwesome5 name="telegram" brand size={16} color="#229ED9" />
              <Text className="ml-2 text-sm font-bold text-ink">{t("master.telegram")}</Text>
            </View>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="mt-3 flex-row items-center">
      <Text className="flex-1 pr-3 text-sm text-muted">{label}</Text>
      <Text className="text-sm font-semibold text-ink">{value}</Text>
    </View>
  );
}
