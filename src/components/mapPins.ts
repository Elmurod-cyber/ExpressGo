import type { MapPin } from "../types";

export function samePins(left: MapPin[], right: MapPin[]): boolean {
  if (left === right) return true;
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index];
    const b = right[index];
    if (
      a.id !== b.id ||
      a.kind !== b.kind ||
      a.tone !== b.tone ||
      a.label !== b.label ||
      a.lat !== b.lat ||
      a.lng !== b.lng
    ) {
      return false;
    }
  }
  return true;
}
