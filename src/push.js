import { Platform } from "react-native";
import { api } from "./api";

export async function registerPushNotifications() {
  try {
    const Notifications = await import("expo-notifications");
    const Device = await import("expo-device");
    if (!Device.isDevice) {
      console.log("[dark-orbit:push] skipped: physical device required");
      return null;
    }

    const current = await Notifications.getPermissionsAsync();
    let finalStatus = current.status;
    if (finalStatus !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== "granted") {
      console.log("[dark-orbit:push] skipped: permission not granted");
      return null;
    }

    const tokenResponse = await Notifications.getExpoPushTokenAsync();
    const pushToken = tokenResponse.data;
    await api.registerDevice({
      platform: Platform.OS,
      pushToken,
      publicKey: "dev-public-key"
    });
    console.log("[dark-orbit:push] registered push token");
    return pushToken;
  } catch (error) {
    console.log(`[dark-orbit:push] unavailable: ${error.message}`);
    return null;
  }
}
