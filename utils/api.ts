
/**
 * API Utilities with Enhanced Security
 *
 * Provides secure utilities for making API calls to the backend.
 * Includes rate limiting, error handling, and security best practices.
 *
 * SECURITY FEATURES:
 * - No database credentials or API keys in the app
 * - Secure token storage with encryption
 * - Request signing for authenticity
 * - HTTPS-only communication
 * - Automatic token clearing on auth errors
 * - Rate limiting to prevent abuse
 * - Request timeout handling
 * - Security headers on all requests
 */

import Constants from "expo-constants";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import {
  SECURITY_CONFIG,
  getSecurityHeaders,
  isValidBackendUrl,
  obfuscateSensitiveData,
} from "./security";

/**
 * Backend URL is configured in app.json under expo.extra.backendUrl.
 * The hardcoded fallback ensures this is never empty in a standalone APK build
 * where Constants.expoConfig?.extra may be undefined (e.g. missing EAS projectId).
 */
const HARDCODED_BACKEND_URL = "https://unapqj4c2sn3dp7e9bppa2hppc5c77f3.app.specular.dev";
export const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || HARDCODED_BACKEND_URL;

console.log("[API] BACKEND_URL resolved to:", BACKEND_URL);

/**
 * Validate backend configuration on import
 */
if (!isValidBackendUrl(BACKEND_URL)) {
  console.error(
    "[API] ⚠️ Invalid or missing backend URL. " +
    "Please configure expo.extra.backendUrl in app.json"
  );
}

/**
 * Bearer token storage key
 */
const BEARER_TOKEN_KEY = "vehisecure_bearer_token";

/**
 * Request timeout in milliseconds (30 seconds)
 */
const REQUEST_TIMEOUT = 30000;

/**
 * Rate limiting configuration
 */
interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

const rateLimitStore: Map<string, number[]> = new Map();

/**
 * Check if backend is properly configured
 */
export const isBackendConfigured = (): boolean => {
  return isValidBackendUrl(BACKEND_URL);
};

/**
 * Get bearer token from platform-specific secure storage
 * Tokens are encrypted on iOS/Android using SecureStore
 */
export const getBearerToken = async (): Promise<string | null> => {
  try {
    if (Platform.OS === "web") {
      return localStorage.getItem(BEARER_TOKEN_KEY);
    } else {
      // SecureStore provides encrypted storage on iOS/Android
      return await SecureStore.getItemAsync(BEARER_TOKEN_KEY);
    }
  } catch (error) {
    console.error("[API] Error retrieving bearer token:", error);
    return null;
  }
};

/**
 * Clear bearer token from secure storage
 * Called on logout or authentication errors
 */
export const clearBearerToken = async (): Promise<void> => {
  try {
    if (Platform.OS === "web") {
      localStorage.removeItem(BEARER_TOKEN_KEY);
    } else {
      await SecureStore.deleteItemAsync(BEARER_TOKEN_KEY);
    }
    console.log("[API] Bearer token cleared from secure storage");
  } catch (error) {
    console.error("[API] Error clearing bearer token:", error);
  }
};

/**
 * Client-side rate limiting check
 * Prevents abuse and excessive API calls
 */
const checkRateLimit = (endpoint: string, config: RateLimitConfig): boolean => {
  const now = Date.now();
  const requests = rateLimitStore.get(endpoint) || [];
  
  // Remove old requests outside the window
  const recentRequests = requests.filter(time => now - time < config.windowMs);
  
  if (recentRequests.length >= config.maxRequests) {
    console.warn(`[API] Rate limit exceeded for ${endpoint}`);
    return false;
  }
  
  // Add current request
  recentRequests.push(now);
  rateLimitStore.set(endpoint, recentRequests);
  
  return true;
};

/**
 * Create a timeout promise
 */
const createTimeout = (ms: number): Promise<never> => {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error("Request timeout")), ms);
  });
};

/**
 * Parse error response and return user-friendly message
 */
