export type CareOffer = {
  id: string;
  icon: "medkit-outline" | "pulse";
  name: { uz: string; ru: string };
  line: { uz: string; ru: string };
};

export const CARE_OFFERS: CareOffer[] = [
  {
    id: "private-clinic",
    icon: "medkit-outline",
    name: { uz: "Xususiy klinika", ru: "Частная клиника" },
    line: { uz: "Qabulga onlayn navbat", ru: "Онлайн-запись на приём" },
  },
  {
    id: "uzi",
    icon: "pulse",
    name: { uz: "UZI mutaxassisi", ru: "Специалист УЗИ" },
    line: { uz: "Tekshiruvga onlayn navbat", ru: "Онлайн-запись на обследование" },
  },
];

export const CARE_TIMES = ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];

export const CARE_WEEK = {
  uz: ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"],
  ru: ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"],
};

export const CARE_MONTH = {
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
};

export function careDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function careUpcoming(count = 5): Date[] {
  const start = new Date();
  start.setHours(12, 0, 0, 0);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}
