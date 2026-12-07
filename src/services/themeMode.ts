export type ThemeChoice = "light" | "dark" | "system";
export type ColorScheme = "light" | "dark";

/** Eski kun/tun qiymatlari ham o'qiladi. Saqlanmagan bo'lsa tizim rejimi. */
export function normalizeTheme(raw: string | null | undefined): ThemeChoice {
  if (raw === "dark" || raw === "night") return "dark";
  if (raw === "light" || raw === "day") return "light";
  if (raw === "system") return "system";
  return "system";
}

export function resolveScheme(choice: ThemeChoice, system: ColorScheme | null | undefined): ColorScheme {
  if (choice === "light" || choice === "dark") return choice;
  return system === "dark" ? "dark" : "light";
}
