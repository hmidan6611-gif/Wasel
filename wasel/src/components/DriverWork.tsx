import * as Location from "expo-location";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Text, View } from "react-native";
import { useCash } from "../cash";
import { notify } from "../confirm";
import { getLang, t, tr } from "../i18n";
import { navigationUrl } from "../kuwait";
import { bestRoute } from "../insights";
import { setupNotifications } from "../notifications";
import { useStore } from "../store";
import { colors, driverStatusLabel, formatMoney, timeAgo } from "../theme";
import type { DriverStatus, Order } from "../types";
import { formatDuration, formatKm, minutesSince } from "../utils";
import { AddressView, addressLine } from "./AddressView";
import { OrderCard } from "./OrderCard";
import { Badge, Button, Card, Muted, ReasonModal, Row, s, Segmented, Title } from "./ui";

// السبب ينحفظ بالعربي (للإدارة) ويظهر للسائق بلغته
// قيم تنحفظ بالعربي، والعرض يترجم
const rejectReasons = ["بعيد عني", "عندي طلبات كثيرة", "مشكلة بالمركبة", "انتهى دوامي", "ظرف طارئ"];
const rejectKeys = ["rr_far", "rr_busy", "rr_vehicle", "rr_shift", "rr_emergency"] as const;

/** شاشة عمل السائق: قبول/رفض، أفضل مسار، تحديث الحالة بضغطة، مشاركة الموقع */
export function DriverWork({ driverId }: { driverId: string }) {
  const { drivers, orders, restaurants, customers, company, updateDriverLocation, setDriverStatus, driverRespond, driverPickup } = useStore();
  const driver = drivers.find((d) => d.id === driverId);
  const [sharing, setSharing] = useState(false);
  const [rejecting, setRejecting] = useState<Order | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const sub = useRef<Location.LocationSubscription | null>(null);
  const { byDriver } = useCash(driverId);

  const stop = () => {
    sub.current?.remove();
    sub.current = null;
    setSharing(false);
  };
  useEffect(() => stop, []);
  useEffect(() => {
    stop();
  }, [driverId]);

  const start = async () => {
    if (!driver) return;
    setupNotifications();
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return notify(t("loc_title"), t("loc_need_permission"));
    try {
      const first = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      updateDriverLocation(driver.id, first.coords.latitude, first.coords.longitude);
      sub.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 20 }, (pos) =>
        updateDriverLocation(driver.id, pos.coords.latitude, pos.coords.longitude)
      );
      setSharing(true);
    } catch {
      notify(t("loc_title"), t("loc_fail"));
    }
  };

  if (!driver) return <Muted>{t("dw_not_linked")}</Muted>;

  const mine = orders.filter((o) => o.driverId === driver.id && (o.status === "assigned" || o.status === "picked"));
  const needsAnswer = (o: Order) => o.status === "assigned" && !o.acceptedAt && company.requireDriverAccept;
  const offers = mine.filter(needsAnswer);
  const working = mine.filter((o) => !needsAnswer(o)).sort((a, b) => (a.status === "picked" ? -1 : 1) - (b.status === "picked" ? -1 : 1));
  const route = bestRoute(driver, { orders, restaurants, customers });
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const doneToday = orders.filter((o) => o.driverId === driver.id && o.status === "delivered" && (o.deliveredAt ?? 0) >= today.getTime());
  const feesToday = doneToday.reduce((a, o) => a + o.deliveryFee, 0);
  const share = driver.commissionPct ?? company.driverSharePct;

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    await fn();
    setBusy(null);
  };

  return (
    <View>
      <Card style={{ alignItems: "center", paddingVertical: 20 }}>
        <Text style={{ fontSize: 42 }}>{sharing ? "📡" : "📍"}</Text>
        <Text style={[s.bold, { marginTop: 6 }]}>{sharing ? t("sharing_on") : t("sharing_off")}</Text>
        <Muted style={{ marginTop: 2 }}>{t("last_update", { x: timeAgo(driver.lastSeen) })}</Muted>
        <Button
          label={sharing ? t("stop_sharing") : t("start_shift")}
          variant={sharing ? "danger" : "primary"}
          icon={sharing ? "stop-circle-outline" : "navigate"}
          onPress={sharing ? stop : start}
          style={{ marginTop: 12, alignSelf: "stretch" }}
        />
        <View style={{ alignSelf: "stretch", marginTop: 10 }}>
          <Segmented<DriverStatus>
            options={(["available", "busy", "offline"] as DriverStatus[]).map((v) => ({ value: v, label: driverStatusLabel[v] }))}
            value={driver.status}
            onChange={(v) => {
              if (v === "offline") stop();
              setDriverStatus(driver.id, v);
            }}
          />
        </View>
      </Card>

      <Row style={{ marginBottom: 12 }}>
        <Card style={{ flex: 1, marginBottom: 0 }}>
          <Muted>{t("deliveries_today")}</Muted>
          <Text style={[s.bold, { fontSize: 20 }]}>{doneToday.length}</Text>
        </Card>
        <Card style={{ flex: 1, marginBottom: 0 }}>
          <Muted>{t("earnings_today")}</Muted>
          <Text style={[s.bold, { fontSize: 20, color: colors.success }]}>{formatMoney((feesToday * share) / 100)}</Text>
        </Card>
      </Row>

      {(() => {
        const due = byDriver.get(driver.id)?.due ?? 0;
        const toCollect = mine.filter((o) => o.paymentMethod === "cash").reduce((a, o) => a + o.amount + o.deliveryFee, 0);
        const over = company.cashLimit > 0 && due >= company.cashLimit;
        if (due <= 0.0005 && toCollect === 0) return null;
        return (
          <Card style={{ borderColor: over ? colors.danger : colors.success, backgroundColor: over ? colors.dangerBg : colors.successBg }}>
            <Row>
              <View>
                <Muted>{t("cash_with_you")}</Muted>
                <Text style={[s.bold, { fontSize: 22, color: over ? colors.danger : colors.success }]}>{formatMoney(Math.max(0, due))}</Text>
              </View>
              {toCollect > 0 && (
                <View>
                  <Muted>{t("cash_to_collect_now")}</Muted>
                  <Text style={[s.bold, { fontSize: 18 }]}>{formatMoney(toCollect)}</Text>
                </View>
              )}
            </Row>
            {over && <Text style={[s.text, { color: colors.danger, marginTop: 6 }]}>{t("cash_over_limit", { x: formatMoney(company.cashLimit) })}</Text>}
          </Card>
        );
      })()}

      {offers.length > 0 && <Title>{t("offers_title", { n: offers.length })}</Title>}
      {offers.map((o) => {
        const r = restaurants.find((x) => x.id === o.restaurantId);
        return (
          <Card key={o.id} style={{ borderColor: colors.purple, borderWidth: 2 }}>
            <Row>
              <Text style={s.bold}>{t("order_n", { n: o.number })}</Text>
              <Badge label={t("ago", { x: formatDuration(minutesSince(o.assignedAt ?? o.createdAt)) })} color={colors.purple} />
            </Row>
            <Muted style={{ marginTop: 4 }}>{t("from_x", { x: `${r?.name ?? "-"} — ${r?.address ?? ""}` })}</Muted>
            <Muted>{t("to_x", { x: addressLine(o.address, getLang()) })}</Muted>
            <Muted>
              {t("fee_x", { x: formatMoney(o.deliveryFee) })} · {o.paymentMethod === "cash" ? t("collect_x", { x: formatMoney(o.amount + o.deliveryFee) }) : t("paid_short")}
            </Muted>
            <Row style={{ marginTop: 10 }}>
              <Button
                label={busy === o.id + "a" ? "..." : t("accept")}
                icon="checkmark-circle-outline"
                onPress={() => act(o.id + "a", () => driverRespond(o.id, true))}
                style={{ flex: 1 }}
                disabled={!!busy}
              />
              <Button label={t("reject")} icon="close-circle-outline" variant="danger" onPress={() => setRejecting(o)} style={{ flex: 1 }} disabled={!!busy} />
            </Row>
          </Card>
        );
      })}

      {route.stops.length > 1 && (
        <Card style={{ backgroundColor: colors.primaryLight, borderColor: colors.primaryLight }}>
          <Title>{t("best_route", { km: formatKm(route.totalKm), min: formatDuration(route.minutes) })}</Title>
          {route.stops.map((st, i) => (
            <Text key={i} style={[s.text, { marginBottom: 4 }]}>
              {i + 1}. {st.kind === "pickup" ? "🏪" : "🏠"} {st.label} <Text style={s.muted}>({formatKm(st.km)})</Text>
            </Text>
          ))}
          <Button label={t("open_route")} icon="map-outline" onPress={() => Linking.openURL(route.mapsUrl)} style={{ marginTop: 8 }} />
        </Card>
      )}

      <Title>{t("my_orders", { n: working.length })}</Title>
      {working.length === 0 && <Muted style={{ marginBottom: 12 }}>{t("no_orders")}</Muted>}
      {working.map((o) => {
        const r = restaurants.find((x) => x.id === o.restaurantId);
        const c = customers.find((x) => x.id === o.customerId);
        const navUrl =
          o.status === "assigned" && r
            ? `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}&travelmode=driving`
            : navigationUrl(o.address, o.lat != null ? o : c);
        const callPhone = o.status === "assigned" ? r?.phone : c?.phone;
        return (
          <View key={o.id}>
            <OrderCard order={o} />
            {o.status === "picked" && (
              <Card style={{ marginTop: -4 }}>
                <AddressView address={o.address} />
              </Card>
            )}
            <Row style={{ marginTop: -4, marginBottom: 8 }}>
              <Button
                label={o.status === "assigned" ? t("route_restaurant") : t("route_customer")}
                icon="navigate-outline"
                variant="outline"
                onPress={() => Linking.openURL(navUrl)}
                style={{ flex: 1 }}
              />
              {callPhone ? (
                <Button
                  label={o.status === "assigned" ? t("call_restaurant") : t("call_customer")}
                  icon="call-outline"
                  variant="outline"
                  onPress={() => Linking.openURL(`tel:${callPhone}`)}
                  style={{ flex: 1 }}
                />
              ) : null}
            </Row>
            {o.status === "assigned" ? (
              <Button
                label={busy === o.id ? "..." : t("picked_btn")}
                icon="bag-check-outline"
                onPress={() => act(o.id, () => driverPickup(o.id))}
                disabled={!!busy}
                style={{ marginBottom: 16 }}
              />
            ) : (
              <Button
                label={t("deliver_btn")}
                icon="checkmark-done-circle-outline"
                onPress={() => router.push({ pathname: "/driver/deliver", params: { id: o.id } })}
                style={{ marginBottom: 16, backgroundColor: colors.success, borderColor: colors.success }}
              />
            )}
          </View>
        );
      })}

      {company.supportPhone ? (
        <Button label={t("call_ops")} icon="headset-outline" variant="ghost" onPress={() => Linking.openURL(`tel:${company.supportPhone}`)} />
      ) : null}
      <Muted style={{ marginTop: 6 }}>{t("sharing_note")}</Muted>

      <ReasonModal
        visible={!!rejecting}
        title={t("reject_title", { n: rejecting?.number ?? "" })}
        reasons={rejectReasons}
        reasonLabels={rejectKeys.map((k) => t(k))}
        confirmLabel={t("reject_order")}
        danger
        onClose={() => setRejecting(null)}
        onSubmit={async (reason) => {
          const o = rejecting!;
          setRejecting(null);
          await act(o.id + "r", () => driverRespond(o.id, false, reason || undefined));
        }}
      />
    </View>
  );
}
