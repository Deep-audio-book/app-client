import { useRouter } from "expo-router";
import React from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import {
  createRazorpaySubscription,
  fetchPlans,
  formatMoney,
  planLabel,
  planPrice,
  type Currency,
  type Plan,
} from "@/api/Plans";
import PlansScreen from "@/components/profile/plansScreen";
import { usePlans } from "@/hooks/usePlans";
import { payForSubscription } from "@/utils/razorpayCheckout";
import { useAppSelector } from "@/utils/typedReduxHooks";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * After the payment the server activates the plan (webhook), which can lag a
 * few seconds. Check a few times until getAllPlans shows the new plan.
 */
async function waitUntilActive(planId: string): Promise<boolean> {
  for (let i = 0; i < 6; i++) {
    await sleep(2000);
    try {
      const { currentPlan } = await fetchPlans();
      if (currentPlan?.id === planId) return true;
    } catch {
      /* keep trying */
    }
  }
  return false;
}

const confirm = (title: string, message: string, ok: string, cancel: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: cancel, style: "cancel", onPress: () => resolve(false) },
        { text: ok, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    )
  );

export default function Plans() {
  const router = useRouter();
  const { t } = useTranslation();
  const { data, loading, error, reload } = usePlans();
  const user = useAppSelector((s) => s.auth.user);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  const handleSubscribe = async (plan: Plan, currency: Currency) => {
    const price = formatMoney(planPrice(plan, currency), currency);

    // Upgrade = user already has a shorter paid plan (e.g. Monthly -> Annual)
    const current = data?.plans.find((p) => p.id === data.currentPlan?.id);
    const isUpgrade = !!current && plan.durationDays > current.durationDays;

    if (isUpgrade && current) {
      const ok = await confirm(
        t("plans.upgrade.confirmTitle", { name: planLabel(plan) }),
        t("plans.upgrade.confirmBody", { from: planLabel(current), to: planLabel(plan), price }),
        t("plans.upgrade.confirmCta"),
        t("plans.upgrade.notNow")
      );
      if (!ok) return;
    }

    // 1) backend creates the Razorpay subscription for this plan + user
    const sub = await createRazorpaySubscription(plan.id, user?.userId, currency);

    // 2) Razorpay checkout sheet
    const paid = await payForSubscription({
      key: sub.key,
      subscriptionId: sub.subscriptionId,
      description: planLabel(plan),
      prefill: { name: user?.username, email: user?.email },
    });
    if (!paid) return; // user closed the sheet, no error

    // 3) wait for the server to activate it, then refresh and leave
    const active = await waitUntilActive(plan.id);
    await reload();
    Alert.alert(
      t("plans.success.title"),
      active
        ? t("plans.success.body", { name: planLabel(plan) })
        : t("plans.success.pending"),
      [{ text: t("plans.success.ok"), onPress: goBack }]
    );
  };

  return (
    <PlansScreen
      plans={data?.plans ?? []}
      currentPlanId={data?.currentPlan?.id}
      currentPlanName={data?.currentPlan?.name}
      loading={loading}
      loadError={error}
      onRetry={reload}
      onSubscribe={handleSubscribe}
      onClose={goBack}
    />
  );
}