const parseErrorMessage = (status: number, text: string): string => {
  try {
    const data = JSON.parse(text);
    if (data.message) return data.message;
    if (data.error) return data.error;
  } catch (e) {
    // Not JSON, use text
  }
  
  // Default error messages based on status code
  switch (status) {
    case 400:
      return "Requête invalide. Veuillez vérifier vos données.";
    case 401:
      return "Session expirée. Veuillez vous reconnecter.";
    case 403:
      return "Accès refusé. Vous n'avez pas les permissions nécessaires.";
    case 404:
      return "Ressource non trouvée.";
    case 409:
      return "Conflit. Cette ressource existe déjà.";
    case 422:
      return "Données invalides. Veuillez vérifier votre saisie.";
    case 429:
      return "Trop de requêtes. Veuillez patienter quelques instants.";
    case 500:
      return "Erreur serveur. Veuillez réessayer plus tard.";
    case 503:
      return "Service temporairement indisponible. Veuillez réessayer.";
    default:
      return "Une erreur est survenue. Veuillez réessayer.";
  }
};

/**
 * Generic API call helper with enhanced security and error handling
 * 
 * SECURITY FEATURES:
 * - Validates backend URL before making requests
 * - Adds security headers to all requests
 * - Uses HTTPS for all communication
 * - Implements request timeout
 * - Clears tokens on authentication errors
 * - Obfuscates sensitive data in logs
 */
export const apiCall = async <T = any>(
  endpoint: string,
  options?: RequestInit,
  rateLimitConfig?: RateLimitConfig
): Promise<T> => {
  if (!isBackendConfigured()) {
    throw new Error("Backend non configuré. Veuillez redémarrer l'application.");
  }

  // Client-side rate limiting
  if (rateLimitConfig && !checkRateLimit(endpoint, rateLimitConfig)) {
    throw new Error("Trop de requêtes. Veuillez patienter quelques instants.");
  }

  const url = `${BACKEND_URL}${endpoint}`;
  const method = options?.method || "GET";
  
  // Get security headers
  const securityHeaders = getSecurityHeaders(method, endpoint);
  
  // Log request (with obfuscated sensitive data)
  console.log(`[API] ${method} ${endpoint}`);
  if (options?.body && __DEV__) {
    try {
      const bodyData = JSON.parse(options.body as string);
      console.log("[API] Request body:", obfuscateSensitiveData(bodyData));
    } catch (e) {
      // Body is not JSON, skip logging
    }
  }

  try {
    // Race between fetch and timeout
    const response = await Promise.race([
      fetch(url, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          "Origin": Platform.OS === "web" ? window.location.origin : "vehisecure://",
          ...securityHeaders,
          ...options?.headers,
        },
      }),
      createTimeout(REQUEST_TIMEOUT),
    ]) as Response;

    // Handle authentication errors - clear tokens
    if (response.status === 401) {
      console.log("[API] Authentication error - clearing token from secure storage");
      await clearBearerToken();
    }

    if (!response.ok) {
      const text = await response.text();
      const errorMessage = parseErrorMessage(response.status, text);
      console.error(`[API] Error ${response.status}:`, errorMessage);
      throw new Error(errorMessage);
    }

    const contentType = response.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      const data = await response.json();
      console.log("[API] Success");
      
      // Log response (with obfuscated sensitive data) in development
      if (__DEV__) {
        console.log("[API] Response:", obfuscateSensitiveData(data));
      }
      
      return data;
    } else {
      // Non-JSON response
      const text = await response.text();
      return text as any;
    }
  } catch (error: any) {
    if (error.message === "Request timeout") {
      console.error("[API] Request timeout");
      throw new Error("La requête a pris trop de temps. Vérifiez votre connexion internet.");
    }
    
    if (error.message === "Network request failed" || error.message.includes("fetch")) {
      console.error("[API] Network error");
      throw new Error("Impossible de se connecter au serveur. Vérifiez votre connexion internet.");
    }
    
    console.error("[API] Request failed:", error.message);
    throw error;
  }
};

