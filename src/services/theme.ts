import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";
import { colorScheme, vars } from "nativewind";
import { normalizeTheme, resolveScheme, type ColorScheme, type ThemeChoice } from "./themeMode";

export type { ThemeChoice };

const KEY = "expressgo.partner.v1.theme";

const lightColors = {
  "--eg-card": "255 255 255",
  "--eg-canvas": "244 245 247",
  "--eg-ink": "37 40 45",
  "--eg-muted": "119 127 137",
  "--eg-line": "229 231 235",
  "--eg-soft": "255 255 255",
  "--eg-raised": "255 255 255",
};

const darkColors = {
  "--eg-card": "28 32 36",
  "--eg-canvas": "16 18 20",
  "--eg-ink": "241 243 245",
  "--eg-muted": "161 168 176",
  "--eg-line": "48 54 61",
  "--eg-soft": "32 37 42",
  "--eg-raised": "37 42 48",
};

export const themeVars = {
  light: vars(lightColors),
  dark: vars(darkColors),
};

let choice: ThemeChoice = "system";
let scheme: ColorScheme = "light";
const listeners = new Set<() => void>();

function systemScheme(): ColorScheme {
  return Appearance.getColorScheme() === "dark" ? "dark" : "light";
}

function paint() {
  scheme = resolveScheme(choice, systemScheme());
  try {
    colorScheme.set(scheme);
  } catch {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", scheme === "dark");
    }
  }
  listeners.forEach((listener) => listener());
}

Appearance.addChangeListener(() => {
  if (choice === "system") paint();
});

export function applyTheme(next: ThemeChoice) {
  choice = next;
  paint();
}

export async function loadTheme(): Promise<ThemeChoice> {
  try {
    choice = normalizeTheme(await AsyncStorage.getItem(KEY));
  } catch {
    choice = "system";
  }
  paint();
  return choice;
}

export async function saveTheme(next: ThemeChoice): Promise<void> {
  choice = next;
  paint();
  await AsyncStorage.setItem(KEY, next);
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => choice,
    () => "system",
  );
}

export function useNight(): boolean {
  const current = useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => scheme,
    () => "light",
  );
  return current === "dark";
}

export function useInk(): string {
  return useNight() ? "#F1F3F5" : "#25282D";
}

export function useMuted(): string {
  return useNight() ? "#A1A8B0" : "#777F89";
}

export const palette = {
  orange: "#FF6A00",
  success: "#16A36A",
  danger: "#DC4545",
} as const;

void loadTheme();
