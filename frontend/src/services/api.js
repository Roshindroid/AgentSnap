import axios from 'axios';

/**
 * Central Axios instance for the AgentSnap backend.
 *
 * - Base URL comes from VITE_API_BASE_URL (default "/api", which the
 *   Vite dev server proxies to Django — see vite.config.js).
 * - Bearer auth: call setAuthToken(apiKey) after registration/login in
 *   later phases; the token is attached automatically. No key is ever
 *   hardcoded here.
 * - Errors are normalized to { status, detail, fieldErrors, isNetworkError }
 *   so pages can render DRF field errors and generic messages uniformly.
 */

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    Accept: 'application/json',
  },
});

let authToken = null;

export function setAuthToken(token) {
  authToken = token || null;
}

export function getAuthToken() {
  return authToken;
}

let unauthorizedHandler = null;

/**
 * Register a callback invoked on HTTP 401 responses (session expired /
 * invalid key), unless the request sets `skipUnauthorizedHandling`.
 * AuthContext uses this to clear the session and redirect to reconnect.
 * HTTP 403 never triggers it: access-denied is shown without logout.
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler || null;
}

api.interceptors.request.use((config) => {
  if (authToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${authToken}`;
  }
  return config;
});

export function normalizeApiError(error) {
  if (error && error.isAxiosError) {
    const status = error.response?.status ?? null;
    const data = error.response?.data ?? null;

    let detail = 'Something went wrong. Please try again.';
    let fieldErrors = {};

    if (data && typeof data === 'object') {
      if (typeof data.detail === 'string') {
        detail = data.detail;
      }
      for (const [field, messages] of Object.entries(data)) {
        if (field !== 'detail' && Array.isArray(messages)) {
          fieldErrors[field] = messages.join(' ');
        }
      }
      if (fieldErrors.non_field_errors && detail === 'Something went wrong. Please try again.') {
        detail = fieldErrors.non_field_errors;
      }
    }

    return {
      status,
      detail,
      fieldErrors,
      data,
      isNetworkError: !error.response,
      originalError: error,
    };
  }

  return {
    status: null,
    detail: error?.message || 'Something went wrong. Please try again.',
    fieldErrors: {},
    data: null,
    isNetworkError: false,
    originalError: error,
  };
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalized = normalizeApiError(error);
    if (
      normalized.status === 401 &&
      !error.config?.skipUnauthorizedHandling &&
      unauthorizedHandler
    ) {
      unauthorizedHandler(normalized);
    }
    return Promise.reject(normalized);
  },
);

export default api;
