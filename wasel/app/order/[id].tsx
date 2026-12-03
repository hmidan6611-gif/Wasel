import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Image, Linking, Pressable, ScrollView, Share, Text, View } from "react-native";
import { usePermissions } from "../../src/auth";
import { SignatureView } from "../../src/components/SignaturePad";
import { complaintCategory, eventLabel, predictDelay } from "../../src/insights";
import type { DeliveryProof } from "../../src/types";
import { AddressView } from "../../src/components/AddressView";
import { Badge, Button, Card, Divider, Empty, IconButton, Muted, ReasonModal, Row, s, Stars, Title } from "../../src/components/ui";
import { navigationUrl } from "../../src/kuwait";
import { confirm, notify } from "../../src/confirm";
import { inArabic, t, tr } from "../../src/i18n";
import { useStore } from "../../src/store";
import { colors, driverStatusColor, driverStatusLabel, F, formatDate, formatMoney, formatTime, orderStatusColor, orderStatusLabel } from "../../src/theme";
import type { OrderStatus } from "../../src/types";
import { etaMinutes, formatDuration, formatKm, isLate, minutesSince, rankDrivers, trackingLink, whatsappUrl } from "../../src/utils";

const steps: OrderStatus[] = ["new", "assigned", "picked", "delivered"];
// قيم تنحفظ بالعربي، والعرض يترجم
const cancelReasons = ["العميل ألغى", "المطعم مسكّر / ما عنده الطلب", "ما فيه سائق", "عنوان غلط", "العميل ما يرد", "طلب مكرر"];

