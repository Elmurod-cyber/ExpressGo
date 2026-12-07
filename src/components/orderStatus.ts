import type { OrderStatus } from "../types";
import { t } from "../i18n";

export function statusText(status: OrderStatus): string {
  return t(`status.${status}`);
}

export const statusLabel: Record<OrderStatus, string> = {
  get posted() {
    return t("status.posted");
  },
  get accepted() {
    return t("status.accepted");
  },
  get picked_up() {
    return t("status.picked_up");
  },
  get delivered() {
    return t("status.delivered");
  },
  get cancelled() {
    return t("status.cancelled");
  },
};

export const statusTone: Record<OrderStatus, { wrap: string; text: string }> = {
  posted: { wrap: "bg-[#FF6A00]/15", text: "text-[#FF6A00]" },
  accepted: { wrap: "bg-[#FF6A00]/15", text: "text-[#FF6A00]" },
  picked_up: { wrap: "bg-[#FF6A00]/15", text: "text-[#FF6A00]" },
  delivered: { wrap: "bg-[#16A36A]/15", text: "text-[#16A36A]" },
  cancelled: { wrap: "bg-line", text: "text-muted" },
};
