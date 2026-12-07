import i18n from "i18next";
import axios, { subscriptionApi } from "../axios.config";

export type Currency = "INR" | "USD";

export type Plan = {
  id: string;
  title: string;
  price: number; // ₹
  priceUsd: number;
  origPrice: number; // ₹, 0 when there is no strike-through price
  origPriceUsd: number; // $, 0 when there is no strike-through price
  durationDays: number;
  description: string; // i18n key, e.g. "monthlyPlanDescription"
  benefits: string[]; // per-plan benefit lines from the backend (Deep Talks content)
};

export type CurrentPlan = {
  id: string;
  name: string;
  price: number;
  expiresOn: string | null; // ISO date, shown on Profile -> Subscription
};

export type PlansData = {
  currentPlan: CurrentPlan | null;
  plans: Plan[]; // paid plans only, shortest duration first
};

/**
 * `user_id` + `language_code` are added by the axios interceptor, so
 * `currentPlan` is for the logged-in user.
 */
export async function fetchPlans(): Promise<PlansData> {
  try {
    const { data } = await axios.post("/", { method: "getAllPlans" });

    if (data.statusCode !== 200) {
      throw new Error(data.msg || i18n.t("plans.errors.load"));
    }

    const plans: Plan[] = ((data.plans ?? []) as any[])
      .filter((p) => Number(p.plan_price) > 0) // hide the free plan
      .map((p) => ({
        id: String(p.id),
        title: String(p.plan_name),
        price: Number(p.plan_price),
        priceUsd: Number(p.plan_price_usd ?? 0),
        origPrice: Number(p.orig_price ?? 0),
        origPriceUsd: Number(p.orig_price_usd ?? 0), // optional: backend may not send it yet
        durationDays: Number(p.plan_duration) || 30,
        description: String(p.plan_description ?? ""),
        benefits: Array.isArray(p.plan_benefits)
          ? p.plan_benefits.map(String)
          : typeof p.plan_benefits === "string"
            ? p.plan_benefits.split("\n").map((x: string) => x.trim()).filter(Boolean)
            : [],
      }))
      .sort((a, b) => a.durationDays - b.durationDays);

    const cp = data.currentPlan;
    return {
      currentPlan: cp
        ? {
            id: String(cp.id),
            name: String(cp.plan_name),
            price: Number(cp.plan_price),
            expiresOn: cp.expires_on ? String(cp.expires_on) : null,
          }
        : null,
      plans,
    };
  } catch (e: any) {
    if (e?.code === "ECONNABORTED") {
      throw new Error(i18n.t("plans.errors.timeout"));
    }
    if (e?.response || e?.request) {
      throw new Error(i18n.t("plans.errors.load"));
    }
    throw e;
  }
}

/** Translated plan name ("Monthly" -> "மாதாந்திரம்"), falls back to the backend name. */
export const planLabel = (p: Plan) =>
  i18n.t(`plans.planName.${p.title.toLowerCase()}`, { defaultValue: p.title });

/* ---------- Razorpay subscription ---------- */

export type RazorpaySubscription = {
  subscriptionId: string;
  key: string; // Razorpay PUBLIC key id (rzp_live_... / rzp_test_...)
};

/**
 * Starts a subscription for the chosen plan. Works for a new purchase AND for
 * an upgrade (Monthly -> Annual): the backend decides from user_id which one it is.
 *
 * Request  : { method: "createRazorpaySubscription", plan_id, user_id }
 * Expected : { statusCode: 200, subscription_id: "sub_xxx", key_id: "rzp_..." }
 *            (also accepted inside `data`, and as `key` / `razorpay_subscription_id`)
 * USD is sent as an extra `currency: "USD"` field only when the user picked
 * dollars - remove that line if your backend does not use it.
 */
export async function createRazorpaySubscription(
  planId: string | number,
  userId: string | number | null | undefined,
  currency: Currency = "INR"
): Promise<RazorpaySubscription> {
  if (userId == null || userId === "") {
    throw new Error(i18n.t("plans.errors.notSignedIn"));
  }

  try {
    // goes to the SUBSCRIPTION endpoint (see axios.config.ts); everything else uses the main one
    const { data } = await subscriptionApi.post("", {
      method: "createRazorpaySubscription",
      plan_id: Number(planId),
      user_id: Number(userId),
      ...(currency === "USD" ? { currency } : {}),
    });

    if (data?.statusCode !== 200 && data?.statusCode !== 201) {
      throw new Error(data?.msg || i18n.t("plans.errors.createSubscription"));
    }

    const d = data.data ?? data;
    const subscriptionId = d.subscription_id ?? d.razorpay_subscription_id ?? d.id;
    const key = d.key_id ?? d.key ?? d.razorpay_key;
    if (!subscriptionId || !key) {
      throw new Error(i18n.t("plans.errors.createSubscription"));
    }
    return { subscriptionId: String(subscriptionId), key: String(key) };
  } catch (e: any) {
    if (e?.code === "ECONNABORTED") throw new Error(i18n.t("plans.errors.timeout"));
    if (e?.response || e?.request) throw new Error(i18n.t("plans.errors.createSubscription"));
    throw e; // our own readable Error
  }
}

/* ---------- currency helpers ---------- */

export const planPrice = (p: Plan, cur: Currency) =>
  cur === "USD" ? p.priceUsd : p.price;

export const planOrigPrice = (p: Plan, cur: Currency) =>
  cur === "USD" ? p.origPriceUsd : p.origPrice;

/** ₹499  /  $5.99  (rupees are whole numbers, dollars keep 2 decimals) */
export function formatMoney(amount: number, cur: Currency): string {
  return cur === "USD" ? `$${amount.toFixed(2)}` : `₹${Math.round(amount)}`;
}

/**
 * Which plans to show, based on what the user already has.
 * (Proposed rule - Deep Talks to confirm.)
 *   no paid plan  -> every plan
 *   Monthly       -> Monthly (current) + longer plans pushed (Quarterly, Annual)
 *   Quarterly     -> Quarterly (current) + Annual
 *   Annual        -> Annual only, nothing to upgrade to
 */
export function visiblePlans(plans: Plan[], currentPlanId?: string): Plan[] {
  const current = plans.find((p) => p.id === currentPlanId);
  if (!current) return plans;
  return plans.filter((p) => p.id === current.id || p.durationDays > current.durationDays);
}