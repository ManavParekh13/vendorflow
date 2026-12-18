import axios from 'axios';

const TOKEN_KEY = 'vendorflow.token';

// localStorage is readable by any script on this origin; the XSS trade-off is documented (D-05).
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const UNAUTHORIZED_EVENT = 'vendorflow:unauthorized';

export const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api/v1`,
  // Generous, so a sleeping free-tier API can cold-start without the request failing.
  timeout: 60_000,
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    // A 401 on any authenticated call means the token is expired or the account changed.
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
      tokenStore.clear();
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    return Promise.reject(error);
  },
);

/** Unwraps the `{ success, data }` envelope. */
export const unwrap = (promise) => promise.then((res) => res.data.data);

/** `{ code, message }` for any failed request, with a readable message for network failures. */
export function apiError(error) {
  const body = error?.response?.data?.error;
  if (body) return body;
  if (error?.response)
    return { code: 'HTTP_ERROR', message: `Request failed (${error.response.status})` };
  return {
    code: 'NETWORK_ERROR',
    message: 'Cannot reach the server. It may be starting up; try again in a moment.',
  };
}
