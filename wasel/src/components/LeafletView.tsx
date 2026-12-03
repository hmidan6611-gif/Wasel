import { Linking } from "react-native";
import { WebView } from "react-native-webview";

// صفحة أساس للخريطة: خوادم OpenStreetMap تطلب Referer صحيح مع طلبات الخريطة
const BASE_URL = "https://hmidan6611-gif.github.io/Wasel/";

/** الجوال: نفس خريطة OpenStreetMap (Leaflet) داخل WebView — بدون Google وبدون مفتاح */
export function LeafletView({ html, title }: { html: string; title: string }) {
  return (
    <WebView
      source={{ html, baseUrl: BASE_URL }}
      originWhitelist={["*"]}
      accessibilityLabel={title}
      style={{ flex: 1, backgroundColor: "transparent" }}
      javaScriptEnabled
      domStorageEnabled
      nestedScrollEnabled
      setSupportMultipleWindows={false}
      // أي رابط ينضغط داخل الخريطة (مثل حقوق OpenStreetMap) يفتح برا
      onShouldStartLoadWithRequest={(req) => {
        if (req.url === BASE_URL || req.url.startsWith("about:") || req.url.startsWith("data:")) return true;
        Linking.openURL(req.url).catch(() => {});
        return false;
      }}
    />
  );
}
