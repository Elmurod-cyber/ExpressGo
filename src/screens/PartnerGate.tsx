import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Pressable, Text, TextInput, View } from "react-native";
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "../components/Screen";
import { BrandSheet } from "../components/BrandSheet";
import { BrandMark, BrandWord } from "../components/BrandMark";
import { useNight } from "../services/theme";
import { LegalDocScreen, type LegalDoc } from "../components/LegalDocScreen";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { cardDigits, editCardPhone } from "../services/phoneMask";
import { setSessionToken } from "../services/sessionToken";
import type { PartnerRole } from "../services/partner";
import type { OtpChallenge } from "../types";
import { useHardwareBack } from "../hooks/useHardwareBack";

type Step = "phone" | "telegram" | "role" | "name";
type Channel = "phone" | "telegram";

const choices: PartnerRole[] = ["driver", "courier", "master"];
const CODE_LEN = 5;
const RESEND_MS = 60_000;

export function PartnerGate() {
  const { setPartner, signIn, t } = useSession();
  const night = useNight();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>("phone");
  const [channel, setChannel] = useState<Channel>("phone");
  const [phone, setPhone] = useState("+998 ");
  const [code, setCode] = useState("");
  const [sms, setSms] = useState<OtpChallenge | null>(null);
  const [smsProof, setSmsProof] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [botUser, setBotUser] = useState("");
  const [role, setRole] = useState<PartnerRole | null>(null);
  const [name, setName] = useState("");
  const [serverPhone, setServerPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  const [resendUntil, setResendUntil] = useState(0);
  const [now, setNow] = useState(Date.now());

  function fail(caught: unknown) {
    setError(caught instanceof Error ? caught.message : t("auth.sms_fail"));
  }

  function fullPhone(): string {
    return `+998${cardDigits(phone)}`;
  }

  async function sendSms() {
    const digits = cardDigits(phone);
    if (!agreed || digits.length < 9) return;
    const full = `+998${digits}`;
    setBusy(true);
    setError(null);
    try {
      const challenge = await api.requestOtp({ role: "courier", phone: full });
      setServerPhone(challenge.phone || full);
      setSms(challenge);
      setSmsProof("");
      setCode("");
      const stamp = Date.now();
      setNow(stamp);
      setResendUntil(stamp + RESEND_MS);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  }

  async function confirmSms() {
    if (!sms || code.length < CODE_LEN) return;
    setBusy(true);
    setError(null);
    try {
      const checked = await api.checkPartnerCode({ phone: serverPhone || fullPhone(), code });
      setSmsProof(checked.proof);
      setStep("role");
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  }

  async function startTelegram() {
    const digits = cardDigits(phone);
    if (!agreed || digits.length < 9) return;
    const full = `+998${digits}`;
    setBusy(true);
    setError(null);
    try {
      const gate = await api.authMethod();
      if (gate.mode !== "telegram") {
        setError(t("auth.telegram_off"));
        return;
      }
      const row = await api.beginTelegramSignup({ role: "courier", name: "Kuryer", phone: full });
      setChallengeId(row.id);
      setBotUser(gate.username);
      setStep("telegram");
      await Linking.openURL(`https://t.me/${gate.username}?start=${row.id}`);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  }

  async function openBot() {
    if (!challengeId || !botUser) return;
    await Linking.openURL(`https://t.me/${botUser}?start=${challengeId}`);
  }

  useEffect(() => {
    if (step !== "telegram" || !challengeId) return;
    let stop = false;
    async function poll() {
      try {
        const row = await api.telegramSignupStatus(challengeId!);
        if (stop) return;
        if (row.state === "expired") {
          setError(t("auth.telegram_expired"));
          setStep("phone");
          return;
        }
        if (row.state === "confirmed") setStep("role");
      } catch (caught) {
        if (!stop) setError(caught instanceof Error ? caught.message : t("fail.generic"));
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), 2000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void poll();
    });
    return () => {
      stop = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [step, challengeId, t]);

  useEffect(() => {
    if (resendUntil <= Date.now()) return;
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, [resendUntil]);

  function pick(next: PartnerRole) {
    setRole(next);
    setError(null);
    setStep("name");
  }

  function alreadyRegistered(caught: unknown): boolean {
    return caught instanceof Error && caught.message.includes("ro'yxatdan o'tgan");
  }

  async function openCourier(clean: string) {
    if (challengeId) {
      try {
        await api.register({ role: "courier", name: clean, phone, vehicle: "moto" });
      } catch (caught) {
        if (!alreadyRegistered(caught)) throw caught;
      }
      const session = await api.finishTelegramSignup({ id: challengeId });
      setSessionToken(session.token);
      let account = session.account;
      if (account.name.trim() !== clean) {
        try {
          account = await api.updateProfile(account.id, { name: clean, phone: account.phone });
        } catch {
          account = session.account;
        }
      }
      await signIn(account, session.token);
      return;
    }
    const session = await api.openCourierWithProof({ proof: smsProof, phone: serverPhone || phone, name: clean });
    setSessionToken(session.token);
    let account = session.account;
    if (account.name.trim() !== clean) {
      try {
        account = await api.updateProfile(account.id, { name: clean, phone: account.phone });
      } catch {
        account = session.account;
      }
    }
    await signIn(account, session.token);
  }

  async function finish() {
    if (!role) return;
    const clean = name.trim();
    if (clean.length < 2) {
      setError(t("partner.name_hint"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (role === "courier") {
        await openCourier(clean);
        return;
      }
      if (!challengeId) await api.assertPartnerProof({ proof: smsProof, phone: serverPhone || phone });
      if (role === "driver") {
        const card = await api.registerTripAccount("driver", clean, phone);
        setPartner({
          phone,
          name: clean,
          roles: ["driver"],
          active: "driver",
          driverId: card.id,
          cardId: null,
          gallery: [],
          trade: "",
          about: "",
          avatar: null,
          views: 0,
          calls: 0,
          courierProof: smsProof || undefined,
        });
        return;
      }
      await api.registerMaster(clean, phone);
      setPartner({
        phone,
        name: clean,
        roles: ["master"],
        active: "master",
        driverId: null,
        cardId: null,
        gallery: [],
        trade: "",
        about: "",
        avatar: null,
        views: 0,
        calls: 0,
        courierProof: smsProof || undefined,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  const onHardwareBack = useCallback(() => {
    if (doc) {
      setDoc(null);
      return true;
    }
    if (step === "name") {
      setStep("role");
      setError(null);
      return true;
    }
    if (step === "role") {
      setRole(null);
      setError(null);
      setStep(challengeId ? "telegram" : "phone");
      return true;
    }
    if (step === "telegram") {
      setStep("phone");
      setError(null);
      return true;
    }
    if (sms) {
      setSms(null);
      setCode("");
      setSmsProof("");
      setError(null);
      return true;
    }
    return false;
  }, [doc, step, challengeId, sms]);
  useHardwareBack(onHardwareBack);

  if (doc) return <LegalDocScreen doc={doc} onClose={() => setDoc(null)} />;

  const smsWaiting = channel === "phone" && sms != null;
  const resendWait = Math.max(0, Math.ceil((resendUntil - now) / 1000));
  const canContinue = smsWaiting ? agreed && !busy && code.length >= CODE_LEN : agreed && !busy && cardDigits(phone).length >= 9;

  return (
    <Screen
      surface="bg-canvas"
      keyboardInsets={step === "phone"}
      footer={
        step === "phone" ? (
          <View className="px-5" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
            <View className="rounded-2xl bg-card px-5 py-4">
              {error ? <Text selectable className="mb-3 text-sm text-[#DC4545]">{error}</Text> : null}
              <Pressable
                onPress={() => void (channel === "telegram" ? startTelegram() : smsWaiting ? confirmSms() : sendSms())}
                disabled={!canContinue}
                accessibilityRole="button"
                className={`flex-row items-center justify-center rounded-2xl py-4 ${canContinue ? "bg-[#FF6A00] active:opacity-90" : night ? "bg-raised" : "bg-[#E5E7EB]"}`}
              >
                {channel === "telegram" && !busy ? (
                  <FontAwesome5 name="telegram" brand size={16} color={canContinue ? "#FFFFFF" : "#777F89"} style={{ marginRight: 8 }} />
                ) : null}
                <Text className={`text-base font-semibold ${canContinue ? "text-white" : "text-muted"}`}>
                  {busy ? t("auth.wait") : t("partner.next")}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null
      }
    >
      <StatusBar style={night ? "light" : "dark"} />
      <View className={step === "phone" ? "flex-1 justify-center px-5" : "px-5 pt-8"}>
        <View className="items-center">
          {step === "phone" ? (
            <>
              <Text className="text-center text-[26px] font-bold leading-8 text-ink">{t("auth.welcome")}</Text>
              <View className="-mt-0.5">
                <BrandWord size={38} />
              </View>
              <View className="mt-6">
                <BrandSheet size={88} />
              </View>
            </>
          ) : step === "telegram" ? (
            <BrandMark size={88} />
          ) : (
            <Text className="mt-5 text-center text-2xl font-bold text-ink">{t("partner.hello")}</Text>
          )}
          {step === "phone" ? null : (
            <Text className="mt-2 text-center text-sm text-muted">
              {step === "telegram" ? t("auth.telegram_wait") : step === "role" ? t("partner.ask") : t("partner.name_hint")}
            </Text>
          )}
        </View>

        {step === "phone" ? (
          <View className="mt-8 rounded-2xl bg-card px-5 py-6">
            <View className="mb-3 flex-row rounded-xl bg-canvas p-0.5">
              {(["phone", "telegram"] as const).map((item) => {
                const on = channel === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      setChannel(item);
                      setError(null);
                      if (item === "telegram") {
                        setSms(null);
                        setResendUntil(0);
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    className="flex-1 items-center rounded-[10px] py-1.5"
                    style={on ? { backgroundColor: item === "phone" ? "#FF6A00" : "#2AABEE" } : undefined}
                  >
                    <Text className={`text-sm ${on ? "font-semibold text-white" : "text-muted"}`}>
                      {item === "phone" ? t("auth.phone") : "Telegram"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View className="justify-center rounded-2xl border border-line bg-soft px-4 py-3.5">
              <TextInput
                value={phone}
                onChangeText={(value) => {
                  setPhone((prev) => editCardPhone(value, prev));
                  setSms(null);
                  setSmsProof("");
                  setCode("");
                  setResendUntil(0);
                }}
                keyboardType="phone-pad"
                className="bg-transparent text-base text-ink"
                style={{ fontVariant: ["tabular-nums"], padding: 0 }}
              />
            </View>
            {smsWaiting ? (
              <View className="mt-3">
                <TextInput
                  value={code}
                  onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, CODE_LEN))}
                  keyboardType="number-pad"
                  placeholder="00000"
                  placeholderTextColor="#98A2B3"
                  className="rounded-2xl border border-line bg-soft px-4 py-2.5 text-base text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                />
                <Pressable
                  onPress={() => void sendSms()}
                  disabled={busy || resendWait > 0}
                  accessibilityRole="button"
                  className="mt-2 items-center py-1"
                >
                  <Text className={`text-sm font-semibold ${busy || resendWait > 0 ? "text-muted" : "text-ink"}`}>
                    {resendWait > 0 ? t("auth.resend_wait", { s: resendWait }) : t("auth.resend")}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            <View className="mt-3 flex-row items-start">
              <Pressable
                onPress={() => setAgreed((value) => !value)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: agreed }}
                className={`mt-0.5 h-5 w-5 items-center justify-center rounded-md border ${agreed ? "border-[#FF6A00] bg-[#FF6A00]" : "border-line bg-soft"}`}
              >
                {agreed ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
              </Pressable>
              <Text className="ml-2 flex-1 text-xs leading-5 text-[#98A2B3]">
                {t("auth.consent_before")}
                <Text className="font-semibold text-ink underline" onPress={() => setDoc("terms")}>
                  {t("auth.terms")}
                </Text>
                {t("auth.consent_mid")}
                <Text className="font-semibold text-ink underline" onPress={() => setDoc("privacy")}>
                  {t("auth.privacy")}
                </Text>
                {t("auth.consent_after")}
              </Text>
            </View>
          </View>
        ) : null}

        {step === "telegram" ? (
          <View className="mt-6 rounded-2xl bg-card px-5 py-6">
            {error ? <Text selectable className="mb-3 text-sm text-[#DC4545]">{error}</Text> : null}
            <Pressable
              onPress={() => void openBot()}
              accessibilityRole="button"
              className="items-center rounded-2xl bg-brand py-4 active:opacity-90"
            >
              <Text className="text-base font-semibold text-white">{t("auth.telegram_open")}</Text>
            </Pressable>
          </View>
        ) : null}

        {step === "role" ? (
          <View className="mt-6 gap-3">
            <Text className="text-center text-xs text-muted">{t("partner.role_once")}</Text>
            {choices.map((item) => (
              <Pressable
                key={item}
                onPress={() => pick(item)}
                accessibilityRole="button"
                className="rounded-2xl bg-card px-4 py-4 active:opacity-90"
              >
                <Text className="text-center text-base font-bold text-ink">{t(`partner.${item}`)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {step === "name" ? (
          <View className="mt-6 rounded-2xl bg-card px-5 py-6">
            <Text className="mb-2 text-sm font-medium text-ink">{t("partner.name_title")}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t("auth.name_ph")}
              placeholderTextColor="#98A2B3"
              className="rounded-2xl border border-line bg-soft px-4 py-3.5 text-base text-ink"
            />
            {error ? <Text selectable className="mt-3 text-sm text-[#DC4545]">{error}</Text> : null}
            <Pressable
              onPress={() => void finish()}
              disabled={busy}
              accessibilityRole="button"
              className={`mt-4 items-center rounded-2xl py-4 ${busy ? "bg-slate-200" : "bg-brand active:opacity-90"}`}
            >
              <Text className={`text-base font-semibold ${busy ? "text-slate-500" : "text-white"}`}>{busy ? t("auth.wait") : t("partner.next")}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
