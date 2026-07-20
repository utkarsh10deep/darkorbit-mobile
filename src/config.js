export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://192.168.88.10:8080/api";

export const REQUEST_TIMEOUT_MS = 8000;

export const CURRENT_USER_ID = process.env.EXPO_PUBLIC_USER_ID ?? "me";

export const ENABLE_INBOX_POLLING = process.env.EXPO_PUBLIC_ENABLE_INBOX_POLLING === "true";
