import { tr } from "../../src/i18n";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView } from "react-native";
import { DriverWork } from "../../src/components/DriverWork";
import { Button, Muted, s, Segmented, Title } from "../../src/components/ui";
import { setupNotifications } from "../../src/notifications";
import { useStore } from "../../src/store";

// وضع السائق من حساب المدير (جهاز مشترك أو سائق بدون حساب دخول)
export default function Tracking() {
  const params = useLocalSearchParams<{ driverId?: string }>();
  const { drivers, myDriverId, setMyDriverId } = useStore();
  const [driverId, setDriverId] = useState(params.driverId ?? myDriverId ?? drivers[0]?.id ?? "");

  useEffect(() => {
    if (!params.driverId && myDriverId) setDriverId(myDriverId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myDriverId]);

  if (drivers.length === 0)
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <Muted>{tr("ما فيه سائقين. أضف سائق أول.")}</Muted>
        <Button label={tr("إضافة سائق")} onPress={() => router.replace("/driver/new")} style={{ marginTop: 12 }} />
      </ScrollView>
    );

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Title>{tr("أنا السائق:")}</Title>
      <Segmented
        options={drivers.map((d) => ({ value: d.id, label: d.name }))}
        value={driverId}
        onChange={(v) => {
          setDriverId(v);
          setMyDriverId(v);
          setupNotifications();
        }}
      />
      <Muted style={{ marginVertical: 8 }}>
        {myDriverId === driverId ? tr("🔔 هذا الجهاز مربوط بهذا السائق وتوصله تنبيهات طلباته.") : tr("اختر اسمك عشان توصلك تنبيهات طلباتك.")}
      </Muted>
      {driverId ? <DriverWork driverId={driverId} /> : null}
    </ScrollView>
  );
}