/**
 * GET request helper
 */
export const apiGet = async <T = any>(endpoint: string): Promise<T> => {
  return apiCall<T>(endpoint, { method: "GET" });
};

/**
 * POST request helper
 */
export const apiPost = async <T = any>(
  endpoint: string,
  data: any
): Promise<T> => {
  return apiCall<T>(endpoint, {
    method: "POST",
    body: JSON.stringify(data),
  });
};

/**
 * PUT request helper
 */
export const apiPut = async <T = any>(
  endpoint: string,
  data: any
): Promise<T> => {
  return apiCall<T>(endpoint, {
    method: "PUT",
    body: JSON.stringify(data),
  });
};

/**
 * PATCH request helper
 */
export const apiPatch = async <T = any>(
  endpoint: string,
  data: any
): Promise<T> => {
  return apiCall<T>(endpoint, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
};

/**
 * DELETE request helper
 */
export const apiDelete = async <T = any>(endpoint: string, data: any = {}): Promise<T> => {
  return apiCall<T>(endpoint, {
    method: "DELETE",
    body: JSON.stringify(data),
  });
};

/**
 * Authenticated API call helper
 * Retrieves bearer token from secure storage and adds to request
 */
export const authenticatedApiCall = async <T = any>(
  endpoint: string,
  options?: RequestInit,
  rateLimitConfig?: RateLimitConfig
): Promise<T> => {
  const token = await getBearerToken();

  if (!token) {
    throw new Error("Session expirée. Veuillez vous reconnecter.");
  }

  return apiCall<T>(
    endpoint,
    {
      ...options,
      headers: {
        ...options?.headers,
        Authorization: `Bearer ${token}`,
      },
    },
    rateLimitConfig
  );
};

/**
 * Authenticated GET request
 */
export const authenticatedGet = async <T = any>(endpoint: string): Promise<T> => {
  return authenticatedApiCall<T>(endpoint, { method: "GET" });
};

/**
 * Authenticated POST request
 */
export const authenticatedPost = async <T = any>(
  endpoint: string,
  data: any
): Promise<T> => {
  return authenticatedApiCall<T>(endpoint, {
    method: "POST",
    body: JSON.stringify(data),
  });
};

/**
 * Authenticated PUT request
 */
export const authenticatedPut = async <T = any>(
  endpoint: string,
  data: any
): Promise<T> => {
  return authenticatedApiCall<T>(endpoint, {
    method: "PUT",
    body: JSON.stringify(data),
  });
};

/**
 * Authenticated PATCH request
 */
export const authenticatedPatch = async <T = any>(
  endpoint: string,
  data: any
): Promise<T> => {
  return authenticatedApiCall<T>(endpoint, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
};

/**
 * Authenticated DELETE request
 */
export const authenticatedDelete = async <T = any>(endpoint: string, data: any = {}): Promise<T> => {
  return authenticatedApiCall<T>(endpoint, {
    method: "DELETE",
    body: JSON.stringify(data),
  });
};

/**
 * Retry logic for failed requests
 */
export const apiCallWithRetry = async <T = any>(
  endpoint: string,
  options?: RequestInit,
  maxRetries: number = 3
): Promise<T> => {
  let lastError: Error | null = null;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await apiCall<T>(endpoint, options);
    } catch (error: any) {
      lastError = error;
      
      // Don't retry on client errors (4xx)
      if (error.message.includes("400") || 
          error.message.includes("401") || 
          error.message.includes("403") ||
          error.message.includes("404") ||
          error.message.includes("422")) {
        throw error;
      }
      
      // Wait before retrying (exponential backoff)
      if (i < maxRetries - 1) {
        const delay = Math.pow(2, i) * 1000; // 1s, 2s, 4s
        console.log(`[API] Retrying in ${delay}ms... (attempt ${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  throw lastError || new Error("Request failed after retries");
};
