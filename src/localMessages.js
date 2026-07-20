import AsyncStorage from "@react-native-async-storage/async-storage";

const STORE_PREFIX = "darkorbit:v1:messages";
const SETTINGS_KEY = "darkorbit:v1:settings";

function messageKey(scope, id) {
  return `${STORE_PREFIX}:${scope}:${id}`;
}

export async function loadLocalMessages(scope, id, fallback = []) {
  try {
    const raw = await AsyncStorage.getItem(messageKey(scope, id));
    if (!raw) {
      return fallback;
    }
    const messages = JSON.parse(raw);
    return Array.isArray(messages) ? messages : fallback;
  } catch (error) {
    console.log(`[dark-orbit] local message load failed scope=${scope} id=${id}: ${error.message}`);
    return fallback;
  }
}

export async function appendLocalMessage(scope, id, message) {
  const current = await loadLocalMessages(scope, id, []);
  const next = [...current, message];
  await AsyncStorage.setItem(messageKey(scope, id), JSON.stringify(next));
  return next;
}

export async function updateLocalMessage(scope, id, messageId, patch) {
  const current = await loadLocalMessages(scope, id, []);
  const next = current.map((message) => (message.id === messageId ? { ...message, ...patch } : message));
  await AsyncStorage.setItem(messageKey(scope, id), JSON.stringify(next));
  return next;
}

export async function loadSettings(fallback) {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch (error) {
    console.log(`[dark-orbit] settings load failed: ${error.message}`);
    return fallback;
  }
}

export async function saveSettings(settings) {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
