import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { notify } from "../confirm";
import { supabase } from "../supabase";
import { colors } from "../theme";
import { Button, Field, Muted, s, Segmented } from "./ui";

export function LoginScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.trim() || password.length < 6) return notify("ناقص", "اكتب الإيميل وكلمة مرور 6 أحرف أو أكثر.");
    setBusy(true);
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) notify("ما قدرنا ندخلك", "تأكد من الإيميل وكلمة المرور، أو إنك فعّلت حسابك من رسالة الإيميل.");
    } else {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
      if (error) notify("خطأ", error.message);
      else if (!data.session) notify("تم إنشاء الحساب", "افتح إيميلك واضغط رابط التفعيل، بعدين سجّل دخول.");
    }
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.primary }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", marginBottom: 28 }}>
          <Text style={{ fontSize: 56 }}>📍</Text>
          <Text style={{ color: "#fff", fontSize: 30, fontWeight: "800", marginTop: 6 }}>واصل</Text>
          <Text style={{ color: colors.primaryLight, fontSize: 15 }}>إدارة التوصيل</Text>
        </View>
        <View style={[s.card, { padding: 20 }]}>
          <Segmented
            options={[
              { value: "login", label: "تسجيل الدخول" },
              { value: "signup", label: "حساب جديد" },
            ]}
            value={mode}
            onChange={setMode}
          />
          <View style={{ height: 16 }} />
          <Field label="الإيميل" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          <Button label={busy ? "لحظة..." : mode === "login" ? "دخول" : "إنشاء حساب"} onPress={submit} disabled={busy} />
          {mode === "signup" && (
            <Muted style={{ marginTop: 12 }}>
              أول حساب يتسجّل يصير المدير. الحسابات بعده تحتاج موافقة المدير من الإعدادات.
            </Muted>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function PendingScreen({ email, onRefresh, onSignOut }: { email?: string; onRefresh: () => void; onSignOut: () => void }) {
  return (
    <View style={[s.screen, { justifyContent: "center", padding: 24 }]}>
      <View style={[s.card, { alignItems: "center", padding: 24 }]}>
        <Text style={{ fontSize: 46 }}>⏳</Text>
        <Text style={[s.bold, { marginTop: 10, textAlign: "center" }]}>حسابك بانتظار موافقة المدير</Text>
        <Muted style={{ marginTop: 6, textAlign: "center" }}>{email}</Muted>
        <Muted style={{ marginTop: 6, textAlign: "center" }}>اطلب من المدير يوافق عليك من صفحة الإعدادات.</Muted>
        <Button label="تحقق مرة ثانية" icon="refresh" onPress={onRefresh} style={{ marginTop: 18, alignSelf: "stretch" }} />
        <Button label="تسجيل خروج" variant="ghost" onPress={onSignOut} />
      </View>
    </View>
  );
}
