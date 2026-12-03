import AsyncStorage from "@react-native-async-storage/async-storage";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import * as SystemUI from "expo-system-ui";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Platform, useColorScheme } from "react-native";
import { applyTheme, colors } from "./theme";

export type ThemePref = "system" | "light" | "dark";
const KEY = "wasel:theme";

const Ctx = createContext<{ pref: ThemePref; dark: boolean; setPref: (p: ThemePref) => void }>({ pref: "system", dark: false, setPref: () => {} });

/** الوضع الليلي: تلقائي (حسب الجوال) أو فاتح أو داكن — محفوظ على الجهاز */
export function ThemeModeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setPrefState(v === "light" || v === "dark" ? v : "system"))
      .catch(() => setPrefState("system"));
  }, []);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(KEY, p).catch(() => {});
  }, []);

  const dark = pref === "dark" || (pref === "system" && system === "dark");
  // نطبّق الألوان قبل ما ترسم الشاشات (الشجرة كلها تنعاد مع المفتاح)
  if (pref) applyTheme(dark);

  useEffect(() => {
    if (!pref) return;
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.body.style.backgroundColor = colors.bg;
      document.documentElement.style.colorScheme = dark ? "dark" : "light";
    }
  }, [dark, pref]);

  if (!pref) return null;
  const base = dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: colors.bg, card: colors.card, text: colors.text, border: colors.border, primary: colors.primary },
  };
  return (
    <Ctx.Provider value={{ pref, dark, setPref }}>
      <ThemeProvider value={navTheme}>
        <React.Fragment key={dark ? "dark" : "light"}>{children}</React.Fragment>
      </ThemeProvider>
    </Ctx.Provider>
  );
}

export const useThemeMode = () => useContext(Ctx);
