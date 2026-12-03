import { ScrollView } from "react-native";
import { DriverRecord } from "../../src/components/DriverRecord";
import { Muted, s } from "../../src/components/ui";
import { t } from "../../src/i18n";
import { useStore } from "../../src/store";

export default function MyRecord() {
  const { myDriverId } = useStore();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {myDriverId ? <DriverRecord driverId={myDriverId} /> : <Muted>{t("not_linked_short")}</Muted>}
    </ScrollView>
  );
}
