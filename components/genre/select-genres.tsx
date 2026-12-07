import {
  fetchAllGenres,
  fetchFavouriteGenreIds,
  markInterestsDone,
  saveInterests,
  type Genre,
} from "@/api/Interests";
import { theme } from "@/components/ui/theme";
import { useAppSelector } from "@/utils/typedReduxHooks";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SvgUri } from "react-native-svg";

const c = theme.colors;
const MIN_PICK = 3;
const GAP = 12;

const isSvg = (url?: string | null) =>
  !!url && url.toLowerCase().split("?")[0].endsWith(".svg");

/**
 * Route: /select-genres            -> shown once after sign-up
 *        /select-genres?mode=edit  -> "Edit interests" from Profile
 */
export default function SelectGenres() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isEdit = mode === "edit";
  const userId = useAppSelector((s) => s.auth.user?.userId);

  const [genres, setGenres] = useState<Genre[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [initial, setInitial] = useState<number[]>([]); // genres saved before (edit mode)
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      const [all, current] = await Promise.all([
        fetchAllGenres(),
        // In edit mode, pre-tick what the user already follows.
        isEdit ? fetchFavouriteGenreIds() : Promise.resolve([] as number[]),
      ]);
      setGenres(all);
      setInitial(current);
      setSelected(new Set(current));
    } catch (e: any) {
      setError(
        e?.message ||
          t("interests.loadFailed", { defaultValue: "Couldn't load genres." })
      );
    } finally {
      setLoading(false);
    }
  }, [isEdit, t]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const leave = () => {
    if (isEdit) router.back();
    else router.replace("/home");
  };

  const onContinue = async () => {
    try {
      setSaving(true);
      setError(null);
      // Sends { user_id, genre_ids } to the backend.
      await saveInterests(userId as number, [...selected], initial);
      await markInterestsDone(userId);
      leave();
    } catch (e: any) {
      setError(e?.message || t("interests.errors.generic"));
    } finally {
      setSaving(false);
    }
  };

  const onSkip = async () => {
    await markInterestsDone(userId); // don't ask again
    leave();
  };

  const need = MIN_PICK - selected.size;
  // In edit mode the user may untick everything / keep it as is.
  const canContinue = isEdit ? true : need <= 0;

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={[c.backgroundTop, c.background]}
        locations={[0, 0.5]}
        style={StyleSheet.absoluteFill}
      />

      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 24 }}>
        {isEdit && (
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            style={styles.close}
            accessibilityRole="button"
            accessibilityLabel={t("interests.close", { defaultValue: "Close" })}
          >
            <Ionicons name="close" size={24} color={c.textPrimary} />
          </Pressable>
        )}
        <Text style={styles.title}>
          {t("interests.title", { defaultValue: "What do you like to listen to?" })}
        </Text>
        <Text style={styles.subtitle}>
          {t("interests.subtitle", {
            defaultValue: "Pick at least {{n}} genres. We'll personalise your Home screen.",
            n: MIN_PICK,
          })}
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator color={c.accent} style={{ marginTop: 48 }} />
      ) : (
        <FlatList
          data={genres}
          keyExtractor={(g) => String(g.id)}
          numColumns={2}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ gap: GAP, padding: 24, paddingBottom: 16 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const active = selected.has(item.id);
            return (
              <Pressable
                onPress={() => toggle(item.id)}
                style={[styles.card, active && styles.cardActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                {item.icon ? (
                  isSvg(item.icon) ? (
                    <SvgUri width={40} height={40} uri={item.icon} />
                  ) : (
                    <Image
                      source={{ uri: item.icon }}
                      style={styles.icon}
                      resizeMode="contain"
                    />
                  )
                ) : (
                  <View style={styles.icon} />
                )}
                <Text
                  style={[styles.name, active && styles.nameActive]}
                  numberOfLines={2}
                >
                  {item.name}
                </Text>
                {active && (
                  <View style={styles.check}>
                    <Ionicons name="checkmark" size={14} color={c.onAccent} />
                  </View>
                )}
              </Pressable>
            );
          }}
        />
      )}

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {error ? (
          <Pressable onPress={genres.length ? undefined : load}>
            <Text style={styles.error}>{error}</Text>
          </Pressable>
        ) : null}

        <Pressable
          disabled={!canContinue || saving || loading}
          onPress={onContinue}
          style={({ pressed }) => [
            styles.primaryBtn,
            (!canContinue || loading) && { opacity: 0.4 },
            pressed && { opacity: 0.8 },
          ]}
        >
          {saving ? (
            <ActivityIndicator color={c.onAccent} />
          ) : (
            <Text style={styles.primaryText}>
              {canContinue
                ? isEdit
                  ? t("interests.save", { defaultValue: "Save" })
                  : t("interests.continue", { defaultValue: "Continue" })
                : t("interests.selectMore", {
                    defaultValue: "Select {{n}} more",
                    n: need,
                  })}
            </Text>
          )}
        </Pressable>

        {!isEdit && (
          <Pressable onPress={onSkip} style={styles.skipBtn} hitSlop={8}>
            <Text style={styles.skipText}>
              {t("interests.skip", { defaultValue: "Skip for now" })}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  close: { alignSelf: "flex-end", marginBottom: 8 },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    color: c.textPrimary,
  },
  subtitle: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 22,
    color: c.textSecondary,
  },
  card: {
    flex: 1,
    height: 112,
    borderRadius: 20,
    padding: 14,
    justifyContent: "space-between",
    backgroundColor: c.surface,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  cardActive: { borderColor: c.accent, backgroundColor: c.surfaceRaised },
  icon: { width: 40, height: 40 },
  name: {
    fontSize: 14,
    fontWeight: "500",
    color: c.textSecondary,
    textTransform: "capitalize",
  },
  nameActive: { color: c.textPrimary },
  check: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: { paddingHorizontal: 24, paddingTop: 8 },
  error: { color: c.error, fontSize: 13, textAlign: "center", marginBottom: 10 },
  primaryBtn: {
    height: 56,
    borderRadius: 28,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { fontSize: 16, fontWeight: "600", color: c.onAccent },
  skipBtn: { height: 44, alignItems: "center", justifyContent: "center" },
  skipText: { fontSize: 14, fontWeight: "500", color: c.textSecondary },
});