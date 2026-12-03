import { tr } from "../src/i18n";
import { router, Stack } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { ProGate } from "../src/components/ProGate";
import { Button, Card, s, Title } from "../src/components/ui";
import { askAssistant, managementInsights } from "../src/insights";
import { useStore } from "../src/store";
import { colors, F } from "../src/theme";

// قيم تنحفظ بالعربي، والعرض يترجم
const suggestions = ["شنو وضع الشركة؟", "الطلبات المتأخرة", "أرباح الشهر", "أفضل سائق هالأسبوع", "مين أنسب سائق الحين؟", "الشكاوى", "الإلغاءات اليوم", "المخالفات", "كم طلب اليوم؟"];

type Msg = { from: "me" | "bot"; text: string };

/** المساعد الذكي للإدارة: ملخص تلقائي + أسئلة بلغة عادية */
export default function AssistantGate() {
  return (
    <ProGate feature={tr("المساعد الذكي")}>
      <Assistant />
    </ProGate>
  );
}

function Assistant() {
  const store = useStore();
  const insights = useMemo(() => managementInsights(store, store.company), [store]);
  const [q, setQ] = useState("");
  const [chat, setChat] = useState<Msg[]>([]);
  const scroll = useRef<ScrollView>(null);

  const ask = (text: string) => {
    if (!text.trim()) return;
    const answer = askAssistant(text, store, store.company);
    setChat((c) => [...c, { from: "me", text }, { from: "bot", text: answer }]);
    setQ("");
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: tr("المساعد الذكي") }} />
      <ScrollView ref={scroll} style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 20 }]} keyboardShouldPersistTaps="handled">
        <Card style={{ backgroundColor: colors.purpleBg, borderColor: colors.purpleBorder }}>
          <Title style={{ color: colors.purple }}>{tr("✨ ملخص الحين")}</Title>
          {insights.map((i, k) => (
            <View key={k} style={{ marginBottom: 8 }}>
              <Text style={s.text}>
                {i.icon} {i.text}
              </Text>
              {i.action && (
                <Pressable onPress={() => router.push(i.action!.href as never)}>
                  <Text style={{ color: colors.primary, fontFamily: F.bold, textAlign: "left", marginTop: 2 }}>{i.action.label} ←</Text>
                </Pressable>
              )}
            </View>
          ))}
        </Card>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
          {suggestions.map((t) => (
            <Pressable key={t} onPress={() => ask(tr(t))} style={s.chip}>
              <Text style={s.chipText}>{tr(t)}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {chat.map((m, i) => (
          <View
            key={i}
            style={{
              alignSelf: m.from === "me" ? "flex-start" : "flex-end",
              maxWidth: "88%",
              backgroundColor: m.from === "me" ? colors.primary : "#fff",
              borderWidth: m.from === "me" ? 0 : 1,
              borderColor: colors.border,
              borderRadius: 14,
              padding: 12,
              marginTop: 10,
            }}
          >
            <Text style={{ color: m.from === "me" ? "#fff" : colors.text, fontSize: 15, lineHeight: 23, textAlign: "left" }}>{m.text}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 8, padding: 10, backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.border }}>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={tr("اسأل عن الطلبات، السائقين، الأرباح...")}
          placeholderTextColor={colors.placeholder}
          onSubmitEditing={() => ask(q)}
          returnKeyType="send"
          style={[s.input, { flex: 1 }]}
        />
        <Button label={tr("اسأل")} icon="send" onPress={() => ask(q)} />
      </View>
    </KeyboardAvoidingView>
  );
}
