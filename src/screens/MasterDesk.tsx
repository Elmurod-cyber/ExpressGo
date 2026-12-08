import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BrandSheet } from "../components/BrandSheet";
import { DeleteAccountButton } from "../components/DeleteAccountButton";
import { LogoutButton } from "../components/LogoutButton";
import { Screen } from "../components/Screen";
import { RoleSwitcher } from "../components/RoleSwitcher";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { formatMoney } from "../services/money";
import { formatUzPhone } from "../services/phoneMask";
import { pickAvatarPhoto } from "../services/photo";
import { TOPUP_PAY } from "../server/rules";
import { useInk } from "../services/theme";
import type { BuilderCard, MasterPass } from "../types";

export function MasterDesk() {
  const { partner, setPartner, t } = useSession();
  const ink = useInk();
  const [pass, setPass] = useState<MasterPass | null>(null);
  const [card, setCard] = useState<BuilderCard | null>(null);
  const [offers, setOffers] = useState<BuilderCard[]>([]);
  const [editing, setEditing] = useState(false);
  const [profileOpen, setProfileOpen] = useState(true);
  const [trade, setTrade] = useState(partner?.trade ?? "");
  const [about, setAbout] = useState(partner?.about ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!partner) return;
    await api.registerMaster(partner.name, partner.phone);
    const [nextPass, mine, board] = await Promise.all([
      api.masterSubStatus(partner.phone),
      api.listMyBuilders(partner.phone, "offer"),
      api.listBuilders("job", partner.phone),
    ]);
    setPass(nextPass);
    setOffers(board);
    const found = mine.find((item) => item.id === partner.cardId) ?? mine[0] ?? null;
    setCard(found);
    if (found && found.id !== partner.cardId) setPartner({ ...partner, cardId: found.id });
  }, [partner, setPartner]);

  useEffect(() => {
    void load().catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    });
  }, [load, t]);

  const days = pass?.until ? Math.max(0, Math.ceil((pass.until - Date.now()) / 86_400_000)) : 0;
  const gallery = partner?.gallery ?? [];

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
        region: "Andijon",
        area: "Shahrixon",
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

  async function renew() {
    if (!partner) return;
    setBusy(true);
    setError(null);
    try {
      setPass(await api.startMasterSub(partner.phone));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen compact>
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
            <Text className="text-sm font-semibold text-ink">{pass ? formatMoney(pass.price) : ""}</Text>
          </View>
        </View>

        {error ? <Text className="mt-3 text-sm text-[#DC4545]">{error}</Text> : null}

        <View className="mt-3 flex-row gap-2">
          <Pressable onPress={() => setEditing((value) => !value)} accessibilityRole="button" className="flex-1 items-center rounded-2xl bg-card py-3">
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
          <Text className="mt-2 text-sm text-muted">
            {t("master.plan")}
            {pass ? ` (${formatMoney(pass.price)})` : ""}
          </Text>
          <Text className="mt-2 text-xs text-muted">
            {pass?.payPending ? t("profile.sub_pay_wait") : t("profile.sub_pay_hint", { money: formatMoney(pass?.price ?? 0) })}
          </Text>
          <Text className="mt-1 text-xs text-muted">{pass?.payCard ?? TOPUP_PAY.card}</Text>
          <Text className="text-xs text-muted">{pass?.payPhone ?? TOPUP_PAY.phone}</Text>
          <Pressable onPress={() => void renew()} disabled={busy || Boolean(pass?.payPending)} accessibilityRole="button" className="mt-3 items-center rounded-2xl bg-brand py-3.5">
            <Text className="text-center text-sm font-bold text-white">
              {busy ? t("auth.wait") : pass?.payPending ? t("profile.sub_pending") : t("profile.sub_renew")}
            </Text>
          </Pressable>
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
            {offers.length === 0 ? (
              <View className="rounded-2xl bg-card px-4 py-6">
                <Text className="text-sm text-muted">{t("build.empty_job")}</Text>
              </View>
            ) : (
              offers.map((item) => (
                <View key={item.id} className="mb-3 rounded-2xl bg-card px-4 py-4">
                  <Text className="text-base font-bold text-ink">{item.name.toLocaleUpperCase("uz-UZ")}</Text>
                  <Text className="mt-1 text-sm text-muted">{item.trade}{item.area ? ` · ${item.area}` : ""}</Text>
                  {item.text ? <Text className="mt-2 text-sm text-ink">{item.text}</Text> : null}
                </View>
              ))
            )}
          </>
        )}
      </View>
    </Screen>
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
