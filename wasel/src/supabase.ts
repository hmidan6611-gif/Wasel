import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";

// مشروع Supabase: wasel-delivery
// المفتاح هنا "publishable" — مسموح يكون داخل التطبيق، والحماية من قواعد RLS في قاعدة البيانات
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "https://wygyjsjhgpuyxhiufbfx.supabase.co";
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "sb_publishable_W7DMQhzkSlNnpf2arYK0IA_5Y9byXTD";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web",
  },
});

// تجديد الجلسة فقط والتطبيق مفتوح
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
