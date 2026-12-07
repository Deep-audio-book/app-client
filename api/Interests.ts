import axios from "@/axios.config";
import { useFavouritesStore } from "@/redux/slices/favouritesStore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n from "i18next";

/**
 * "Interests" = the user's FAVOURITE GENRES.
 *
 * Reading uses the existing getAllGenre / getFavouriteGenres.
 * Saving uses ONE bulk call (saveUserGenres) that sends user_id + genre_ids.
 */

export type Genre = {
  id: number;
  name: string;
  icon?: string | null;
  background?: string | null;
};

/* ---------- genres ---------- */

export async function fetchAllGenres(): Promise<Genre[]> {
  const { data } = await axios.post("/", { method: "getAllGenre" });
  if (data?.statusCode !== 200) {
    throw new Error(data?.msg || i18n.t("interests.errors.genres"));
  }
  const section = (data.data ?? []).find((s: any) => s.type === "all-genres");
  return Array.isArray(section?.data) ? section.data : [];
}

/** Throws on failure on purpose: never toggle blindly without knowing the current state. */
export async function fetchFavouriteGenreIds(): Promise<number[]> {
  const { data } = await axios.post("/", { method: "getFavouriteGenres" });
  if (data?.statusCode !== 200) {
    throw new Error(data?.msg || i18n.t("interests.errors.favourites"));
  }
  // Same dataKey the Favourites screen uses for this method.
  const section = (data.data ?? []).find(
    (s: any) => s.type === "favorites-genres"
  );
  return (Array.isArray(section?.data) ? section.data : []).map((g: any) =>
    Number(g.id)
  );
}

/**
 * ⚠ Backend method name is NEW - confirm it with your backend developer.
 * Expected request:   { method, user_id, genre_ids: number[] }
 * Expected behaviour: REPLACES the user's saved genres with genre_ids
 *                     (so the same call works for sign-up and for Edit
 *                     interests, and is safe to retry).
 * Expected response:  { statusCode: 200 }
 */
export const SAVE_GENRES_METHOD = "saveUserGenres";

/**
 * Sends the picked genre ids + the user id to the backend.
 * (The axios interceptor also adds user_id, but it is passed explicitly here
 * so the request never depends on what is in AsyncStorage at that moment.)
 *
 * previousIds: genres the user had before (edit mode). Only used to keep the
 * heart icons elsewhere in the app in sync.
 */
export async function saveInterests(
  userId: number | string,
  genreIds: number[],
  previousIds: number[] = []
): Promise<void> {
  if (userId == null || userId === "") {
    throw new Error(i18n.t("interests.errors.notSignedIn"));
  }

  const ids = [...new Set(genreIds.map(Number))];

  const { data } = await axios.post("/", {
    method: SAVE_GENRES_METHOD,
    user_id: Number(userId),
    genre_ids: ids,
  });

  if (data?.statusCode !== 200 && data?.statusCode !== 201) {
    throw new Error(data?.msg || i18n.t("interests.errors.saveFailed"));
  }

  // Keep hearts in sync (Favourites screen, genre hearts).
  const store = useFavouritesStore.getState();
  store.setMany("genre", ids, true);
  store.setMany(
    "genre",
    previousIds.filter((id) => !ids.includes(Number(id))),
    false
  );
}

/* ---------- "already asked?" flag (per user, so a 2nd account on the same phone is asked too) ---------- */

const doneKey = (userId?: number | string | null) =>
  `@interests_done_${userId ?? "guest"}`;

export async function markInterestsDone(userId?: number | string | null) {
  try {
    await AsyncStorage.setItem(doneKey(userId), "1");
  } catch {
    /* not critical */
  }
}

export async function hasSeenInterests(userId?: number | string | null) {
  try {
    return (await AsyncStorage.getItem(doneKey(userId))) === "1";
  } catch {
    return true; // if storage fails, don't nag
  }
}

/* ---------- Home: "Picked for you" (client-side fallback) ---------- */

/**
 * Builds one mixed row from the user's favourite genres.
 * Round-robins between genres so one genre doesn't take the whole row.
 *
 * Better long-term: let the backend do this inside getHomepageData (it already
 * receives user_id) and return a "Picked for you" story-row. Then delete this.
 */
export async function fetchPickedForYou(
  maxGenres = 3,
  maxStories = 12
): Promise<any[]> {
  const ids = (await fetchFavouriteGenreIds()).slice(0, maxGenres);
  if (!ids.length) return [];

  const lists = await Promise.all(
    ids.map(async (genre_id) => {
      try {
        const { data } = await axios.post("/", {
          method: "getGenreStories",
          key_type: "genre",
          view_type: "grid",
          genre_id,
        });
        return data?.statusCode === 200 ? data.data?.stories ?? [] : [];
      } catch {
        return [];
      }
    })
  );

  const seen = new Set<number>();
  const out: any[] = [];
  const longest = Math.max(...lists.map((l) => l.length), 0);
  for (let i = 0; i < longest && out.length < maxStories; i++) {
    for (const list of lists) {
      const story = list[i];
      if (story && !seen.has(story.id)) {
        seen.add(story.id);
        out.push(story);
        if (out.length >= maxStories) break;
      }
    }
  }
  return out;
}