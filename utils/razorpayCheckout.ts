
import { theme } from "@/components/ui/theme";
import i18n from "i18next";

type Args = {
  key: string; // Razorpay public key id from createRazorpaySubscription
  subscriptionId: string;
  description: string; // e.g. "Annual plan"
  prefill?: { name?: string; email?: string; contact?: string };
};

/**
 * Opens the Razorpay checkout sheet for a subscription.
 * Resolves true  -> the user completed the payment
 *          false -> the user closed the sheet (not an error)
 * Throws   Error -> readable, translated message.
 *
 * Needs a dev build / production build (NOT Expo Go):
 *   npx expo install react-native-razorpay   then rebuild the dev client.
 *
 * NOTE: a successful result only means the PAYMENT went through. The plan must
 * be activated by the server (webhook or signature check) - never by the app.
 */
export async function payForSubscription({
  key,
  subscriptionId,
  description,
  prefill,
}: Args): Promise<boolean> {
  let Razorpay: any;
  try {
    Razorpay = require("react-native-razorpay").default;
  } catch {
    throw new Error(i18n.t("plans.errors.paymentUnavailable"));
  }
  if (!Razorpay?.open) throw new Error(i18n.t("plans.errors.paymentUnavailable"));

  try {
    await Razorpay.open({
      key,
      subscription_id: subscriptionId,
      name: "Deep Audiobooks",
      description,
      prefill,
      theme: { color: theme.colors.accent },
    });
    return true;
  } catch (e: any) {
    const text = String(e?.description ?? e?.error?.description ?? e?.message ?? "");
    if (/cancel/i.test(text)) return false; // user closed checkout
    throw new Error(i18n.t("plans.errors.paymentFailed"));
  }
}
