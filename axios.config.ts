import AsyncStorage from '@react-native-async-storage/async-storage';
import axiosLib, { type AxiosInstance } from 'axios';
import i18n from 'i18next'; // same singleton that constants/locales/index.ts calls i18n.use(initReactI18next).init(...) on. Its default export (initI18n) is an async function, not the instance — so import the instance from 'i18next' directly here.

const STORAGE_KEY = '@audiobooks_user_data';
const DEFAULT_LANGUAGE_CODE = 'en';

/* ------------------------------------------------------------------ */
/*  Two endpoints                                                      */
/*   - MAIN_API          : all normal data (home, books, genres, ...)   */
/*   - SUBSCRIPTION_API  : subscription / payment calls only            */
/*  Put the real subscription URL below (ideally in an .env file:      */
/*  EXPO_PUBLIC_SUBSCRIPTION_API_URL=...).                              */
/* ------------------------------------------------------------------ */
const MAIN_API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  'https://yxsssitk9a.execute-api.ap-south-1.amazonaws.com/deepaudiobooks-v1/server';

const SUBSCRIPTION_API_URL =
  process.env.EXPO_PUBLIC_SUBSCRIPTION_API_URL ??
  ''; // <-- replace

const API_KEY = 'YOUR_REAL_API_KEY';
// If the subscription endpoint uses a different key, put it here.
const SUBSCRIPTION_API_KEY = API_KEY;

/**
 * Same behaviour for both clients: every request automatically gets
 * language_code + user_id added (body for POST, params for GET).
 */
function createClient(baseURL: string, apiKey: string, timeout = 15000) {
  const client = axiosLib.create({
    baseURL,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    timeout,
  });
  attachInterceptor(client);
  return client;
}

function attachInterceptor(axios: AxiosInstance) {
axios.interceptors.request.use(
  async (config) => {
    try {
      const storedUser = await AsyncStorage.getItem(STORAGE_KEY);

      // i18n.language can be a region-qualified code like "en-IN" — the
      // backend only knows plain codes ("en", "ta"), so take the base.
      // Falls back to "en" whenever nothing has been selected yet
      // (fresh install, i18next not yet initialized, etc.).
      const language_code =
        i18n.language?.split('-')[0]?.toLowerCase() || DEFAULT_LANGUAGE_CODE;

      const extraFields: Record<string, unknown> = { language_code };

      if (storedUser) {
        const user = JSON.parse(storedUser);
        extraFields.user_id = user.userId;
      }

      if (config.method?.toLowerCase() === 'get') {
        config.params = {
          ...config.params,
          ...extraFields,
        };
      } else {
        config.data = {
          ...config.data,
          ...extraFields,
        };
      }

            // console.log('[API REQUEST]', config.url, JSON.stringify(config.data ?? config.params));

      return config;
    } catch (error) {
      return Promise.reject(error);
    }
  },
  (error) => Promise.reject(error)
);
}

/** Normal data. This is the DEFAULT export, so every existing import keeps working. */
const axios = createClient(MAIN_API_URL, API_KEY);

/**
 * Subscription / payment endpoint. Import it by name:
 *   import { subscriptionApi } from '@/axios.config';
 *   await subscriptionApi.post('', { method: 'createRazorpaySubscription', ... });
 * Post to '' (empty) to call the URL above exactly as written; use '/' only if
 * that endpoint needs a trailing slash. Longer timeout: it calls Razorpay.
 */
export const subscriptionApi = createClient(SUBSCRIPTION_API_URL, SUBSCRIPTION_API_KEY, 30000);

export default axios;