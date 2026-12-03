import { Pressable, Text, View } from "react-native";
import { LANGS, useLang } from "../i18n";
import { colors } from "../theme";
import { s } from "./ui";

/** اختيار اللغة (بأسماء اللغات بلغتها) */
export function LanguagePicker({ dark }: { dark?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
      {LANGS.map((l) => {
        const active = l.code === lang;
        return (
          <Pressable
            key={l.code}
            onPress={() => setLang(l.code)}
            style={[
              s.chip,
              { paddingHorizontal: 14, paddingVertical: 8 },
              dark && { backgroundColor: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.35)" },
              active && (dark ? { backgroundColor: "#fff", borderColor: "#fff" } : s.chipActive),
            ]}
          >
            <Text style={[s.chipText, { fontSize: 15 }, dark && { color: "#fff" }, active && { color: dark ? colors.primary : "#fff" }]}>{l.native}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
