import { ScrollView } from "react-native";
import { DriverRecord } from "../../src/components/DriverRecord";
import { Muted, s } from "../../src/components/ui";
import { useStore } from "../../src/store";

export default function MyRecord() {
  const { myDriverId } = useStore();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {myDriverId ? <DriverRecord driverId={myDriverId} /> : <Muted>حسابك غير مربوط بسائق.</Muted>}
    </ScrollView>
  );
}
