import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTheme, resolveScheme } from "./themeMode";

test("saqlanmagan mavzu tizim rejimi", () => {
  assert.equal(normalizeTheme(null), "system");
  assert.equal(normalizeTheme(""), "system");
  assert.equal(normalizeTheme("system"), "system");
});

test("eski kun va tun qiymatlari o'qiladi", () => {
  assert.equal(normalizeTheme("day"), "light");
  assert.equal(normalizeTheme("light"), "light");
  assert.equal(normalizeTheme("night"), "dark");
  assert.equal(normalizeTheme("dark"), "dark");
});

test("tizim rejimi telefon mavzusiga ergashadi", () => {
  assert.equal(resolveScheme("system", "dark"), "dark");
  assert.equal(resolveScheme("system", "light"), "light");
  assert.equal(resolveScheme("system", null), "light");
  assert.equal(resolveScheme("light", "dark"), "light");
  assert.equal(resolveScheme("dark", "light"), "dark");
});
