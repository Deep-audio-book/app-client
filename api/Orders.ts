import i18n from "i18next";
import axios from "../axios.config";

/** One past payment: a rental checkout or a Premium plan purchase. */
export type Order = {
  id: string;
  kind: "rental" | "plan";
  title: string; // book title or plan name
  amount: number; // ₹
  date: string | null; // ISO date
  status: string; // "paid", "refunded"... (shown as-is, lower-cased by backend)
};

/**
 * TODO(backend): the method name "getMyOrders" and the response fields below
 * are an ASSUMPTION - the app had no Orders API yet, so "My orders" opened a
 * route that did not exist. Ask the backend developer to confirm the name
 * and field names, then adjust only this file.
 *
 * Expected reply:
 *   { statusCode: 200, orders: [{ order_id, type, title, amount, created_at, status }] }
 *
 * `user_id` + `language_code` are added by the axios interceptor.
 */
export async function fetchOrders(): Promise<Order[]> {
  try {
    const { data } = await axios.post("/", { method: "getMyOrders" });
    if (data.statusCode !== 200) {
      throw new Error(data.msg || i18n.t("orders.errors.load", "Could not load your orders."));
    }
    return ((data.orders ?? []) as any[]).map((o) => ({
      id: String(o.order_id ?? o.id),
      kind: String(o.type ?? "").toLowerCase().includes("plan") ? "plan" : "rental",
      title: String(o.title ?? o.plan_name ?? ""),
      amount: Number(o.amount ?? o.price ?? 0),
      date: o.created_at ? String(o.created_at) : null,
      status: String(o.status ?? ""),
    }));
  } catch (e: any) {
    if (e?.code === "ECONNABORTED") {
      throw new Error(i18n.t("orders.errors.timeout", "Request timed out. Please try again."));
    }
    if (e?.response || e?.request) {
      throw new Error(i18n.t("orders.errors.load", "Could not load your orders."));
    }
    throw e;
  }
}
