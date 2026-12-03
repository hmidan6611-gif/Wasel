import { useLocalSearchParams } from "expo-router";
import { TrackOrder } from "../../src/components/TrackOrder";

export default function TrackOrderRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <TrackOrder token={token} />;
}
