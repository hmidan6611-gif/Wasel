import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { notify } from "../confirm";
import { AREAS, areaCenter, areaSearchText, findArea, formatAddress, GOVERNORATES, type KwAddress, parseAddress, resolveMapLink } from "../kuwait";
import { colors } from "../theme";
import { parseLatLng } from "../utils";
import { Button, Field, Muted, PickList, s } from "./ui";

/** حقول العنوان الكويتي (للمدير والموظف) + لصق العنوان من الواتساب */
export function AddressForm({
  value,
  onChange,
  loc,
  onLoc,
}: {
  value: KwAddress;
  onChange: (a: KwAddress) => void;
  loc: string;
  onLoc: (v: string) => void;
}) {
  const [paste, setPaste] = useState("");
  const [reading, setReading] = useState(false);
  const set = (patch: Partial<KwAddress>) => onChange({ ...value, ...patch });
  const point = parseLatLng(loc);
  const area = findArea(value.area);

  const areaOptions = useMemo(
    () => AREAS.map((a) => ({ value: a.ar, label: a.ar, sub: `${a.en} · ${GOVERNORATES[a.gov].ar}`, search: areaSearchText(a) })),
    []
  );

  const readPaste = async () => {
    if (!paste.trim()) return;
    const p = parseAddress(paste);
    const { point: pt, ...fields } = p;
    const merged: KwAddress = { ...value, ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v)) };
    if (pt) onLoc(`${pt.lat},${pt.lng}`);
    if (!pt && p.mapLink) {
      setReading(true);
      const r = await resolveMapLink(p.mapLink);
      setReading(false);
      if (r) {
        onLoc(`${r.lat},${r.lng}`);
        delete merged.mapLink;
      }
    }
    onChange(merged);
    setPaste("");
    const got = [p.area && "المنطقة", p.block && "القطعة", p.street && "الشارع", p.avenue && "الجادة", p.house && "المنزل", (pt || p.mapLink) && "الموقع"].filter(Boolean);
    if (!got.length) notify("ما قدرنا نقرأ العنوان", "عبّ الحقول تحت يدوياً، والنص انحط في الوصف الإضافي.");
  };

  const preview = formatAddress(value);

  return (
    <View>
      <View style={[s.card, { backgroundColor: colors.tealBg, borderColor: colors.primaryLight }]}>
        <Text style={[s.bold, { marginBottom: 6 }]}>📋 لصق العنوان من الواتساب</Text>
        <Field
          label="الصق رسالة العميل (عنوان أو رابط موقع) واحنا نوزعها على الحقول"
          value={paste}
          onChangeText={setPaste}
          multiline
          placeholder="مثال: سالمية ق10 ش5 ج3 م12 أو رابط خرائط Google"
        />
        <Button label={reading ? "جاري قراءة الرابط..." : "اقرأ العنوان"} icon="sparkles-outline" variant="outline" disabled={!paste.trim() || reading} onPress={readPaste} />
      </View>

      <Text style={s.label}>المنطقة</Text>
      <PickList options={areaOptions} value={area?.ar ?? ""} onChange={(v) => set({ area: v })} placeholder={area ? "تغيير المنطقة: اكتب اسمها" : "ابحث عن المنطقة (عربي أو English)"} max={5} collapse />
      {value.area && !area ? <Muted style={{ marginBottom: 8 }}>المنطقة: {value.area}</Muted> : null}
      <View style={{ height: 10 }} />

      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="القطعة" value={value.block ?? ""} onChangeText={(block) => set({ block })} keyboardType="number-pad" placeholder="10" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="الشارع" value={value.street ?? ""} onChangeText={(street) => set({ street })} placeholder="5 أو اسم الشارع" />
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="الجادة (اختياري)" value={value.avenue ?? ""} onChangeText={(avenue) => set({ avenue })} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="المنزل / العمارة" value={value.house ?? ""} onChangeText={(house) => set({ house })} placeholder="12" />
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="الدور (اختياري)" value={value.floor ?? ""} onChangeText={(floor) => set({ floor })} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="الشقة (اختياري)" value={value.apt ?? ""} onChangeText={(apt) => set({ apt })} />
        </View>
      </View>
      <Field
        label="الرقم الآلي للعنوان (اختياري)"
        value={value.paci ?? ""}
        onChangeText={(paci) => set({ paci: paci.replace(/[^0-9٠-٩]/g, "") })}
        keyboardType="number-pad"
        placeholder="من تطبيق هويتي أو Kuwait Finder"
        maxLength={10}
      />
      <Field label="وصف إضافي للسائق (اختياري)" value={value.extra ?? ""} onChangeText={(extra) => set({ extra })} placeholder="مثال: الباب الأسود، جنب المسجد" />

      <Field
        label="موقع العميل (اختياري): رابط خرائط Google أو الإحداثيات"
        value={loc}
        onChangeText={onLoc}
        autoCapitalize="none"
        placeholder="https://maps.google.com/... أو 29.37,47.98"
      />
      {loc ? (
        <Muted style={{ marginTop: -8, marginBottom: 12, color: point ? colors.success : colors.warning }}>
          {point ? `📍 ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)} — موقع دقيق` : "ما قدرنا نطلع الإحداثيات من الرابط، بس السائق يقدر يفتحه"}
        </Muted>
      ) : area ? (
        <Muted style={{ marginTop: -8, marginBottom: 12 }}>بدون رابط: نستخدم موقع تقريبي لمنطقة {area.ar} لاختيار السائق والوقت المتوقع.</Muted>
      ) : null}

      {preview ? (
        <View style={[s.card, { backgroundColor: colors.surface2 }]}>
          <Muted>العنوان اللي بينحفظ:</Muted>
          <Text style={[s.text, { marginTop: 2 }]}>{preview}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** الحالة الابتدائية من عنوان نصي محفوظ + الإحداثيات */
export function initAddress(text?: string, lat?: number, lng?: number): { addr: KwAddress; loc: string } {
  const { point, mapLink, ...addr } = parseAddress(text ?? "");
  const loc = lat != null && lng != null ? `${lat},${lng}` : point ? `${point.lat},${point.lng}` : mapLink ?? "";
  return { addr, loc };
}

/** النص النهائي للحفظ: لو الموقع رابط ما فيه إحداثيات نحفظه مع العنوان عشان السائق يفتحه */
export function finalAddress(a: KwAddress, loc: string) {
  const l = loc.trim();
  const link = l && !parseLatLng(l) && /^https?:\/\//i.test(l) ? l : undefined;
  return formatAddress({ ...a, mapLink: link });
}

/** الإحداثيات النهائية: الموقع الدقيق أولاً، وإلا مركز المنطقة (للترتيب فقط) */
export function approxPoint(loc: string, a: KwAddress) {
  return parseLatLng(loc) ?? areaCenter(a.area);
}

/** هل العنوان كافي للحفظ؟ */
export function addressError(a: KwAddress, loc: string) {
  const hasLoc = !!loc.trim();
  if (!a.area && !hasLoc && !a.extra?.trim() && !a.paci) return "اختر المنطقة أو الصق رابط الموقع.";
  if (findArea(a.area) && !a.block && !a.paci && !hasLoc && !a.extra?.trim()) return "اكتب القطعة (أو الرقم الآلي أو رابط الموقع) عشان السائق يوصل.";
  return null;
}
