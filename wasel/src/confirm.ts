import { t } from "./i18n";
import { Alert, Platform } from "react-native";

// رسالة تأكيد تشتغل على الجوال والويب
export function confirm(title: string, message: string, onYes: () => void, yesLabel = t("yes")) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: t("cancel"), style: "cancel" },
    { text: yesLabel, style: "destructive", onPress: onYes },
  ]);
}

export function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n${message}`);
  else Alert.alert(title, message);
}
