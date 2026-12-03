import { Alert, Platform } from "react-native";

// رسالة تأكيد تشتغل على الجوال والويب
export function confirm(title: string, message: string, onYes: () => void, yesLabel = "نعم") {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: "إلغاء", style: "cancel" },
    { text: yesLabel, style: "destructive", onPress: onYes },
  ]);
}

export function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n${message}`);
  else Alert.alert(title, message);
}
