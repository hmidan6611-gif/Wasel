import { tr } from "../../src/i18n";
import { hasPro } from "../../src/billing";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { AddressForm, addressError, approxPoint, finalAddress, initAddress } from "../../src/components/AddressForm";
import { Badge, Button, Field, Muted, PickList, s, Segmented, Title } from "../../src/components/ui";
import { hasKuwaitParts } from "../../src/kuwait";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";
import type { PaymentMethod } from "../../src/types";
import { colors, driverStatusColor, driverStatusLabel, formatMoney } from "../../src/theme";
import { etaMinutes, formatKm, parseAmount, parseLatLng, rankDrivers, samePhone } from "../../src/utils";

export default function NewOrder() {
  // from = نسخ طلب سابق (إعادة الطلب)، customerId = طلب لعميل محدد
  const params = useLocalSearchParams<{ from?: string; customerId?: string }>();
  const { customers, restaurants, drivers, orders, ratings, company, addOrder, addCustomer, editCustomer } = useStore();
  const source = orders.find((o) => o.id === params.from);
  const initialCustomer = customers.find((c) => c.id === (source?.customerId ?? params.customerId));

  // آخر رسوم توصيل مستخدمة تكون الافتراضية
  const lastFee = useMemo(() => {
    const last = [...orders].sort((a, b) => b.createdAt - a.createdAt)[0];
    return last ? String(last.deliveryFee) : "1";
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [restaurantId, setRestaurantId] = useState(source?.restaurantId ?? restaurants[0]?.id ?? "");
  const [customerId, setCustomerId] = useState(initialCustomer?.id ?? "");
  const [newCustomer, setNewCustomer] = useState(!initialCustomer);
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [init0] = useState(() => {
    const src = source ?? initialCustomer;
    return initAddress(src?.address, src?.lat, src?.lng);
  });
  const [addr, setAddr] = useState(init0.addr);
  const [loc, setLoc] = useState(init0.loc);
  const [items, setItems] = useState(source?.items ?? "");
  const [amount, setAmount] = useState(source ? String(source.amount) : "");
  const [fee, setFee] = useState(source ? String(source.deliveryFee) : lastFee);
  const [notes, setNotes] = useState(source?.notes ?? "");
  const [payment, setPayment] = useState<PaymentMethod>(source?.paymentMethod ?? "cash");
  const pro = hasPro(company);
  const [driverId, setDriverId] = useState(company.autoAssign && pro ? "auto" : "none");
  const point = parseLatLng(loc);
  const rankPoint = approxPoint(loc, addr);
  const [saving, setSaving] = useState(false);

  const restaurant = restaurants.find((r) => r.id === restaurantId);
  const ranked = useMemo(() => rankDrivers(drivers, orders, restaurant, undefined, ratings, rankPoint ?? undefined), [drivers, orders, restaurant, ratings, rankPoint?.lat, rankPoint?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = parseAmount(amount) + parseAmount(fee);

  // تنبيه لو الرقم موجود لعميل ثاني (نتفادى تكرار العملاء)
  const phoneMatch = newCustomer && cPhone.trim().length >= 8 ? customers.find((c) => samePhone(c.phone, cPhone)) : undefined;

  const pickCustomer = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      const i = initAddress(c.address, c.lat, c.lng);
      setAddr(i.addr);
      setLoc(i.loc);
    }
  };

  const switchToExisting = (id: string) => {
    setNewCustomer(false);
    pickCustomer(id);
  };

  const save = async () => {
    if (saving) return;
    if (!restaurantId) return notify(tr("ناقص"), tr("أضف مطعم أول من تبويب العملاء والمطاعم."));
    if (!items.trim()) return notify(tr("ناقص"), tr("اكتب محتوى الطلب."));
    if (!(parseAmount(amount) > 0)) return notify(tr("ناقص"), tr("اكتب قيمة الطلب."));
    const addrErr = addressError(addr, loc);
    if (addrErr) return notify(tr("العنوان ناقص"), addrErr);
    const address = finalAddress(addr, loc);
    if (newCustomer && (!cName.trim() || !cPhone.trim())) return notify(tr("ناقص"), tr("اكتب اسم العميل ورقم هاتفه."));
    if (!newCustomer && !customerId) return notify(tr("ناقص"), tr("اختر العميل."));

    setSaving(true);
    let cid = customerId;
    if (newCustomer) {
      if (phoneMatch) cid = phoneMatch.id;
      else {
        const c = await addCustomer({ name: cName.trim(), phone: cPhone.trim(), address, ...(point ? { lat: point.lat, lng: point.lng } : {}) });
        if (!c) return setSaving(false);
        cid = c.id;
      }
    }

    // نحفظ موقع العميل عشان الطلبات الجاية
    const existing = customers.find((c) => c.id === cid);
    if (existing) {
      const patch: { address?: string; lat?: number; lng?: number } = {};
      if (point && existing.lat == null) Object.assign(patch, { lat: point.lat, lng: point.lng });
      // العميل عنوانه القديم نص حر ← نحفظ العنوان المفصّل الجديد
      if (address !== existing.address && hasKuwaitParts(address) && !hasKuwaitParts(existing.address)) patch.address = address;
      if (Object.keys(patch).length) editCustomer(cid, patch);
    }

    const order = await addOrder({
      customerId: cid,
      restaurantId,
      driverId: driverId === "none" ? undefined : driverId === "auto" ? ranked[0]?.driver.id : driverId,
      lat: point?.lat,
      lng: point?.lng,
      items: items.trim(),
      amount: parseAmount(amount),
      deliveryFee: parseAmount(fee),
      address,
      notes: notes.trim() || undefined,
      paymentMethod: payment,
    });
    setSaving(false);
    if (order) router.replace(`/order/${order.id}`);
  };

  // عدد طلبات كل عميل عشان نرتّب الأكثر طلباً فوق
  const customerOptions = useMemo(() => {
    const count = new Map<string, number>();
    orders.forEach((o) => count.set(o.customerId, (count.get(o.customerId) ?? 0) + 1));
    return [...customers]
      .sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0))
      .map((c) => ({ value: c.id, label: c.name, sub: `${c.phone} · ${c.address}`, search: c.phone }));
  }, [customers, orders]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {source && (
          <View style={[s.card, { backgroundColor: colors.primaryLight, borderColor: colors.primaryLight }]}>
            <Text style={s.bold}>{tr("🔁 إعادة طلب #")}{source.number}</Text>
          </View>
        )}

        <Title>{tr("المطعم")}</Title>
        {restaurants.length === 0 ? (
          <Muted>{tr("ما فيه مطاعم. أضف مطعم أول.")}</Muted>
        ) : restaurants.length <= 6 ? (
          <Segmented options={restaurants.map((r) => ({ value: r.id, label: r.name }))} value={restaurantId} onChange={setRestaurantId} />
        ) : (
          <PickList
            options={restaurants.map((r) => ({ value: r.id, label: r.name, sub: r.address }))}
            value={restaurantId}
            onChange={setRestaurantId}
            placeholder={tr("ابحث عن مطعم")}
          />
        )}

        <View style={{ height: 16 }} />
        <Title>{tr("العميل")}</Title>
        <Segmented
          options={[
            ...(customers.length ? [{ value: "existing", label: tr("عميل موجود") }] : []),
            { value: "new", label: tr("عميل جديد") },
          ]}
          value={newCustomer ? "new" : "existing"}
          onChange={(v) => setNewCustomer(v === "new")}
        />
        <View style={{ height: 10 }} />
        {newCustomer ? (
          <>
            <Field label={tr("رقم الهاتف")} value={cPhone} onChangeText={setCPhone} keyboardType="phone-pad" placeholder={tr("مثال: 99999999")} />
            {phoneMatch && (
              <Pressable onPress={() => switchToExisting(phoneMatch.id)} style={[s.card, { borderColor: colors.warning, backgroundColor: colors.warningBg }]}>
                <Text style={[s.bold, { color: colors.warning }]}>{tr("الرقم مسجّل باسم «")}{phoneMatch.name}»</Text>
                <Muted style={{ marginTop: 2 }}>{tr("اضغط هنا لاستخدام العميل الموجود (")}{phoneMatch.address})</Muted>
              </Pressable>
            )}
            <Field label={tr("اسم العميل")} value={cName} onChangeText={setCName} />
          </>
        ) : (
          <PickList options={customerOptions} value={customerId} onChange={pickCustomer} placeholder={tr("ابحث بالاسم أو رقم الهاتف")} />
        )}

        <View style={{ height: 16 }} />
        <Title>{tr("عنوان التوصيل")}</Title>
        <AddressForm value={addr} onChange={setAddr} loc={loc} onLoc={setLoc} />
        <Field label={tr("محتوى الطلب")} value={items} onChangeText={setItems} multiline placeholder={tr("مثال: 2 شاورما + بطاطا")} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label={tr("قيمة الطلب (د.ك)")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.000" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={tr("رسوم التوصيل (د.ك)")} value={fee} onChangeText={setFee} keyboardType="decimal-pad" />
          </View>
        </View>
        <Field label={tr("ملاحظات (اختياري)")} value={notes} onChangeText={setNotes} />
        <Title>{tr("طريقة الدفع")}</Title>
        <Segmented
          options={[
            { value: "cash", label: tr("💵 كاش عند الاستلام") + (parseAmount(amount) > 0 ? ` (${formatMoney(parseAmount(amount) + parseAmount(fee))})` : "") },
            { value: "paid", label: tr("💳 مدفوع مسبقاً") },
          ]}
          value={payment}
          onChange={setPayment}
        />
        <View style={{ height: 12 }} />

        <Title>{tr("السائق")}</Title>
        <Pressable onPress={() => (pro ? setDriverId("auto") : router.push("/billing"))} style={[s.pickRow, driverId === "auto" && s.pickRowActive, !pro && { opacity: 0.6 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.text}>{tr("⚡ اختيار تلقائي ذكي")}{pro && ranked[0] ? ` (${ranked[0].driver.name})` : ""}</Text>
            <Muted>{pro ? tr("حسب المسافة، ضغط العمل، نوع المركبة، السرعة والتقييم") : tr("⭐ ضمن الباقة الاحترافية")}</Muted>
          </View>
        </Pressable>
        <Pressable onPress={() => setDriverId("none")} style={[s.pickRow, driverId === "none" && s.pickRowActive]}>
          <Text style={[s.text, { flex: 1 }]}>{tr("تعيين لاحقاً")}</Text>
        </Pressable>
        {ranked.slice(0, 6).map((r, i) => (
          <Pressable key={r.driver.id} onPress={() => setDriverId(r.driver.id)} style={[s.pickRow, driverId === r.driver.id && s.pickRowActive]}>
            <View style={{ flex: 1 }}>
              <Text style={s.text}>
                {i === 0 ? "⭐ " : ""}
                {r.driver.name}
              </Text>
              <Muted>
                {r.km != null ? tr("{0} من المطعم · ~{1} د", formatKm(r.km), etaMinutes(r.km)) : tr("الموقع غير معروف")}
                {r.activeCount ? tr(" · معه {0} طلب", r.activeCount) : ""}
                {r.rating != null ? ` · ${r.rating.toFixed(1)}★` : ""}
              </Muted>
              {r.reasons.length > 0 && <Muted style={{ color: colors.success }}>{r.reasons.join(" · ")}</Muted>}
            </View>
            <Badge label={driverStatusLabel[r.driver.status]} color={driverStatusColor[r.driver.status]} />
          </Pressable>
        ))}
        {ranked.length === 0 && <Muted style={{ marginTop: 6 }}>{tr("ما فيه سائق متصل الحين.")}</Muted>}

        <View style={[s.card, { marginTop: 20 }]}>
          <Text style={s.muted}>{tr("الإجمالي على العميل")}</Text>
          <Text style={[s.bold, { fontSize: 22 }]}>{formatMoney(total)}</Text>
        </View>
        <Button label={saving ? tr("جاري الحفظ...") : tr("حفظ الطلب")} icon="checkmark" onPress={save} disabled={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
