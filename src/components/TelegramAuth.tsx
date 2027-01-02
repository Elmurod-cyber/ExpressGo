import { useEffect, useRef, useState } from "react";
import { AppState, Keyboard, Linking, Pressable, Text, TextInput, View } from "react-native";
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "./Screen";
import { BrandMark, BrandWord } from "./BrandMark";
import { useSession, useT } from "../context/Session";
import { api } from "../services/api";
import { cardDigits, editCardPhone } from "../services/phoneMask";
import { useKeyboardOverlap } from "../services/keyboardInset";
import { useHardwareBack } from "../hooks/useHardwareBack";
import type { OtpChallenge, Role } from "../types";

type Step = "form" | "wait";
type LegalDoc = "terms" | "privacy";
type Gate = "phone" | "telegram";

type TelegramAuthProps = {
  role: Role;
  username: string;
  onBack: () => void;
};

export function TelegramAuth({ role, username, onBack }: TelegramAuthProps) {
  const { signIn } = useSession();
  const t = useT();
  const insets = useSafeAreaInsets();
  const overlap = useKeyboardOverlap();
  const [step, setStep] = useState<Step>("form");
  const [phone, setPhone] = useState("+998 ");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  const [gate, setGate] = useState<Gate>("phone");
  const [otp, setOtp] = useState<OtpChallenge | null>(null);
  const [code, setCode] = useState("");
  const finishing = useRef(false);
  const [wait, setWait] = useState(0);
  const digits = cardDigits(phone);
  const canContinue = !busy && digits.length >= 9 && agreed;
  const codeNeed = 5;
  const telegramOn = username.trim().length > 0;

  function pickGate(next: Gate) {
    setGate(next);
    setOtp(null);
    setCode("");
    setError(null);
  }

  async function openBot(id: string) {
    await Linking.openURL(`https://t.me/${username}?start=${id}`);
  }

  async function startPhone(resend = false) {
    if (!resend && !canContinue) return;
    if (resend && wait > 0) return;
    setBusy(true);
    setError(null);
    try {
      const phone = `998${digits}`;
      try {
        await api.register({ role, name: "Mijoz", phone });
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : "";
        if (!message.includes("ro'yxatdan o'tgan")) throw caught;
      }
      setOtp(await api.requestOtp({ role, phone }));
      setCode("");
      setWait(60);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("auth.fail_login"));
    } finally {
      setBusy(false);
    }
  }

  async function confirmPhone() {
    if (!otp || code.length < codeNeed) return;
    setBusy(true);
    setError(null);
    try {
      const session = await api.verifyOtp({ role, phone: otp.phone, code });
      await signIn(session.account, session.token);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("otp.fail"));
    } finally {
      setBusy(false);
    }
  }

  async function startTelegram() {
    if (!canContinue) return;
    setBusy(true);
    setError(null);
    try {
      const row = await api.beginTelegramSignup({ role, name: "Mijoz", phone: `998${digits}` });
      finishing.current = false;
      setChallengeId(row.id);
      setStep("wait");
      await openBot(row.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("auth.fail_signup"));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (step !== "wait" || !challengeId) return;
    let stop = false;
    async function poll() {
      if (finishing.current) return;
      try {
        const row = await api.telegramSignupStatus(challengeId!);
        if (stop || finishing.current) return;
        if (row.state === "expired") {
          setError(t("otp.fail"));
          setStep("form");
          return;
        }
        if (row.state !== "confirmed") return;
        finishing.current = true;
        const session = await api.finishTelegramSignup({ id: challengeId! });
        if (!stop) await signIn(session.account, session.token);
      } catch (caught) {
        finishing.current = false;
        if (!stop) setError(caught instanceof Error ? caught.message : t("auth.fail_login"));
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
  }, [step, challengeId, signIn, t]);

  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);
  const bottom = (keyboard ? 8 : Math.max(insets.bottom, 16)) + overlap;
  const phoneReady = gate === "phone" && otp ? code.length >= codeNeed : canContinue;
  const footerDisabled = step === "form" && !phoneReady;

  useHardwareBack(() => {
    if (doc) {
      setDoc(null);
      return true;
    }
    if (step === "wait") {
      setStep("form");
      return true;
    }
    if (otp) {
      setOtp(null);
      setCode("");
      return true;
    }
    onBack();
    return true;
  });

  if (doc) {
    const title = doc === "terms" ? t("auth.terms_title") : t("auth.privacy_title");
    const body = doc === "terms" ? t("auth.terms_body") : t("auth.privacy_body");
    return (
      <Screen compact>
        <View className="px-5 pb-10 pt-2">
          <Pressable onPress={() => setDoc(null)} accessibilityRole="button" accessibilityLabel={t("close")} className="h-10 w-10 items-center justify-center">
            <Ionicons name="chevron-back" size={22} color="#98A2B3" />
          </Pressable>
          <Text className="mt-4 text-2xl font-bold text-ink">{title}</Text>
          <Text className="mt-4 text-base leading-6 text-ink">{body}</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      keyboardInsets={false}
      footer={
        <View className="px-5" style={{ paddingBottom: bottom }}>
          <View className={`rounded-[28px] bg-card px-5 ${keyboard ? "py-2" : "py-4"}`}>
            {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}
            <Pressable
              onPress={
                step === "wait" && challengeId
                  ? () => void openBot(challengeId)
                  : gate === "phone"
                    ? otp
                      ? () => void confirmPhone()
                      : () => void startPhone(false)
                    : () => void startTelegram()
              }
              disabled={footerDisabled}
              accessibilityRole="button"
              className={`items-center rounded-2xl ${keyboard ? "py-3" : "py-4"} ${footerDisabled ? "bg-slate-200" : "bg-[#121212] active:opacity-90"}`}
            >
              <View className="flex-row items-center">
                {step === "form" && gate === "telegram" && !busy ? (
                  <FontAwesome5 name="telegram" brand size={16} color={footerDisabled ? "#64748B" : "#FFFFFF"} style={{ marginRight: 8 }} />
                ) : null}
                <Text className={`text-base font-semibold ${footerDisabled ? "text-slate-500" : "text-white"}`}>
                  {busy ? t("auth.wait") : step === "wait" ? t("auth.telegram_open") : otp ? t("otp.ok") : t("auth.telegram")}
                </Text>
              </View>
            </Pressable>
          </View>
        </View>
      }
    >
      <View className="flex-1 px-5 pt-2">
        <View className="flex-row justify-end">
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("close")} className="h-10 w-10 items-center justify-center">
            <Ionicons name="close" size={22} color="#98A2B3" />
          </Pressable>
        </View>
        <View className={`flex-1 ${keyboard ? "justify-start" : "justify-center"}`}>
        <View className="items-center">
          {step === "wait" ? (
            <>
              <BrandMark size={88} />
              <Text className="mt-6 text-center text-sm text-muted">{t("auth.telegram_wait")}</Text>
            </>
          ) : (
            <>
              <Text className="text-center font-bold text-ink" style={{ fontSize: keyboard ? 20 : 26, lineHeight: keyboard ? 24 : 30 }}>
                {t("auth.welcome")}
              </Text>
              <View className="-mt-0.5">
                <BrandWord size={keyboard ? 28 : 38} />
              </View>
              <View className={keyboard ? "mt-2" : "mt-6"}>
                <BrandMark size={keyboard ? 48 : 88} />
              </View>
            </>
          )}
        </View>
        {step === "form" ? (
          <View className={`${keyboard ? "mt-2 px-4 py-3" : "mt-8 px-5 py-6"} rounded-[28px] bg-card`}>
            {telegramOn ? (
            <View className="mb-3 flex-row rounded-xl bg-canvas p-0.5">
              {(["phone", "telegram"] as const).map((item) => {
                const on = gate === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => pickGate(item)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    className="flex-1 items-center rounded-[10px] py-1.5"
                    style={on ? { backgroundColor: item === "phone" ? "#FFCC00" : "#2AABEE" } : undefined}
                  >
                    <Text
                      className={`text-sm ${on ? "font-semibold" : "text-muted"}`}
                      style={on ? { color: item === "phone" ? "#171717" : "#FFFFFF" } : undefined}
                    >
                      {item === "phone" ? t("auth.phone") : "Telegram"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            ) : null}
            <View className="justify-center rounded-2xl border border-line bg-canvas px-4 py-3.5">
              <TextInput
                value={phone}
                onChangeText={(next) => setPhone((prev) => editCardPhone(next, prev))}
                keyboardType="phone-pad"
                className="bg-transparent text-base text-ink"
                style={{ fontVariant: ["tabular-nums"], padding: 0 }}
              />
            </View>
            {gate === "phone" && otp ? (
              <View className="mt-3">
                <TextInput
                  value={code}
                  onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, codeNeed))}
                  keyboardType="number-pad"
                  placeholder="00000"
                  placeholderTextColor="#98A2B3"
                  className="rounded-2xl border border-line bg-canvas px-4 py-2.5 text-base text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                />
                <Pressable
                  onPress={() => void startPhone(true)}
                  disabled={busy || wait > 0}
                  accessibilityRole="button"
                  className="mt-2 items-center py-1"
                >
                  <Text className={`text-sm font-semibold ${wait > 0 ? "text-muted" : "text-ink"}`}>
                    {wait > 0 ? t("otp.resend_in", { n: String(wait) }) : t("otp.resend")}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            <View className="mt-3 flex-row items-start">
              <Pressable
                onPress={() => setAgreed((value) => !value)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: agreed }}
                className={`mt-0.5 h-5 w-5 items-center justify-center rounded-md border ${agreed ? "border-[#FF8A00] bg-[#FF8A00]" : "border-line bg-canvas"}`}
              >
                {agreed ? <Ionicons name="checkmark" size={14} color="#171717" /> : null}
              </Pressable>
              <Text className="ml-2 flex-1 text-xs leading-5 text-muted">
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
        </View>
      </View>
    </Screen>
  );
}