export default function OrderDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useStore();
  const { orders, customers, restaurants, drivers, ratings, complaints, events, company, setOrderStatus, cancelOrder, assignDriver, unassignDriver, driverPickup, getDeliveryCode, getTrackingToken, getProof } = store;
  const { isManager } = usePermissions();
  const order = orders.find((o) => o.id === id);
  const [cancelling, setCancelling] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [proof, setProof] = useState<(DeliveryProof & { photoUrl?: string }) | null>(null);
  useEffect(() => {
    if (order && isManager) getTrackingToken(order.id).then(setToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);
  useEffect(() => {
    if (order?.status === "delivered") getProof(order.id).then(setProof);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.status]);
  const restaurant = restaurants.find((r) => r.id === order?.restaurantId);
  const ranked = useMemo(
    () => (order ? rankDrivers(drivers, orders, restaurant, order.driverId, ratings, order.lat != null && order.lng != null ? { lat: order.lat, lng: order.lng } : undefined) : []),
    [drivers, orders, restaurant, order, ratings]
  );

  if (!order) return <Empty text={t("order_not_found")} />;

  const customer = customers.find((c) => c.id === order.customerId);
  const driver = drivers.find((d) => d.id === order.driverId);
  const closed = order.status === "delivered" || order.status === "cancelled";
  const stepIndex = steps.indexOf(order.status);
  const late = isLate(order, company.slaMinutes);
  const risk = !closed ? predictDelay(order, store, company.slaMinutes) : null;
  const rating = ratings.find((r) => r.orderId === order.id);
  const orderComplaints = complaints.filter((c) => c.orderId === order.id);
  const timeline = events.filter((e) => e.orderId === order.id).sort((a, b) => a.createdAt - b.createdAt);
  const link = trackingLink(token ?? undefined);
  const best = ranked[0];

  const statusMessage = (otp?: string | null) =>
    inArabic(() => `مرحباً ${customer?.name ?? ""} 👋\nطلبك رقم #${order.number} من ${restaurant?.name ?? "المطعم"}\nالحالة: ${orderStatusLabel[order.status]}${
      otp && !closed ? `\n🔐 رمز التسليم: ${otp} (أعطه للسائق عند الاستلام فقط)` : ""
    }${link ? `\nتابع طلبك من هنا: ${link}` : ""}\n— ${company.name}`);

  const receipt = () =>
    inArabic(() => [
      tr("🧾 طلب #{0}", order.number),
      tr("المطعم: {0}", restaurant?.name ?? "-"),
      tr("العميل: {0} {1}", customer?.name ?? "-", customer?.phone ?? ""),
      tr("العنوان: {0}", order.address),
      tr("المحتوى: {0}", order.items),
      order.notes ? tr("ملاحظات: {0}", order.notes) : "",
      tr("قيمة الطلب: {0}", formatMoney(order.amount)),
      tr("التوصيل: {0}", formatMoney(order.deliveryFee)),
      tr("الإجمالي: {0} ({1})", formatMoney(order.amount + order.deliveryFee), order.paymentMethod === "cash" ? "كاش عند الاستلام" : "مدفوع مسبقاً"),
      driver ? tr("السائق: {0}", driver.name) : "",
    ]
      .filter(Boolean)
      .join("\n"));

  const sendToCustomer = async () => {
    const otp = isManager && !closed ? (code ?? (await getDeliveryCode(order.id))) : null;
    const message = statusMessage(otp);
    if (customer?.phone) Linking.openURL(whatsappUrl(customer.phone, message)).catch(() => Share.share({ message }));
    else Share.share({ message });
  };

  const copyLink = async () => {
    if (!link) return notify(tr("رابط التتبع"), tr("حط رابط نسخة الويب في EXPO_PUBLIC_TRACK_BASE_URL عشان يشتغل رابط التتبع (شوف README)."));
    await Clipboard.setStringAsync(link);
    notify(tr("تم النسخ"), tr("رابط التتبع صار في الحافظة."));
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen
        options={{
          title: t("order_n", { n: order.number }),
          headerRight: () =>
            !closed && isManager ? (
              <Pressable onPress={() => router.push({ pathname: "/order/edit", params: { id: order.id } })} style={{ paddingHorizontal: 12 }}>
                <Ionicons name="create-outline" size={22} color="#fff" />
              </Pressable>
            ) : null,
        }}
      />

      <Card style={late ? { borderColor: colors.danger } : undefined}>
        <Row>
          <Text style={s.bold}>{t("status")}</Text>
          <Row>
            {late && <Badge label={t("late_x", { x: formatDuration(minutesSince(order.createdAt)) })} color={colors.danger} />}
            <Badge label={orderStatusLabel[order.status]} color={orderStatusColor[order.status]} />
          </Row>
        </Row>
        {order.status !== "cancelled" && (
          <View style={{ flexDirection: "row", marginTop: 14, gap: 4 }}>
            {steps.map((st, i) => (
              <View key={st} style={{ flex: 1, alignItems: "center" }}>
                <View style={{ height: 6, alignSelf: "stretch", borderRadius: 3, backgroundColor: i <= stepIndex ? colors.primary : colors.border }} />
                <Text style={{ fontSize: 10, color: i <= stepIndex ? colors.primary : colors.muted, marginTop: 4 }}>{orderStatusLabel[st]}</Text>
              </View>
            ))}
          </View>
        )}
        <Muted style={{ marginTop: 10 }}>{t("created_x", { x: formatDate(order.createdAt) })}</Muted>
        {order.deliveredAt && (
          <Muted>
            {t("delivered_x", { x: formatDate(order.deliveredAt), y: formatDuration(Math.round((order.deliveredAt - order.createdAt) / 60000)) })}
          </Muted>
        )}
        {!closed && <Muted>{t("elapsed_x", { x: formatDuration(minutesSince(order.createdAt)) })}</Muted>}
        {risk && isManager && (
          <Muted style={{ marginTop: 4, color: risk.level === "ok" ? colors.success : risk.level === "medium" ? colors.warning : colors.danger }}>
            {tr("⏱️ الوصول المتوقع خلال ~")}{risk.remaining}{" "}{tr("د (الإجمالي")}{" "}{risk.expectedTotal}{" "}{tr("د من")}{" "}{company.slaMinutes}) · {risk.reason}
          </Muted>
        )}
        {order.status === "assigned" && !order.acceptedAt && <Muted style={{ marginTop: 4, color: colors.purple }}>{t("waiting_accept_full")}</Muted>}
        {order.status === "cancelled" && order.cancelReason ? <Muted style={{ marginTop: 4, color: colors.danger }}>{t("cancel_reason_x", { x: tr(order.cancelReason) })}</Muted> : null}
      </Card>

      {order.status === "assigned" && (
        <Button label={t("picked_from_restaurant")} icon="bag-check-outline" onPress={() => driverPickup(order.id)} style={{ marginBottom: 12 }} />
      )}
      {order.status === "picked" && (
        <Button
          label={t("deliver_with_proof")}
          icon="checkmark-done-circle-outline"
          onPress={() => router.push({ pathname: "/driver/deliver", params: { id: order.id } })}
          style={{ marginBottom: 12, backgroundColor: colors.success, borderColor: colors.success }}
        />
      )}

      {isManager && !closed && (
        <Card>
          <Row>
            <View style={{ flex: 1 }}>
              <Text style={s.bold}>{tr("🔐 رمز التسليم")}</Text>
              <Muted>{tr("يعطيه العميل للسائق عند الاستلام")}{company.requireOtp ? tr(" (إلزامي)") : ""}</Muted>
            </View>
            {code ? (
              <Text style={{ fontSize: 26, fontFamily: F.bold, letterSpacing: 6, color: colors.primary }}>{code}</Text>
            ) : (
              <Button label={tr("إظهار")} variant="outline" onPress={async () => setCode((await getDeliveryCode(order.id)) ?? "----")} style={{ paddingVertical: 8 }} />
            )}
          </Row>
        </Card>
      )}

      {proof && (
        <Card style={{ borderColor: colors.success }}>
          <Title>{t("proof")}</Title>
          <Text style={s.text}>
            {proof.otpVerified ? t("otp_ok") : t("otp_missing")} · {formatDate(proof.createdAt)}
          </Text>
          {proof.lat != null && proof.lng != null && (
            <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps?q=${proof.lat},${proof.lng}`)}>
              <Text style={{ color: colors.primary, marginTop: 4, textAlign: "left" }}>
                {t("proof_location")} {proof.lat.toFixed(5)}, {proof.lng.toFixed(5)}
              </Text>
            </Pressable>
          )}
          {proof.photoUrl ? <Image source={{ uri: proof.photoUrl }} style={{ width: "100%", height: 220, borderRadius: 12, marginTop: 10 }} resizeMode="cover" /> : null}
          {proof.signatureSvg ? (
            <View style={{ marginTop: 10 }}>
              <Muted>{t("customer_signature")}</Muted>
              <SignatureView svg={proof.signatureSvg} />
            </View>
          ) : null}
        </Card>
      )}

      {(rating || orderComplaints.length > 0) && (
        <Card>
          {rating && (
            <>
              <Title>{t("customer_rating")}</Title>
              <Row>
                <Text style={s.text}>{t("driver")}</Text>
                <Stars value={rating.driverStars} size={18} />
              </Row>
              <Row style={{ marginTop: 4 }}>
                <Text style={s.text}>{t("service")}</Text>
                <Stars value={rating.serviceStars} size={18} />
              </Row>
              {rating.comment ? <Muted style={{ marginTop: 6 }}>«{rating.comment}»</Muted> : null}
            </>
          )}
          {orderComplaints.map((c) => (
            <Pressable key={c.id} onPress={() => router.push("/complaints")} style={{ marginTop: rating ? 10 : 0 }}>
              <Text style={[s.bold, { color: colors.danger }]}>{t("complaint_x", { x: complaintCategory[c.category] ?? c.category })}</Text>
              <Muted>{c.message}</Muted>
            </Pressable>
          ))}
        </Card>
      )}

      <Card>
        <Title>{t("title_order_details")}</Title>
        <Text style={s.text}>{order.items}</Text>
        {order.notes && <Muted style={{ marginTop: 6 }}>{t("notes_x", { x: order.notes })}</Muted>}
        <Divider />
        <Row>
          <Text style={s.muted}>{t("order_value")}</Text>
          <Text style={s.text}>{formatMoney(order.amount)}</Text>
        </Row>
        <Row style={{ marginTop: 4 }}>
          <Text style={s.muted}>{t("delivery_fee")}</Text>
          <Text style={s.text}>{formatMoney(order.deliveryFee)}</Text>
        </Row>
        <Row style={{ marginTop: 6 }}>
          <Text style={s.bold}>{t("total")}</Text>
          <Text style={[s.bold, { color: colors.primary }]}>{formatMoney(order.amount + order.deliveryFee)}</Text>
        </Row>
        <Row style={{ marginTop: 6 }}>
          <Text style={s.muted}>{t("payment_method")}</Text>
          <Text style={s.text}>{order.paymentMethod === "cash" ? t("pay_cash") : t("pay_paid")}</Text>
        </Row>
        {order.cashCollected != null && (
          <Row style={{ marginTop: 6 }}>
            <Text style={s.muted}>{t("cash_received")}</Text>
            <Text style={[s.bold, { color: order.cashCollected + 0.0005 < order.amount + order.deliveryFee ? colors.danger : colors.success }]}>
              {formatMoney(order.cashCollected)}
              {order.cashCollected + 0.0005 < order.amount + order.deliveryFee ? t("short_mark") : " ✓"}
            </Text>
          </Row>
        )}
      </Card>

      <Contact
        icon="restaurant-outline"
        title={t("restaurant")}
        name={restaurant?.name}
        sub={restaurant?.address}
        phone={restaurant?.phone}
        mapUrl={restaurant ? `https://www.google.com/maps/dir/?api=1&destination=${restaurant.lat},${restaurant.lng}` : undefined}
      />
      <Contact
        icon="person-outline"
        title={t("customer")}
        name={customer?.name}
        extra={<AddressView address={order.address} />}
        phone={customer?.phone}
        whatsapp
        mapUrl={navigationUrl(order.address, order.lat != null ? order : customer)}
        onPress={customer ? () => router.push({ pathname: "/partner/[id]", params: { id: customer.id, type: "customer" } }) : undefined}
      />

      <Card>
        <Title>{t("driver")}</Title>
        {driver ? (
          <Row>
            <Pressable onPress={() => router.push(`/driver/${driver.id}`)} style={{ flex: 1 }}>
              <Text style={s.bold}>{driver.name}</Text>
              <Muted>{tr(driver.vehicle)}</Muted>
            </Pressable>
            <Row>
              <Badge label={driverStatusLabel[driver.status]} color={driverStatusColor[driver.status]} />
              <IconButton icon="logo-whatsapp" color="#16A34A" bg={colors.successBg} onPress={() => Linking.openURL(whatsappUrl(driver.phone, receipt()))} label={t("whatsapp_driver")} />
              <IconButton icon="call" onPress={() => Linking.openURL(`tel:${driver.phone}`)} label={t("call")} />
            </Row>
          </Row>
        ) : (
          <Muted>{t("no_driver_assigned")}</Muted>
        )}
        {!closed && isManager && (
          <>
            {!driver && best && (
              <Button
                label={tr("تعيين الأنسب: {0}", best.driver.name) + (best.km != null ? ` (${formatKm(best.km)})` : "")}
                icon="flash-outline"
                onPress={() => assignDriver(order.id, best.driver.id)}
                style={{ marginTop: 12 }}
              />
            )}
            <Text style={[s.muted, { marginTop: 12, marginBottom: 6 }]}>{driver ? tr("تغيير السائق:") : tr("أو اختر سائق:")}</Text>
            {ranked.length === 0 && <Muted>{tr("ما فيه سائقين متصلين.")}</Muted>}
            {ranked.map((r) => (
              <Pressable
                key={r.driver.id}
                onPress={() => assignDriver(order.id, r.driver.id)}
                style={({ pressed }) => [
                  { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.text}>{r.driver.name}</Text>
                  <Muted>
                    {r.km != null ? tr("{0} · ~{1} د للمطعم", formatKm(r.km), etaMinutes(r.km)) : tr("الموقع غير معروف")}
                    {r.activeCount ? tr(" · معه {0} طلب", r.activeCount) : ""}
                    {r.rating != null ? ` · ${r.rating.toFixed(1)}★` : ""}
                  </Muted>
                  {r.reasons.length > 0 && <Muted style={{ color: colors.success }}>{r.reasons.join(" · ")}</Muted>}
                </View>
                <Badge label={driverStatusLabel[r.driver.status]} color={driverStatusColor[r.driver.status]} />
              </Pressable>
            ))}
            {driver && order.status === "assigned" && (
              <Button
                label={tr("إلغاء تعيين السائق")}
                variant="ghost"
                icon="person-remove-outline"
                onPress={() => confirm(tr("إلغاء التعيين"), tr("تشيل {0} من الطلب؟ الطلب بيرجع \"جديد\".", driver.name), () => unassignDriver(order.id), tr("نعم"))}
              />
            )}
          </>
        )}
      </Card>

      {timeline.length > 0 && (
        <Card>
          <Title>{t("timeline")}</Title>
          {timeline.map((e) => (
            <Row key={e.id} style={{ justifyContent: "flex-start", alignItems: "flex-start", marginBottom: 6 }}>
              <Text style={[s.muted, { width: 52 }]}>{formatTime(e.createdAt)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.text}>
                  {eventLabel[e.type] ?? e.type}
                  {e.driverId ? ` — ${drivers.find((d) => d.id === e.driverId)?.name ?? ""}` : ""}
                </Text>
                {e.note ? <Muted>{tr(e.note)}</Muted> : null}
              </View>
            </Row>
          ))}
        </Card>
      )}

      <Button label={t("send_status")} variant="outline" icon="logo-whatsapp" onPress={sendToCustomer} style={{ marginBottom: 10 }} />
      <Row style={{ marginBottom: 10 }}>
        {isManager && <Button label={tr("نسخ رابط التتبع")} variant="outline" icon="link-outline" onPress={copyLink} style={{ flex: 1 }} />}
        <Button label={t("share_receipt")} variant="outline" icon="document-text-outline" onPress={() => Share.share({ message: receipt() })} style={{ flex: 1 }} />
      </Row>
      {isManager && <Button
        label={tr("إعادة نفس الطلب")}
        variant="outline"
        icon="repeat-outline"
        onPress={() => router.push({ pathname: "/order/new", params: { from: order.id } })}
        style={{ marginBottom: 12 }}
      />}

      {!closed && isManager && (
        <Button
          label={tr("إلغاء الطلب")}
          variant="danger"
          icon="close-circle-outline"
          onPress={() => setCancelling(true)}
        />
      )}
      <ReasonModal
        visible={cancelling}
        title={tr("إلغاء طلب #{0}", order.number)}
        reasons={cancelReasons}
        confirmLabel={tr("إلغاء الطلب")}
        danger
        onClose={() => setCancelling(false)}
        onSubmit={(reason) => {
          setCancelling(false);
          cancelOrder(order.id, reason);
        }}
      />
      {order.status === "cancelled" && isManager && (
        <Button label={tr("إرجاع الطلب (إلغاء الإلغاء)")} variant="ghost" icon="arrow-undo-outline" onPress={() => setOrderStatus(order.id, order.driverId ? "assigned" : "new")} />
      )}
    </ScrollView>
  );
}

function Contact({
  icon,
  title,
  name,
  sub,
  phone,
  whatsapp,
  mapUrl,
  onPress,
  extra,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  name?: string;
  sub?: string;
  phone?: string;
  whatsapp?: boolean;
  mapUrl?: string;
  onPress?: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <Card onPress={onPress}>
      <Row>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center", flex: 1 }}>
          <Ionicons name={icon} size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Muted>{title}</Muted>
            <Text style={s.bold}>{name ?? t("deleted")}</Text>
            {sub && <Muted>{sub}</Muted>}
          </View>
        </View>
        <Row>
          {mapUrl && <IconButton icon="navigate" onPress={() => Linking.openURL(mapUrl)} label={t("map")} />}
          {phone && whatsapp && (
            <IconButton icon="logo-whatsapp" color="#16A34A" bg={colors.successBg} onPress={() => Linking.openURL(whatsappUrl(phone))} label={t("whatsapp")} />
          )}
          {phone && <IconButton icon="call" onPress={() => Linking.openURL(`tel:${phone}`)} label={t("call")} />}
        </Row>
      </Row>
      {extra ? <View style={{ marginTop: 10 }}>{extra}</View> : null}
    </Card>
  );
}
