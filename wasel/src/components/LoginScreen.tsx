import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { roleLabel, type StaffInfo } from "../auth";
import { notify } from "../confirm";
import { supabase } from "../supabase";
import { colors } from "../theme";
import { Button, Field, Muted, s, Segmented } from "./ui";

function Shell({ children, subtitle = "منصة إدارة التوصيل" }: { children: React.ReactNode; subtitle?: string }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.primary }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, maxWidth: 520, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", marginBottom: 28 }}>
          <Text style={{ fontSize: 56 }}>📍</Text>
          <Text style={{ color: "#fff", fontSize: 30, fontWeight: "800", marginTop: 6 }}>واصل</Text>
          <Text style={{ color: colors.primaryLight, fontSize: 15 }}>{subtitle}</Text>
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function LoginScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.trim() || password.length < 6) return notify("ناقص", "اكتب الإيميل وكلمة مرور 6 أحرف أو أكثر.");
    if (mode === "signup" && !name.trim()) return notify("ناقص", "اكتب اسمك.");
    setBusy(true);
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) notify("ما قدرنا ندخلك", "تأكد من الإيميل وكلمة المرور، أو إنك فعّلت حسابك من رسالة الإيميل.");
    } else {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() } } });
      if (error) notify("خطأ", error.message);
      else if (!data.session) notify("تم إنشاء الحساب", "افتح إيميلك واضغط رابط التفعيل، بعدين سجّل دخول.");
    }
    setBusy(false);
  };

  return (
    <Shell>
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
        {mode === "signup" && <Field label="الاسم" value={name} onChangeText={setName} autoComplete="name" />}
        <Field label="الإيميل" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <Button label={busy ? "لحظة..." : mode === "login" ? "دخول" : "إنشاء حساب"} onPress={submit} disabled={busy} />
        {mode === "signup" && (
          <Muted style={{ marginTop: 12 }}>بعد إنشاء الحساب تقدر تسوي شركة جديدة، أو تنضم لشركتك برمز الدعوة (موظف أو سائق).</Muted>
        )}
      </View>
    </Shell>
  );
}

/** حساب بدون شركة: ينشئ شركة أو ينضم برمز */
export function OnboardingScreen({
  onDone,
  onSignOut,
  email,
  footer,
}: {
  onDone: () => void;
  onSignOut: () => void;
  email?: string;
  footer?: React.ReactNode;
}) {
  const [mode, setMode] = useState<"join" | "create">("join");
  const [code, setCode] = useState("");
  const [asDriver, setAsDriver] = useState<"staff" | "driver">("driver");
  const [companyName, setCompanyName] = useState("");
  const [support, setSupport] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    if (mode === "create") {
      if (!companyName.trim()) {
        setBusy(false);
        return notify("ناقص", "اكتب اسم الشركة.");
      }
      const { error } = await supabase.rpc("create_company", { p_name: companyName.trim(), p_support_phone: support.trim() });
      if (error) notify("خطأ", error.message);
    } else {
      if (code.trim().length < 4) {
        setBusy(false);
        return notify("ناقص", "اكتب رمز الدعوة اللي عطاك إياه مدير الشركة.");
      }
      const { data, error } = await supabase.rpc("join_company", { p_code: code.trim(), p_as_driver: asDriver === "driver" });
      if (error) notify("ما نجح", error.message.includes("invalid") ? "رمز الدعوة غير صحيح." : error.message);
      else notify("تم", `طلبك وصل لشركة «${data}». انتظر موافقة المدير.`);
    }
    setBusy(false);
    onDone();
  };

  return (
    <Shell subtitle="خطوة أخيرة">
      <View style={[s.card, { padding: 20 }]}>
        <Segmented
          options={[
            { value: "join", label: "الانضمام لشركة" },
            { value: "create", label: "إنشاء شركة جديدة" },
          ]}
          value={mode}
          onChange={setMode}
        />
        <View style={{ height: 16 }} />
        {mode === "join" ? (
          <>
            <Field label="رمز الدعوة" value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="مثال: F0CFCF" />
            <Text style={s.label}>أنضم كـ</Text>
            <Segmented
              options={[
                { value: "driver", label: "سائق" },
                { value: "staff", label: "موظف" },
              ]}
              value={asDriver}
              onChange={setAsDriver}
            />
            <View style={{ height: 16 }} />
          </>
        ) : (
          <>
            <Field label="اسم الشركة" value={companyName} onChangeText={setCompanyName} />
            <Field label="رقم خدمة العملاء" value={support} onChangeText={setSupport} keyboardType="phone-pad" />
            <Muted style={{ marginBottom: 12 }}>بتكون مالك الشركة، وتقدر تدعو موظفينك وسائقينك برمز الدعوة من الإعدادات.</Muted>
          </>
        )}
        <Button label={busy ? "لحظة..." : mode === "join" ? "إرسال طلب الانضمام" : "إنشاء الشركة"} onPress={submit} disabled={busy} />
        <Button label="تسجيل خروج" variant="ghost" onPress={onSignOut} />
        {email ? <Muted style={{ textAlign: "center" }}>{email}</Muted> : null}
      </View>
      {footer}
    </Shell>
  );
}

export function PendingScreen({
  staff,
  companyName,
  onRefresh,
  onSignOut,
  onCancel,
}: {
  staff: StaffInfo;
  companyName?: string;
  onRefresh: () => void;
  onSignOut: () => void;
  onCancel: () => void;
}) {
  return (
    <Shell subtitle={companyName}>
      <View style={[s.card, { alignItems: "center", padding: 24 }]}>
        <Text style={{ fontSize: 46 }}>⏳</Text>
        <Text style={[s.bold, { marginTop: 10, textAlign: "center" }]}>طلبك بانتظار موافقة مدير الشركة</Text>
        <Muted style={{ marginTop: 6, textAlign: "center" }}>
          {staff.email} · {roleLabel[staff.role]}
        </Muted>
        <Button label="تحقق مرة ثانية" icon="refresh" onPress={onRefresh} style={{ marginTop: 18, alignSelf: "stretch" }} />
        <Button label="إلغاء الطلب واختيار شركة ثانية" variant="ghost" onPress={onCancel} />
        <Button label="تسجيل خروج" variant="ghost" onPress={onSignOut} />
      </View>
    </Shell>
  );
}

export function InactiveScreen({ onSignOut }: { onSignOut: () => void }) {
  return (
    <Shell>
      <View style={[s.card, { alignItems: "center", padding: 24 }]}>
        <Text style={{ fontSize: 46 }}>⛔</Text>
        <Text style={[s.bold, { marginTop: 10, textAlign: "center" }]}>حساب الشركة موقوف</Text>
        <Muted style={{ marginTop: 6, textAlign: "center" }}>تواصل مع إدارة منصة واصل.</Muted>
        <Button label="تسجيل خروج" variant="ghost" onPress={onSignOut} />
      </View>
    </Shell>
  );
}
