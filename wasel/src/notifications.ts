import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// تنبيهات محلية: تشتغل في Expo Go والتطبيق مفتوح أو بالخلفية القريبة
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let ready: Promise<boolean> | null = null;

export function setupNotifications() {
  if (Platform.OS === "web") return Promise.resolve(false);
  if (!ready) {
    ready = (async () => {
      try {
        if (Platform.OS === "android") {
          await Notifications.setNotificationChannelAsync("orders", {
            name: "الطلبات",
            importance: Notifications.AndroidImportance.HIGH,
            sound: "default",
            vibrationPattern: [0, 300, 200, 300],
          });
        }
        const current = await Notifications.getPermissionsAsync();
        if (current.granted) return true;
        const asked = await Notifications.requestPermissionsAsync();
        return asked.granted;
      } catch {
        return false;
      }
    })();
  }
  return ready;
}

export async function showNotification(title: string, body: string, data?: Record<string, string>) {
  if (!(await setupNotifications())) return;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: "default" },
    trigger: Platform.OS === "android" ? { channelId: "orders" } : null,
  });
}
