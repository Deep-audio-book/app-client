import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fetchOrders, type Order } from "../../api/Orders";
import { COLORS } from "./style";

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const formatDate = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

type Props = { onClose: () => void };

/** "My orders": rentals and plan purchases, newest first. Closing returns to the previous page. */
export default function OrdersScreen({ onClose }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (pull = false) => {
    pull ? setRefreshing(true) : setLoading(true);
    try {
      setOrders(await fetchOrders());
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? t("orders.errors.load", "Could not load your orders."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={12} style={styles.back} accessibilityRole="button" accessibilityLabel={t("common.back", "Back")}>
          <Ionicons name="chevron-back" size={24} color={COLORS.cream} />
        </Pressable>
        <Text style={styles.title}>{t("profile.myOrders", "My orders")}</Text>
        <View style={styles.back} />
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={COLORS.gold} />
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.muted}>{error}</Text>
          <Pressable onPress={() => load()} style={styles.retry} accessibilityRole="button">
            <Text style={styles.retryText}>{t("common.retry", "Try again")}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={COLORS.gold} />}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="receipt-outline" size={40} color={COLORS.textFaint} />
              <Text style={[styles.muted, { marginTop: 10 }]}>{t("orders.empty", "No orders yet.")}</Text>
            </View>
          }
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Ionicons name={item.kind === "plan" ? "diamond-outline" : "headset-outline"} size={22} color={COLORS.gold} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={2}>{item.title}</Text>
                <Text style={styles.muted}>
                  {[item.kind === "plan" ? t("orders.plan", "Premium plan") : t("orders.rental", "Rental"), formatDate(item.date)]
                    .filter(Boolean)
                    .join("  ·  ")}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.amount}>{money(item.amount)}</Text>
                {!!item.status && <Text style={styles.status}>{item.status}</Text>}
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgDeep },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, height: 52 },
  back: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  title: { color: COLORS.cream, fontSize: 18, fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  muted: { color: COLORS.textMuted, fontSize: 13, textAlign: "center" },
  retry: { marginTop: 14, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: COLORS.gold },
  retryText: { color: COLORS.gold, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.hairline },
  rowTitle: { color: COLORS.cream, fontSize: 15, fontWeight: "600", marginBottom: 2 },
  amount: { color: COLORS.cream, fontSize: 15, fontWeight: "700" },
  status: { color: COLORS.textMuted, fontSize: 11, marginTop: 2, textTransform: "capitalize" },
});
