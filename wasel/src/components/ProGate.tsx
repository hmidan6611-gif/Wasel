import { tr } from "../i18n";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { useAuth, usePermissions } from "../auth";
import { hasPro, planLabel } from "../billing";
import { colors } from "../theme";
import { Button, Card, Muted, s, Title } from "./ui";

/** يقفل مزايا الباقة الاحترافية لو الشركة على الباقة الأساسية أو اشتراكها منتهي */
export function ProGate({ feature, children, compact }: { feature: string; children: React.ReactNode; compact?: boolean }) {
  const { company } = useAuth();
  const { isAdmin } = usePermissions();
  if (!company || hasPro(company)) return <>{children}</>;
  const body = (
    <Card style={{ backgroundColor: colors.purpleBg, borderColor: colors.purpleBorder }}>
      <Title style={{ color: colors.purple }}>⭐ {feature}</Title>
      <Text style={s.text}>{tr("هذي الميزة ضمن الباقة الاحترافية. باقتك الحالية:")}{" "}{planLabel[company.plan]}.</Text>
      {isAdmin ? (
        <Button label={tr("ترقية الباقة")} icon="rocket-outline" onPress={() => router.push("/billing")} style={{ marginTop: 10 }} />
      ) : (
        <Muted style={{ marginTop: 6 }}>{tr("اطلب من مدير الشركة ترقية الباقة.")}</Muted>
      )}
    </Card>
  );
  if (compact) return body;
  return <View style={[s.screen, s.content]}>{body}</View>;
}
