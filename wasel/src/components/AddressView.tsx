import * as Clipboard from "expo-clipboard";
import { Linking, Pressable, Text, View } from "react-native";
import { notify } from "../confirm";
import { t, useLang } from "../i18n";
import { areaName, FIELD_ORDER, findArea, isStructured, parseAddress, type AddrField } from "../kuwait";
import { colors, F } from "../theme";
import { Muted, s } from "./ui";

const LABEL: Record<AddrField, Parameters<typeof t>[0]> = {
  block: "kw_block",
  street: "kw_street",
  avenue: "kw_avenue",
  house: "kw_house",
  floor: "kw_floor",
  apt: "kw_apt",
  paci: "kw_paci",
};

/** سطر مختصر بلغة السائق: "Salmiya · Block 10 · St 5 · House 12" */
export function addressLine(address: string, lang: string) {
  const a = parseAddress(address);
  if (lang === "ar" || !isStructured(a)) return address.replace(/\s*🔗\s*\S+/g, "");
  const bits = [areaName(a.area, lang), ...FIELD_ORDER.filter((f) => f !== "paci" && a[f]).map((f) => `${t(LABEL[f])} ${a[f]}`)];
  return [bits.filter(Boolean).join(" · "), a.extra].filter(Boolean).join(" — ");
}

/** بطاقة العنوان الكبيرة للسائق: أرقام واضحة لكل جزء */
export function AddressView({ address }: { address: string }) {
  const { lang } = useLang();
  const a = parseAddress(address);
  if (!isStructured(a)) {
    return (
      <View>
        <Text style={[s.text, { fontSize: 15 }]}>{address.replace(/\s*🔗\s*\S+/g, "")}</Text>
        {a.mapLink && <LinkRow url={a.mapLink} />}
      </View>
    );
  }
  const area = findArea(a.area);
  const tiles = FIELD_ORDER.filter((f) => f !== "paci" && a[f]);
  return (
    <View>
      {a.area ? (
        <Text style={[s.bold, { fontSize: 17 }]}>
          📍 {areaName(a.area, lang)}
          {area && lang !== "ar" ? <Text style={s.muted}> ({area.ar})</Text> : area && <Text style={s.muted}> ({area.en})</Text>}
        </Text>
      ) : null}
      {tiles.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          {tiles.map((f) => (
            <View key={f} style={{ backgroundColor: colors.primaryLight, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10, minWidth: 64, alignItems: "center" }}>
              <Text style={{ fontSize: 11, color: colors.primary, fontFamily: F.semibold }}>{t(LABEL[f])}</Text>
              <Text style={{ fontSize: 18, fontFamily: F.bold, color: colors.text }}>{a[f]}</Text>
            </View>
          ))}
        </View>
      )}
      {a.paci ? (
        <Pressable
          onPress={async () => {
            await Clipboard.setStringAsync(a.paci!);
            notify(t("copied"), t("paci_hint"));
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}
        >
          <Text style={s.text}>
            {t("kw_paci")}: <Text style={s.bold}>{a.paci}</Text> 📋
          </Text>
        </Pressable>
      ) : null}
      {a.extra ? <Muted style={{ marginTop: 6 }}>💬 {a.extra}</Muted> : null}
      {a.mapLink && <LinkRow url={a.mapLink} />}
    </View>
  );
}

function LinkRow({ url }: { url: string }) {
  return (
    <Pressable onPress={() => Linking.openURL(url)} style={{ marginTop: 6 }}>
      <Text style={{ color: colors.info, fontFamily: F.semibold }}>🔗 {t("kw_location")}</Text>
    </Pressable>
  );
}
