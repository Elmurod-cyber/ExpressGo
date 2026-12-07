import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "expressgo.client.v1.care-bookings";

export type CareBooking = {
  id: string;
  offerId: string;
  day: string;
  time: string;
  at: number;
};

export async function readCareBookings(): Promise<CareBooking[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CareBooking[];
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.offerId && item.day && item.time) : [];
  } catch {
    return [];
  }
}

export async function bookCare(offerId: string, day: string, time: string): Promise<CareBooking> {
  const all = await readCareBookings();
  const booking: CareBooking = { id: `c${Date.now()}`, offerId, day, time, at: Date.now() };
  const next = [booking, ...all.filter((item) => item.offerId !== offerId)];
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return booking;
}

export async function cancelCareBooking(id: string): Promise<void> {
  const all = await readCareBookings();
  await AsyncStorage.setItem(KEY, JSON.stringify(all.filter((item) => item.id !== id)));
}
