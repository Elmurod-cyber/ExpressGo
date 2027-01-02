import { useEffect, useRef, useState } from "react";
import { Image, Keyboard, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { compressImage } from "../services/compressImage";
import { useSession, useT } from "../context/Session";
import { ThemeSwitch } from "./ThemeSwitch";
import { AdminEntry } from "./DemoDock";
import { api } from "../services/api";
import { editUzPhone, formatUzPhone } from "../services/phoneMask";
import { keyboardFrameTop, liftAboveKeyboard, useKeyboardOverlap } from "../services/keyboardInset";
import { useNight } from "../services/theme";
import { useHardwareBack } from "../hooks/useHardwareBack";
import type { OtpChallenge } from "../types";

export function ProfilePanel({
  onBack,
  onClose,
  docked = false,
}: {
  onBack?: () => void;
  onClose?: () => void;
  docked?: boolean;
}) {
  const { account, replaceAccount, signOut, pushOn, setPushOn } = useSession();
  const t = useT();
  const night = useNight();
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useHardwareBack(() => {
    if (!account) return false;
    if (editing) {
      setEditing(false);
      return true;
    }
    if (onClose) {
      onClose();
      return true;
    }
    if (onBack) {
      onBack();
      return true;
    }
    return false;
  }, Boolean(account));

  if (!account) return null;

  async function pickPhoto(from: "library" | "camera") {
    setSheet(false);
    const permission =
      from === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(t("profile.photo_need"));
      return;
    }
    const picked =
      from === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: true, aspect: [1, 1] })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: true, aspect: [1, 1] });
    const local = picked.canceled ? "" : picked.assets[0]?.uri ?? "";
    if (!local) return;
    let uri = "";
    try {
      const image = await compressImage(local, 720);
      uri = `data:${image.mime};base64,${image.base64}`;
    } catch {
      setError(t("build.photo_big"));
      return;
    }
    if (uri.length > 400_000) {
      setError(t("build.photo_big"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      replaceAccount(await api.updateProfile(account!.id, { photo: uri }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("saved_fail"));
    } finally {
      setBusy(false);
    }
  }

  const photoMenu = (
    <Modal visible={sheet} transparent animationType="fade" onRequestClose={() => setSheet(false)}>
      <View className="flex-1 justify-end">
        <Pressable accessibilityRole="button" onPress={() => setSheet(false)} className="absolute inset-0 bg-black/50" />
        <View className="px-3 pb-8">
          <View className="overflow-hidden rounded-2xl bg-card">
            <SheetAction icon="images-outline" label={t("profile.photo_gallery")} onPress={() => void pickPhoto("library")} />
            <View className="mx-4 h-px bg-line" />
            <SheetAction icon="camera-outline" label={t("profile.photo_camera")} onPress={() => void pickPhoto("camera")} />
          </View>
          <Pressable
            onPress={() => setSheet(false)}
            accessibilityRole="button"
            className="mt-2 items-center rounded-2xl bg-card py-4 active:opacity-90"
          >
            <Text className="text-base font-bold text-[#FF8A00]">{t("cancel")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );

  if (editing) {
    return (
      <EditProfile
        name={account.name}
        phone={formatUzPhone(account.phone)}
        onCancel={() => setEditing(false)}
        onSaved={() => setEditing(false)}
      />
    );
  }

  const body = (
    <>
      {onBack ? (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("profile.back")} className="mb-3 flex-row items-center self-start">
          <Ionicons name="chevron-back" size={20} color="#FF8A00" />
          <Text className="ml-1 text-sm font-semibold text-[#FF8A00]">{t("profile.back")}</Text>
        </Pressable>
      ) : null}
      <View className="rounded-3xl bg-card px-4 py-3">
        <View className="flex-row items-center">
          <View className="flex-1 pr-3">
            <Text className="text-base font-bold text-ink">{t("profile")}</Text>
            <Text className="text-xs text-muted">{t("profile.sender")}</Text>
          </View>
          <ThemeSwitch compact />
          {onClose ? (
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t("close")}
              className="ml-2 h-8 w-8 items-center justify-center"
            >
              <Ionicons name="close" size={20} color="#667085" />
            </Pressable>
          ) : null}
        </View>

        <View className="mt-4 flex-row items-center">
          <Pressable
            onPress={() => setSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={t("profile")}
            className="h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-canvas"
          >
            {account.photo ? (
              <Image source={{ uri: account.photo }} style={{ width: 56, height: 56 }} />
            ) : (
              <Ionicons name="person-outline" size={26} color="#FF8A00" />
            )}
          </Pressable>
          <Pressable
            onPress={() => setEditing(true)}
            accessibilityRole="button"
            accessibilityLabel={t("profile.edit_title")}
            className="ml-3 min-w-0 flex-1 flex-row items-center"
          >
            <View className="min-w-0 flex-1">
              <Text className="text-lg font-bold text-ink" numberOfLines={1}>
                {account.name}
              </Text>
              <View className="mt-1 flex-row items-center">
                <Ionicons name="call-outline" size={14} color={night ? "#C8C8C8" : "#667085"} />
                <Text className="ml-1 flex-1 text-sm text-muted" numberOfLines={1}>
                  {formatUzPhone(account.phone)}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={night ? "#C8C8C8" : "#98A2B3"} />
          </Pressable>
        </View>
        {error ? <Text className="mt-2 text-xs text-red-600">{error}</Text> : null}
      </View>

      <Text className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-muted">{t("profile.settings")}</Text>
      <View className="overflow-hidden rounded-3xl bg-card">
        <Pressable
          onPress={() => setPushOn(!pushOn)}
          accessibilityRole="switch"
          accessibilityState={{ checked: pushOn }}
          className="flex-row items-center px-4 py-3"
        >
          <View className="flex-1 pr-3">
            <Text className="text-sm font-semibold text-ink">{t("profile.push")}</Text>
            <Text className="text-xs leading-4 text-muted" numberOfLines={2}>
              {pushOn ? t("profile.push_on") : t("profile.push_off")}
            </Text>
          </View>
          <View className={`h-6 w-11 justify-center rounded-full px-0.5 ${pushOn ? "bg-[#12B76A]" : "bg-slate-300"}`}>
            <View className={`h-5 w-5 rounded-full bg-card ${pushOn ? "self-end" : "self-start"}`} />
          </View>
        </Pressable>
        <AdminEntry grouped />
      </View>
      {busy ? <Text className="mt-2 text-xs text-muted">{t("saving")}</Text> : null}
    </>
  );

  async function removeAccount() {
    if (!account || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteAccount(account.id);
      setConfirmDelete(false);
      signOut();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("profile.delete_fail"));
      setDeleting(false);
    }
  }

  const logout = (
    <View className="mt-3">
      <Pressable
        onPress={signOut}
        accessibilityRole="button"
        className="h-12 flex-row items-center justify-center rounded-2xl bg-[#F4F6FB] active:opacity-90"
      >
        <Ionicons name="person-outline" size={18} color="#F04438" />
        <Text className="ml-2 text-base font-semibold text-[#F04438]">{t("logout")}</Text>
      </Pressable>
      <Pressable
        onPress={() => setConfirmDelete(true)}
        accessibilityRole="button"
        className="mt-2 h-12 flex-row items-center justify-center rounded-2xl active:opacity-90"
      >
        <Ionicons name="trash-outline" size={18} color="#F04438" />
        <Text className="ml-2 text-base font-semibold text-[#F04438]">{t("profile.delete")}</Text>
      </Pressable>
      <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={() => setConfirmDelete(false)}>
        <Pressable onPress={() => (deleting ? undefined : setConfirmDelete(false))} className="flex-1 items-center justify-center bg-black/40 px-6">
          <Pressable className="w-full rounded-3xl bg-card px-5 py-5">
            <Text className="text-lg font-bold text-ink">{t("profile.delete_title")}</Text>
            <Text className="mt-2 text-sm leading-5 text-muted">{t("profile.delete_body")}</Text>
            <Pressable
              onPress={() => void removeAccount()}
              disabled={deleting}
              accessibilityRole="button"
              className="mt-5 items-center rounded-2xl bg-[#F04438] py-3 active:opacity-90"
            >
              <Text className="text-base font-semibold text-white">{deleting ? t("saving") : t("profile.delete_ok")}</Text>
            </Pressable>
            <Pressable
              onPress={() => setConfirmDelete(false)}
              disabled={deleting}
              accessibilityRole="button"
              className="mt-2 items-center py-3"
            >
              <Text className="text-base font-semibold text-ink">{t("cancel")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );

  if (!docked) {
    return (
      <View>
        {body}
        {logout}
        {photoMenu}
      </View>
    );
  }

  return (
    <View className="min-h-0 flex-1">
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {body}
      </ScrollView>
      <View className="pt-2">{logout}</View>
      {photoMenu}
    </View>
  );
}

function EditProfile({
  name,
  phone,
  onCancel,
  onSaved,
}: {
  name: string;
  phone: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { account, replaceAccount } = useSession();
  const t = useT();
  const night = useNight();
  const [draftName, setDraftName] = useState(name);
  const [draftPhone, setDraftPhone] = useState(phone);
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const phoneChanged = draftPhone.replace(/\D/g, "") !== phone.replace(/\D/g, "");
  const overlap = useKeyboardOverlap();
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  useHardwareBack(() => {
    if (challenge) {
      setChallenge(null);
      setCode("");
      return true;
    }
    onCancel();
    return true;
  });
  useEffect(() => {
    let first: ReturnType<typeof setTimeout> | undefined;
    let again: ReturnType<typeof setTimeout> | undefined;
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      const top = keyboardFrameTop(event);
      const run = () => liftAboveKeyboard(scrollRef.current, scrollY.current, top, 140);
      clearTimeout(first);
      clearTimeout(again);
      first = setTimeout(run, 80);
      again = setTimeout(run, 320);
    });
    return () => {
      clearTimeout(first);
      clearTimeout(again);
      show.remove();
    };
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function save() {
    if (!account || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (!phoneChanged) {
        replaceAccount(await api.updateProfile(account.id, { name: draftName }));
        onSaved();
        return;
      }
      setChallenge(await api.requestPhoneChange(draftPhone));
      setCode("");
      setWait(60);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("saved_fail"));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!challenge || busy) return;
    setBusy(true);
    setError(null);
    try {
      replaceAccount(await api.confirmPhoneChange({ phone: challenge.phone, code, name: draftName }));
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("otp.fail"));
      setBusy(false);
    }
  }

  return (
    <ScrollView
      ref={scrollRef}
      className="min-h-0 flex-1"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      onScroll={(event) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={16}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: overlap }}
    >
    <View className="min-h-0 flex-1">
      <View className="mb-4 flex-row items-center">
        <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel={t("profile.back")} className="h-10 w-10 items-center justify-center">
          <Ionicons name="chevron-back" size={22} color="#FF8A00" />
        </Pressable>
        <Text className="flex-1 text-center text-base font-bold text-ink">{t("profile.edit_title")}</Text>
        <View className="h-10 w-10" />
      </View>
      <Text className="mb-1 text-xs font-medium text-muted">{t("auth.name")}</Text>
      <TextInput
        value={draftName}
        onChangeText={setDraftName}
        placeholder={t("auth.name_ph")}
        placeholderTextColor="#98A2B3"
        className="h-12 rounded-xl border border-line bg-card px-3 text-base text-ink"
      />
      <Text className="mb-1 mt-3 text-xs font-medium text-muted">{t("auth.phone")}</Text>
      <TextInput
        value={draftPhone}
        onChangeText={(value) => {
          setChallenge(null);
          setDraftPhone((prev) => editUzPhone(value, prev));
        }}
        placeholder="+998"
        placeholderTextColor="#98A2B3"
        keyboardType="phone-pad"
        editable={!challenge}
        className="h-12 rounded-xl border border-line bg-card px-3 text-base text-ink"
      />
      <Text className="mt-2 text-xs text-muted">{t("profile.phone_hint")}</Text>
      {challenge ? (
        <View className="mt-4">
          <Text className="text-sm font-semibold text-ink">{t("otp.title")}</Text>
          <Text className="mt-1 text-xs text-muted">{t("otp.body", { phone: formatUzPhone(challenge.phone) })}</Text>
          <TextInput
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 5))}
            placeholder="00000"
            placeholderTextColor="#98A2B3"
            keyboardType="number-pad"
            className="mt-2 h-12 rounded-xl border border-line bg-card px-3 text-base text-ink"
          />
        </View>
      ) : null}
      {error ? <Text className="mt-2 text-xs text-red-600">{error}</Text> : null}
      <View className={overlap > 0 ? "mt-6" : "mt-auto pt-6"}>
        <Pressable
          onPress={() => void (challenge ? confirm() : save())}
          disabled={busy || (challenge ? code.length < 5 : false)}
          accessibilityRole="button"
          className={`h-12 items-center justify-center rounded-xl ${busy || (challenge && code.length < 5) ? "bg-slate-200" : "bg-[#FF8A00] active:opacity-90"}`}
        >
          <Text className={`text-base font-bold ${busy || (challenge && code.length < 5) ? "text-slate-500" : "text-[#171717]"}`}>
            {busy ? t("saving") : challenge ? t("otp.ok") : phoneChanged ? t("otp.title") : t("save")}
          </Text>
        </Pressable>
        {challenge ? (
          <Pressable onPress={() => void save()} disabled={busy || wait > 0} accessibilityRole="button" className="mt-2 items-center py-2">
            <Text className={`text-sm font-semibold ${wait > 0 ? "text-muted" : "text-ink"}`}>
              {wait > 0 ? t("otp.resend_in", { n: wait }) : t("otp.resend")}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          className={`mt-2 h-12 items-center justify-center rounded-xl border ${night ? "border-[#3A3A3A]" : "border-line"}`}
        >
          <Text className="text-base font-semibold text-ink">{t("cancel")}</Text>
        </Pressable>
      </View>
    </View>
    </ScrollView>
  );
}

function SheetAction({
  icon,
  label,
  onPress,
}: {
  icon: "images-outline" | "camera-outline";
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="flex-row items-center px-4 py-4 active:opacity-80">
      <Ionicons name={icon} size={22} color="#FF8A00" />
      <Text className="ml-3 text-base font-semibold text-ink">{label}</Text>
    </Pressable>
  );
}
