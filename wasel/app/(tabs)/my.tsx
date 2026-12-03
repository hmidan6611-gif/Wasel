import { RefreshControl, ScrollView } from "react-native";
import { useState } from "react";
import { DriverWork } from "../../src/components/DriverWork";
import { Muted, OfflineBanner, s } from "../../src/components/ui";
import { useStore } from "../../src/store";

export default function MyWork() {
  const { myDriverId, online, reload } = useStore();
  const [refreshing, setRefreshing] = useState(false);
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
      {myDriverId ? <DriverWork driverId={myDriverId} /> : <Muted>حسابك غير مربوط بسائق للحين. اطلب من مدير الشركة يوافق على حسابك كسائق.</Muted>}
    </ScrollView>
  );
}
