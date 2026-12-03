/**
 * مؤثرات شاشة الدخول فوق "السماء العاصفة" (src/storm):
 * عند الخطأ (errorEvent): صاعقة برتقالية تضرب حافة البطاقة + طنين + اهتزاز + أثر احتراق + المطر يزيد والشاشة تعتم.
 * عند النجاح (successEvent): رنّة + توهج + العاصفة تهدأ والسماء تصفى.
 * يشتغل على الجوال والويب.
 */
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, type StyleProp, StyleSheet, Text, View, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import type { StormHandle } from "../storm/StormSky";
import { colors, F } from "../theme";

const ND = Platform.OS !== "web"; // useNativeDriver

// ===== اهتزاز الجوال (الصوت نفسه يطلع من محرك السماء) =====
export const sfx = {
  play(kind: "buzz" | "ok") {
    if (Platform.OS === "web") return;
    Haptics.notificationAsync(kind === "buzz" ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
};

export type Fx = ReturnType<typeof useLoginFx>;

/** حالة المؤثرات + errorEvent / successEvent */
export function useLoginFx() {
  const sky = useRef<StormHandle>(null);
  const card = useRef<View>(null);
  const v = useRef({
    scorch: new Animated.Value(0),
    shake: new Animated.Value(0),
    glow: new Animated.Value(0),
    enter: new Animated.Value(0),
  }).current;
  const busy = useRef(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const [badFields, setBadFields] = useState<string[]>([]);
  const [scorched, setScorched] = useState(false);

  useEffect(() => {
    Animated.spring(v.enter, { toValue: 1, friction: 7, tension: 40, useNativeDriver: ND }).start();
  }, [v]);

  const errorEvent = useCallback(
    (text: string, fields: string[] = []) => {
      setMsg({ text, bad: true });
      setBadFields(fields);
      if (busy.current) return; // ما نعيد المؤثرات لو المستخدم يضغط بسرعة
      busy.current = true;
      sfx.play("buzz");
      setScorched(true);
      const t = (val: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.quad)) =>
        Animated.timing(val, { toValue, duration, easing, useNativeDriver: ND });
      v.shake.setValue(0);
      // الصاعقة تنزل على الحافة العلوية للبطاقة
      const strike = () => {
        const c = card.current;
        if (!c) return sky.current?.hit(-1, -1);
        c.measureInWindow((x, y, w) => sky.current?.hit(x + w * (0.35 + Math.random() * 0.3), y + 4));
      };
      strike();
      Animated.parallel([
        // اهتزاز البطاقة
        Animated.sequence([1, -1, 0.75, -0.75, 0.4, -0.4, 0.15, 0].map((x) => t(v.shake, x, 65, Easing.linear))),
        // أثر الاحتراق
        Animated.sequence([t(v.scorch, 1, 120), t(v.scorch, 0.35, 1600), Animated.delay(400), t(v.scorch, 0, 900, Easing.in(Easing.quad))]),
      ]).start();
      setTimeout(() => {
        busy.current = false;
        setScorched(false);
      }, 1200);
    },
    [v]
  );

  const successEvent = useCallback(
    (text?: string) => {
      sfx.play("ok");
      sky.current?.clear();
      setBadFields([]);
      setMsg(text ? { text, bad: false } : null);
      Animated.sequence([
        Animated.timing(v.glow, { toValue: 1, duration: 220, useNativeDriver: ND }),
        Animated.timing(v.glow, { toValue: 0, duration: 900, useNativeDriver: ND }),
      ]).start();
    },
    [v]
  );

  const clearField = useCallback((f: string) => setBadFields((b) => (b.includes(f) ? b.filter((x) => x !== f) : b)), []);
  const isBad = useCallback((f: string) => badFields.includes(f), [badFields]);

  return { v, sky, card, msg, setMsg, errorEvent, successEvent, clearField, isBad, scorched };
}

// ===== البطاقة: دخول + اهتزاز + احتراق + توهج نجاح =====
export function FxCard({ fx, children, style }: { fx: Fx; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { v, scorched } = fx;
  return (
    <Animated.View
      ref={fx.card}
      collapsable={false}
      onStartShouldSetResponder={() => true}
      style={[
        style,
        scorched && { borderColor: colors.danger },
        {
          opacity: v.enter,
          transform: [
            { translateX: v.shake.interpolate({ inputRange: [-1, 1], outputRange: [-12, 12] }) },
            { translateY: v.enter.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) },
            { scale: v.enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
          ],
        },
      ]}
    >
      {children}
      {/* أثر الاحتراق */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 18, overflow: "hidden", opacity: v.scorch }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="burn" cx="50%" cy="108%" r="75%">
              <Stop offset="0" stopColor="#FFB347" stopOpacity={0.55} />
              <Stop offset="0.35" stopColor="#E2552B" stopOpacity={0.32} />
              <Stop offset="0.7" stopColor="#3B0D05" stopOpacity={0.18} />
              <Stop offset="1" stopColor="#000" stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="char" cx="50%" cy="50%" r="72%">
              <Stop offset="0.6" stopColor="#000" stopOpacity={0} />
              <Stop offset="1" stopColor="#1A0702" stopOpacity={0.35} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#burn)" />
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#char)" />
        </Svg>
      </Animated.View>
      {/* توهج النجاح */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: 18, borderWidth: 2.5, borderColor: colors.success, opacity: v.glow }]}
      />
    </Animated.View>
  );
}

/** سطر الرسالة تحت الزر (بدل النوافذ المنبثقة) */
export function FxMessage({ fx }: { fx: Fx }) {
  if (!fx.msg) return null;
  const bad = fx.msg.bad;
  return (
    <View style={{ marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: bad ? colors.dangerBg : colors.successBg }}>
      <Text style={{ color: bad ? colors.danger : colors.success, fontFamily: F.semibold, fontSize: 13, textAlign: "left" }}>
        {bad ? "⚠️ " : "✅ "}
        {fx.msg.text}
      </Text>
    </View>
  );
}
