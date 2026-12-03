import type { ExpoConfig } from "expo/config";

// معرّف التطبيق — غيّره لمعرّف خاص فيك قبل أول نشر، ولا تغيّره بعدها
const bundleId = "com.wasel.delivery";

const config: ExpoConfig = {
  name: "واصل — إدارة التوصيل",
  slug: "wasel-delivery",
  version: "3.5.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "wasel",
  userInterfaceStyle: "automatic",
  splash: {
    image: "./assets/images/adaptive-icon.png",
    resizeMode: "contain",
    backgroundColor: "#0F6B6E",
  },
  extra: {
    // دعم الكتابة من اليمين لليسار
    supportsRTL: true,
    forcesRTL: true,
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? "",
    // رابط موقع التتبع بعد نشر نسخة الويب (مثال: https://wasel.expo.app)
    trackBaseUrl: process.env.EXPO_PUBLIC_TRACK_BASE_URL ?? "",
    // هل فيه مفتاح Google Maps؟ بدونه الخريطة تقفّل التطبيق على أندرويد، فنعرض بديل
    hasMapsKey: !!process.env.GOOGLE_MAPS_API_KEY,
    // إشعارات السيرفر والتطبيق مقفول تحتاج مشروع EAS (اختياري)
    ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: bundleId,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: bundleId,
    adaptiveIcon: {
      foregroundImage: "./assets/images/adaptive-icon.png",
      backgroundColor: "#0F6B6E",
    },
    permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "CAMERA"],
    config: {
      // ضع مفتاح Google Maps في متغير البيئة GOOGLE_MAPS_API_KEY (مطلوب للخريطة على أندرويد)
      googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY ?? "" },
    },
  },
  web: {
    bundler: "metro",
    output: "single",
    favicon: "./assets/images/icon.png",
  },
  plugins: [
    "expo-router",
    [
      "expo-image-picker",
      {
        cameraPermission: "يستخدم واصل الكاميرا لتصوير الطلب عند التسليم كإثبات.",
        photosPermission: "يستخدم واصل الصور لإرفاق صورة إثبات التسليم.",
      },
    ],
    "expo-notifications",
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "يستخدم واصل موقعك لعرض مكان السائق على الخريطة أثناء التوصيل.",
      },
    ],
  ],
  experiments: {
    // نسخة الويب على GitHub Pages تنخدم من /Wasel (يتحدد في سير عمل النشر)
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
    typedRoutes: false,
  },
};

export default config;
