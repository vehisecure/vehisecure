
import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import Constants from "expo-constants";

// Hardcoded fallback ensures this is never empty in a standalone APK build.
// Constants.expoConfig?.extra is only reliable in Expo Go / dev client;
// in a standalone build the value may be undefined if EAS config is not set up.
const HARDCODED_BACKEND_URL = "https://unapqj4c2sn3dp7e9bppa2hppc5c77f3.app.specular.dev";
const API_URL = Constants.expoConfig?.extra?.backendUrl || HARDCODED_BACKEND_URL;

if (!API_URL || API_URL === "") {
  console.error("[Auth] ⚠️ API_URL is empty — all auth requests will fail");
} else {
  console.log("[Auth] API_URL resolved to:", API_URL);
}

const BEARER_TOKEN_KEY = "vehisecure_bearer_token";

// Platform-specific storage: localStorage for web, SecureStore for native
const storage = Platform.OS === "web"
  ? {
      getItem: (key: string) => localStorage.getItem(key),
      setItem: (key: string, value: string) => localStorage.setItem(key, value),
      deleteItem: (key: string) => localStorage.removeItem(key),
    }
  : SecureStore;

export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    expoClient({
      scheme: "vehisecure",
      storagePrefix: "vehisecure",
      storage,
    }),
  ],
  // On web, use bearer token for authenticated requests
  ...(Platform.OS === "web" && {
    fetchOptions: {
      auth: {
        type: "Bearer" as const,
        token: () => localStorage.getItem(BEARER_TOKEN_KEY) || "",
      },
    },
  }),
});

export function storeWebBearerToken(token: string) {
  if (Platform.OS === "web") {
    console.log("[Auth] Storing bearer token on web");
    localStorage.setItem(BEARER_TOKEN_KEY, token);
  }
}

export async function clearAuthTokens() {
  console.log("[Auth] Clearing auth tokens from storage");
  
  if (Platform.OS === "web") {
    // Clear bearer token
    localStorage.removeItem(BEARER_TOKEN_KEY);
    
    // Clear Better Auth session tokens
    localStorage.removeItem("vehisecure.session_token");
    localStorage.removeItem("vehisecure.session");
    
    console.log("[Auth] Web tokens cleared");
  } else {
    // Clear from SecureStore on native
    try {
      await SecureStore.deleteItemAsync(BEARER_TOKEN_KEY);
      await SecureStore.deleteItemAsync("vehisecure.session_token");
      await SecureStore.deleteItemAsync("vehisecure.session");
      console.log("[Auth] Native tokens cleared");
    } catch (error) {
      console.error("[Auth] Error clearing native tokens:", error);
    }
  }
}

export { API_URL };
