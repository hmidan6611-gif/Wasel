import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { roleLabel, type StaffInfo } from "../auth";
import { notify } from "../confirm";
import { t, tr } from "../i18n";
import { StormSky, type StormHandle } from "../storm/StormSky";
import { LanguagePicker } from "./LanguagePicker";
import { supabase } from "../supabase";
import { colors, F } from "../theme";
import { Logo } from "./Logo";
import { type Fx, FxCard, FxMessage, useLoginFx } from "./LoginFx";
import { Button, Field, Muted, s, Segmented } from "./ui";

const SOUND_KEY = "wasel:sound";

/** خلفية الدخول: سماء عاصفة (اضغط على السماء ينزل برق) */
function Shell({ children, subtitle = t("app_tagline"), fx }: { children: React.ReactNode; subtitle?: string; fx?: Fx }) {
  const own = useRef<StormHandle>(null);
  const sky = fx?.sky ?? own;
  const [sound, setSound] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(SOUND_KEY).then((v) => {
      if (v === "off") {
        setSound(false);
        setTimeout(() => sky.current?.sound(false), 600);
      }
    });
  }, [sky]);
  const toggleSound = () => {
    const on = !sound;
    setSound(on);
    sky.current?.unlock();
    sky.current?.sound(on);
    AsyncStorage.setItem(SOUND_KEY, on ? "on" : "off").catch(() => {});
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#05070b" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StormSky ref={sky} />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View
          style={{ flex: 1, justifyContent: "center", padding: 24, maxWidth: 520, width: "100%", alignSelf: "center" }}
          onStartShouldSetResponder={() => true}
          onResponderRelease={(e) => sky.current?.tap(e.nativeEvent.pageX)}
        >
          <View style={{ alignItems: "center", marginBottom: 28 }}>
            <Logo />
            <Text style={{ color: "#fff", fontSize: 34, fontFamily: F.bold, marginTop: 10, textShadowColor: "rgba(0,0,0,.5)", textShadowRadius: 12 }}>{tr("واصل")}</Text>
            <Text style={{ color: "#B9D9E3", fontSize: 15, fontFamily: F.regular }}>{subtitle}</Text>
          </View>
          <View style={{ marginBottom: 18 }}>
            <LanguagePicker dark />
          </View>
          {children}
          <Text style={{ color: "rgba(200,220,235,.55)", fontSize: 11, fontFamily: F.regular, textAlign: "center", marginTop: 14 }}>
            {t("storm_hint")}
          </Text>
        </View>
      </ScrollView>
      <Pressable
        onPress={toggleSound}
        accessibilityLabel={t("sound")}
        hitSlop={10}
        style={{
          position: "absolute",
          top: Platform.OS === "web" ? 14 : 44,
          left: 14,
          width: 36,
          height: 36,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: "rgba(255,255,255,.14)",
          backgroundColor: "rgba(10,14,20,.45)",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize: 15 }}>{sound ? "🔊" : "🔇"}</Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

export function LoginScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const fx = useLoginFx();

  const submit = async () => {
    if (busy) return;
    const bad = [!email.trim() && "email", password.length < 6 && "password", mode === "signup" && !name.trim() && "name"].filter(Boolean) as string[];
    if (bad.length) return fx.errorEvent(bad.includes("name") && bad.length === 1 ? t("missing_name") : t("missing_creds"), bad);
    setBusy(true);
    fx.setMsg(null);
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) fx.errorEvent(t("login_fail"), ["email", "password"]);
      else fx.successEvent();
    } else {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() } } });
      if (error) fx.errorEvent(error.message, ["email"]);
      else if (!data.session) fx.successEvent(t("account_created"));
      else fx.successEvent();
    }
    setBusy(false);
  };

  const edit = (f: string, set: (v: string) => void) => (v: string) => {
    set(v);
    fx.clearField(f);
  };

  return (
    <Shell fx={fx}>
      <FxCard fx={fx} style={[s.card, { padding: 20 }]}>
        <Segmented
          options={[
            { value: "login", label: t("login") },
            { value: "signup", label: t("signup") },
          ]}
          value={mode}
          onChange={setMode}
        />
        <View style={{ height: 16 }} />
        {mode === "signup" && <Field label={t("name")} value={name} onChangeText={edit("name", setName)} autoComplete="name" error={fx.isBad("name")} />}
        <Field
          label={t("email")}
          value={email}
          onChangeText={edit("email", setEmail)}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          error={fx.isBad("email")}
        />
        <Field
          label={t("password")}
          value={password}
          onChangeText={edit("password", setPassword)}
          secureTextEntry
          autoComplete="password"
          error={fx.isBad("password")}
          onSubmitEditing={submit}
        />
        <Button label={busy ? t("wait") : mode === "login" ? t("enter") : t("create_account")} onPress={submit} disabled={busy} />
        <FxMessage fx={fx} />
        {mode === "signup" && <Muted style={{ marginTop: 12 }}>{t("signup_hint")}</Muted>}
      </FxCard>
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
        return notify(t("missing"), t("missing_company_name"));
      }
      const { error } = await supabase.rpc("create_company", { p_name: companyName.trim(), p_support_phone: support.trim() });
      if (error) notify(t("error"), error.message);
    } else {
      if (code.trim().length < 4) {
        setBusy(false);
        return notify(t("missing"), t("missing_code"));
      }
      const { data, error } = await supabase.rpc("join_company", { p_code: code.trim(), p_as_driver: asDriver === "driver" });
      if (error) notify(t("failed"), error.message.includes("invalid") ? t("invalid_code") : error.message);
      else notify(t("done"), t("join_sent", { x: String(data) }));
    }
    setBusy(false);
    onDone();
  };

  return (
    <Shell subtitle={t("last_step")}>
      <View style={[s.card, { padding: 20 }]}>
        <Segmented
          options={[
            { value: "join", label: t("join_company") },
            { value: "create", label: t("create_company") },
          ]}
          value={mode}
          onChange={setMode}
        />
        <View style={{ height: 16 }} />
        {mode === "join" ? (
          <>
            <Field label={t("invite_code")} value={code} onChangeText={setCode} autoCapitalize="characters" placeholder={t("invite_eg")} />
            <Text style={s.label}>{t("join_as")}</Text>
            <Segmented
              options={[
                { value: "driver", label: t("role_driver") },
                { value: "staff", label: t("as_staff") },
              ]}
              value={asDriver}
              onChange={setAsDriver}
            />
            <View style={{ height: 16 }} />
          </>
        ) : (
          <>
            <Field label={t("company_name")} value={companyName} onChangeText={setCompanyName} />
            <Field label={t("support_phone")} value={support} onChangeText={setSupport} keyboardType="phone-pad" />
            <Muted style={{ marginBottom: 12 }}>{t("owner_hint")}</Muted>
          </>
        )}
        <Button label={busy ? t("wait") : mode === "join" ? t("send_join") : t("create_company_btn")} onPress={submit} disabled={busy} />
        <Button label={t("logout")} variant="ghost" onPress={onSignOut} />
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
        <Text style={[s.bold, { marginTop: 10, textAlign: "center" }]}>{t("pending_title")}</Text>
        <Muted style={{ marginTop: 6, textAlign: "center" }}>
          {staff.email} · {roleLabel[staff.role]}
        </Muted>
        <Button label={t("check_again")} icon="refresh" onPress={onRefresh} style={{ marginTop: 18, alignSelf: "stretch" }} />
        <Button label={t("cancel_request")} variant="ghost" onPress={onCancel} />
        <Button label={t("logout")} variant="ghost" onPress={onSignOut} />
      </View>
    </Shell>
  );
}

export function InactiveScreen({ onSignOut }: { onSignOut: () => void }) {
  return (
    <Shell>
      <View style={[s.card, { alignItems: "center", padding: 24 }]}>
        <Text style={{ fontSize: 46 }}>⛔</Text>
        <Text style={[s.bold, { marginTop: 10, textAlign: "center" }]}>{t("suspended")}</Text>
        <Muted style={{ marginTop: 6, textAlign: "center" }}>{t("contact_platform")}</Muted>
        <Button label={t("logout")} variant="ghost" onPress={onSignOut} />
      </View>
    </Shell>
  );
}
