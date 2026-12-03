import { tr } from "../src/i18n";
import * as Clipboard from "expo-clipboard";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Share, Switch, Text, View } from "react-native";
import { useAuth } from "../src/auth";
import { Button, Card, Field, Muted, Row, s, Title } from "../src/components/ui";
import { confirm, notify } from "../src/confirm";
import { useStore } from "../src/store";
import { colors, F } from "../src/theme";
import { parseAmount } from "../src/utils";

/** إعدادات الشركة: الصلاحيات، إثبات التسليم، التوزيع التلقائي، وقت التوصيل، العمولات */
export default function CompanySettings() {
  const { company, updateCompany } = useStore();
  const { refresh } = useAuth();
  const [name, setName] = useState(company.name);
  const [support, setSupport] = useState(company.supportPhone);
  const [sla, setSla] = useState(String(company.slaMinutes));
  const [share, setShare] = useState(String(company.driverSharePct));
  const [restPct, setRestPct] = useState(String(company.restaurantCommissionPct));
  const [cashLimit, setCashLimit] = useState(String(company.cashLimit));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(company.name);
    setSupport(company.supportPhone);
  }, [company.name, company.supportPhone]);

  const toggle = async (key: string, value: boolean) => {
    if (await updateCompany({ [key]: value })) refresh();
  };

  const save = async () => {
    const slaN = Math.round(parseAmount(sla));
    const shareN = parseAmount(share);
    const restN = parseAmount(restPct);
    if (!name.trim()) return notify(tr("ناقص"), tr("اكتب اسم الشركة."));
    if (slaN < 10 || slaN > 240) return notify(tr("وقت التوصيل"), tr("اكتب رقم بين 10 و 240 دقيقة."));
    if (shareN > 100 || restN > 100) return notify(tr("النسبة"), tr("النسبة لازم تكون من 0 إلى 100."));
    const limitN = cashLimit.trim() ? parseAmount(cashLimit) : 0;
    if (!(limitN >= 0)) return notify(tr("حد الكاش"), tr("اكتب مبلغ صحيح (0 = بدون حد)."));
    setBusy(true);
    const ok = await updateCompany({ name: name.trim(), support_phone: support.trim(), sla_minutes: slaN, driver_share_pct: shareN, restaurant_commission_pct: restN, cash_limit: limitN });
    setBusy(false);
    if (ok) {
      await refresh();
      notify(tr("تم الحفظ"), tr("إعدادات الشركة تحدثت."));
    }
  };

  const newCode = () =>
    confirm(tr("رمز دعوة جديد"), tr("الرمز القديم بيوقف. تكمل؟"), async () => {
      const code = Math.random().toString(16).slice(2, 8).toUpperCase();
      if (await updateCompany({ invite_code: code })) refresh();
    });

  const invite = tr("انضم لشركة «{0}» في تطبيق واصل 📍\nسجّل حساب جديد واختر \"الانضمام لشركة\" واكتب الرمز: {1}", company.name, company.inviteCode);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: tr("إعدادات الشركة") }} />

      <Card style={{ backgroundColor: colors.primaryLight, borderColor: colors.primaryLight }}>
        <Muted>{tr("رمز الدعوة للموظفين والسائقين")}</Muted>
        <Text style={{ fontSize: 32, fontFamily: F.bold, letterSpacing: 4, color: colors.primaryDark, textAlign: "left" }}>{company.inviteCode}</Text>
        <Row style={{ marginTop: 8 }}>
          <Button label={tr("مشاركة")} icon="share-social-outline" onPress={() => Share.share({ message: invite })} style={{ flex: 1 }} />
          <Button
            label={tr("نسخ")}
            variant="outline"
            icon="copy-outline"
            onPress={async () => {
              await Clipboard.setStringAsync(company.inviteCode);
              notify(tr("تم النسخ"), company.inviteCode);
            }}
            style={{ flex: 1 }}
          />
        </Row>
        <Button label={tr("توليد رمز جديد")} variant="ghost" onPress={newCode} />
      </Card>

      <Card>
        <Title>{tr("بيانات الشركة")}</Title>
        <Field label={tr("اسم الشركة")} value={name} onChangeText={setName} />
        <Field label={tr("رقم خدمة العملاء (يظهر للعميل والسائق)")} value={support} onChangeText={setSupport} keyboardType="phone-pad" />
        <Field label={tr("الحد الأقصى لوقت التوصيل (دقيقة) — بعده الطلب متأخر")} value={sla} onChangeText={setSla} keyboardType="number-pad" />
      </Card>

      <Card>
        <Title>{tr("العمولات")}</Title>
        <Field label={tr("نصيب السائق من رسوم التوصيل (%)")} value={share} onChangeText={setShare} keyboardType="decimal-pad" />
        <Field label={tr("عمولة الشركة من قيمة طلبات المطاعم (%)")} value={restPct} onChangeText={setRestPct} keyboardType="decimal-pad" />
        <Muted>{tr("تقدر تحدد نسبة خاصة لكل سائق أو مطعم من صفحة التعديل.")}</Muted>
      </Card>

      <Card>
        <Title>{tr("💵 تحصيل الكاش")}</Title>
        <Field label={tr("حد الكاش عند السائق (د.ك) — بعده يوصلك تنبيه")} value={cashLimit} onChangeText={setCashLimit} keyboardType="decimal-pad" placeholder={tr("0 = بدون حد")} />
        <Toggle
          label={tr("السائق يخصم نصيبه من الكاش")}
          hint={tr("لو مفعّل، السائق ياخذ نصيبه من رسوم التوصيل من الكاش اللي معه ويسلّم الباقي. ينطبق على الطلبات اللي تتسلم بعد التفعيل.")}
          value={company.cashDeductShare}
          onChange={(v) => toggle("cash_deduct_share", v)}
        />
      </Card>

      <Button label={busy ? tr("جاري الحفظ...") : tr("حفظ")} icon="save-outline" onPress={save} disabled={busy} style={{ marginBottom: 14 }} />

      <Card>
        <Title>{tr("الصلاحيات وإثبات التسليم")}</Title>
        <Toggle
          label={tr("السائق لازم يقبل الطلب")}
          hint={tr("الطلب يوصل للسائق كعرض، يقبله أو يرفضه (والرفض ينسجل بسجله).")}
          value={company.requireDriverAccept}
          onChange={(v) => toggle("require_driver_accept", v)}
        />
        <Toggle
          label={tr("رمز تأكيد العميل (OTP) إلزامي")}
          hint={tr("ما يتسلّم الطلب إلا برمز 4 أرقام يعطيه العميل للسائق.")}
          value={company.requireOtp}
          onChange={(v) => toggle("require_otp", v)}
        />
        <Toggle label={tr("تصوير الطلب إلزامي عند التسليم")} hint={tr("السائق يصوّر الطلب عند الباب كإثبات.")} value={company.requirePhoto} onChange={(v) => toggle("require_photo", v)} />
        <Toggle
          label={tr("التوزيع التلقائي")}
          hint={tr("أي طلب جديد بدون سائق يتعيّن تلقائياً لأنسب سائق (المسافة، الضغط، المركبة، السرعة).")}
          value={company.autoAssign}
          onChange={(v) => toggle("auto_assign", v)}
        />
      </Card>

    </ScrollView>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border }}>
      <Row>
        <Text style={[s.bold, { flex: 1 }]}>{label}</Text>
        <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary }} />
      </Row>
      <Muted style={{ marginTop: 2 }}>{hint}</Muted>
    </View>
  );
}
