import { RefreshControl, ScrollView } from "react-native";
import { useState } from "react";
import { DriverWork } from "../../src/components/DriverWork";
import { Card, Muted, OfflineBanner, s, Title } from "../../src/components/ui";
import { LanguagePicker } from "../../src/components/LanguagePicker";
import { t, useLang, tr } from "../../src/i18n";
import { useStore } from "../../src/store";

export default function MyWork() {
  const { myDriverId, online, reload } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  const { chosen } = useLang();
  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await reload();
            setRefreshing(false);
          }}
        />
      }
    >
      <OfflineBanner online={online} onRetry={reload} />
      {!chosen && (
        <Card>
          <Title style={{ textAlign: "center" }}>{tr("🌐 اختر لغتك · Choose your language")}</Title>
          <LanguagePicker />
        </Card>
      )}
      {myDriverId ? <DriverWork driverId={myDriverId} /> : <Muted>{t("not_linked")}</Muted>}
    </ScrollView>
  );
}
