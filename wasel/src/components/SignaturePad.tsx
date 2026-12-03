import { t } from "../i18n";
import { useRef, useState } from "react";
import { PanResponder, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "../theme";
import { Button } from "./ui";

const W = 320;
const H = 160;

/** لوحة توقيع العميل: ترجع التوقيع كنص SVG يتخزن مع إثبات التسليم */
export function SignaturePad({ onChange }: { onChange: (svg: string | null) => void }) {
  const [paths, setPaths] = useState<string[]>([]);
  const current = useRef("");
  const [, force] = useState(0);
  const box = useRef({ w: W, h: H });

  const emit = (list: string[]) =>
    onChange(list.length ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(box.current.w)} ${Math.round(box.current.h)}"><path d="${list.join(" ")}" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>` : null);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        current.current = `M${x.toFixed(1)},${y.toFixed(1)}`;
        force((n) => n + 1);
      },
      onPanResponderMove: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        current.current += ` L${x.toFixed(1)},${y.toFixed(1)}`;
        force((n) => n + 1);
      },
      onPanResponderRelease: () => {
        const p = current.current;
        current.current = "";
        if (!p.includes("L")) return;
        setPaths((prev) => {
          const next = [...prev, p];
          emit(next);
          return next;
        });
      },
    })
  ).current;

  return (
    <View>
      <View
        {...pan.panHandlers}
        onLayout={(e) => (box.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        style={{ height: H, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.primary, borderRadius: 12, backgroundColor: "#fff", overflow: "hidden" }}
      >
        <Svg width="100%" height="100%" pointerEvents="none">
          {[...paths, current.current].filter(Boolean).map((d, i) => (
            <Path key={i} d={d} stroke={colors.text} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>
        {!paths.length && !current.current && (
          <Text style={{ position: "absolute", alignSelf: "center", top: H / 2 - 10, color: colors.muted }} pointerEvents="none">
            {t("sign_here")}
          </Text>
        )}
      </View>
      {paths.length > 0 && (
        <Button
          label={t("clear_sign")}
          variant="ghost"
          icon="trash-outline"
          onPress={() => {
            setPaths([]);
            emit([]);
          }}
        />
      )}
    </View>
  );
}

/** عرض توقيع محفوظ */
export function SignatureView({ svg }: { svg: string }) {
  const vb = svg.match(/viewBox="([^"]+)"/)?.[1] ?? `0 0 ${W} ${H}`;
  const d = svg.match(/ d="([^"]+)"/)?.[1] ?? "";
  return (
    <View style={{ height: 120, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: "#fff" }}>
      <Svg width="100%" height="100%" viewBox={vb}>
        <Path d={d} stroke={colors.text} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
