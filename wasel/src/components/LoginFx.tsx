/**
 * مؤثرات شاشة الدخول: مطر خفيف بالخلفية، وعند الخطأ (errorEvent):
 * طنين + اهتزاز البطاقة + وميض أحمر + أثر احتراق + المطر يزيد والشاشة تعتم ثم تهدأ.
 * مبني بـ Animated حق React Native عشان يشتغل على الجوال والويب.
 */
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform, type StyleProp, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { colors, F } from "../theme";

const ND = Platform.OS !== "web"; // useNativeDriver
const IDLE_RAIN = 0.35;

// ===== الأصوات: اهتزاز على الجوال، ونغمة قصيرة على الويب =====
type AudioCtx = { currentTime: number; destination: unknown; createOscillator: () => any; createGain: () => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
let audio: AudioCtx | null = null;
function tone(freq: number, dur: number, type: string, gain: number, when = 0) {
  if (!audio) return;
  const t0 = audio.currentTime + when;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(audio.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
export const sfx = {
  play(kind: "buzz" | "ok") {
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(kind === "buzz" ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success).catch(() => {});
      return;
    }
    try {
      const w = window as unknown as { AudioContext?: new () => AudioCtx; webkitAudioContext?: new () => AudioCtx };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return;
      audio ??= new Ctor();
      if (kind === "buzz") {
        tone(110, 0.24, "sawtooth", 0.06);
        tone(82, 0.24, "square", 0.035);
      } else {
        tone(660, 0.12, "sine", 0.07);
        tone(990, 0.2, "sine", 0.06, 0.1);
      }
    } catch {
      // المتصفح منع الصوت
    }
  },
};

export type Fx = ReturnType<typeof useLoginFx>;

/** حالة المؤثرات + errorEvent / successEvent */
export function useLoginFx() {
  const v = useRef({
    rain: new Animated.Value(IDLE_RAIN),
    dim: new Animated.Value(0),
    flash: new Animated.Value(0),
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
      Animated.parallel([
        // اهتزاز البطاقة
        Animated.sequence([1, -1, 0.75, -0.75, 0.4, -0.4, 0.15, 0].map((x) => t(v.shake, x, 65, Easing.linear))),
        // وميض أحمر
        Animated.sequence([t(v.flash, 1, 90), t(v.flash, 0, 750)]),
        // أثر الاحتراق
        Animated.sequence([t(v.scorch, 1, 140), Animated.delay(380), t(v.scorch, 0, 1000, Easing.in(Easing.quad))]),
        // المطر يزيد والشاشة تعتم ثم يهدأ
        Animated.sequence([
          Animated.parallel([t(v.rain, 1, 350), t(v.dim, 0.45, 350)]),
          Animated.delay(650),
          Animated.parallel([t(v.rain, IDLE_RAIN, 1600), t(v.dim, 0, 1200)]),
        ]),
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

  return { v, msg, setMsg, errorEvent, successEvent, clearField, isBad, scorched };
}

// ===== الخلفية: مطر + تعتيم + وميض =====
function Drop({ fx, H, W }: { fx: Fx; H: number; W: number }) {
  const cfg = useMemo(
    () => ({ x: Math.random() * (W + 80) - 40, len: 14 + Math.random() * 22, dur: 700 + Math.random() * 900, delay: Math.random() * 1500, alpha: 0.25 + Math.random() * 0.45 }),
    [W]
  );
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(y, { toValue: 1, duration: cfg.dur, easing: Easing.linear, useNativeDriver: ND }));
    const timer = setTimeout(() => loop.start(), cfg.delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [y, cfg]);
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: cfg.x,
        top: 0,
        width: 1.6,
        height: cfg.len,
        borderRadius: 1,
        backgroundColor: "#CFF5F1",
        opacity: Animated.multiply(fx.v.rain, cfg.alpha),
        transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [-60, H + 60] }) }, { rotate: "14deg" }],
      }}
    />
  );
}

export function FxBackdrop({ fx, drops = 42 }: { fx: Fx; drops?: number }) {
  const { width: W, height: H } = useWindowDimensions();
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} pointerEvents="none">
      {Array.from({ length: drops }, (_, i) => (
        <Drop key={i} fx={fx} H={H} W={W} />
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#000", opacity: fx.v.dim }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fx.v.flash }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="flash" cx="50%" cy="42%" r="65%">
              <Stop offset="0" stopColor="#FF4D4D" stopOpacity={0.55} />
              <Stop offset="0.55" stopColor="#B91C1C" stopOpacity={0.18} />
              <Stop offset="1" stopColor="#000" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#flash)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

// ===== البطاقة: دخول + اهتزاز + احتراق + توهج نجاح =====
export function FxCard({ fx, children, style }: { fx: Fx; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { v, scorched } = fx;
  return (
    <Animated.View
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
