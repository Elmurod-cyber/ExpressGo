import { useState } from "react";
import { Modal, Pressable, Text } from "react-native";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { getSessionToken } from "../services/sessionToken";

export function DeleteAccountButton({ phone }: { phone: string }) {
  const { account, signOut, t } = useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (account && getSessionToken()) await api.deleteAccount(account.id);
      await api.deletePartnerAccount(phone);
      setOpen(false);
      signOut();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("profile.delete_fail"));
      setBusy(false);
    }
  }

  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" className="mt-3 h-10 items-center justify-center">
        <Text className="text-sm font-semibold text-[#DC4545]">{t("profile.delete")}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => (busy ? undefined : setOpen(false))}>
        <Pressable onPress={() => (busy ? undefined : setOpen(false))} className="flex-1 items-center justify-center bg-black/40 px-6">
          <Pressable className="w-full rounded-2xl bg-card px-5 py-5">
            <Text className="text-lg font-bold text-ink">{t("profile.delete_title")}</Text>
            <Text className="mt-2 text-sm leading-5 text-muted">{t("profile.delete_body")}</Text>
            {error ? <Text className="mt-2 text-sm text-[#DC4545]">{error}</Text> : null}
            <Pressable
              onPress={() => void remove()}
              disabled={busy}
              accessibilityRole="button"
              className="mt-5 items-center rounded-2xl bg-[#DC4545] py-3 active:opacity-90"
            >
              <Text className="text-base font-semibold text-white">{busy ? t("saving") : t("profile.delete_ok")}</Text>
            </Pressable>
            <Pressable onPress={() => setOpen(false)} disabled={busy} accessibilityRole="button" className="mt-2 items-center py-3">
              <Text className="text-base font-semibold text-ink">{t("cancel")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
