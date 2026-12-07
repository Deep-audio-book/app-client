import { useRouter } from "expo-router";
import React from "react";

import OrdersScreen from "@/components/profile/OrdersScreen";

export default function Orders() {
  const router = useRouter();
  // Back returns to the page the user came from (Profile), never Home.
  return <OrdersScreen onClose={() => (router.canGoBack() ? router.back() : router.replace("/profile" as any))} />;
}
