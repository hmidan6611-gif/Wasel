import { Ionicons } from "@expo/vector-icons";
import { t, tr } from "../i18n";
import React from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { colors, endEdge, F, onThemeChange, shadow } from "../theme";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: ViewStyle; onPress?: () => void }) {
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  return <View style={[s.card, style]}>{children}</View>;
}

export function Title({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[s.title, style]}>{children}</Text>;
}

export function Muted({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.row, style]}>{children}</View>;
}

type BtnVariant = "primary" | "outline" | "danger" | "ghost";
export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: BtnVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const bg =
    variant === "primary" ? colors.primary : variant === "danger" ? colors.danger : variant === "outline" ? colors.card : "transparent";
  const fg = variant === "primary" || variant === "danger" ? "#fff" : variant === "outline" ? colors.primary : colors.muted;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, borderColor: variant === "outline" ? colors.primary + "55" : bg, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        (variant === "primary" || variant === "danger") && !disabled && { ...shadow, shadowColor: bg, shadowOpacity: 0.25, elevation: 3 },
        style,
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color={fg} />}
      <Text style={[s.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={[s.badge, { backgroundColor: color + "1A" }]}>
      <View style={[s.dot, { backgroundColor: color }]} />
      <Text style={[s.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: boolean }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={[s.label, error && { color: colors.danger }]}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.placeholder}
        {...props}
        style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: "top" }, error && { borderColor: colors.danger, borderWidth: 1.5, backgroundColor: colors.dangerBg }]}
      />
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.chip, active && s.chipActive]}>
            <Text style={[s.chipText, active && { color: "#fff" }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function StatCard({
  label,
  value,
  icon,
  color = colors.primary,
}: {
  label: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  color?: string;
}) {
  return (
    <View style={[s.card, s.stat]}>
      <View style={[s.statAccent, { backgroundColor: color }]} />
      <View style={[s.statIcon, { backgroundColor: color + "18" }]}>
        <Ionicons name={icon} size={19} color={color} />
      </View>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.muted}>{label}</Text>
    </View>
  );
}

/** بطاقة مميزة بتدرّج لوني (للأرقام المهمة) */
export function HeroCard({ children, style, colorsFrom = colors.primary, colorsTo = colors.primaryDark }: { children: React.ReactNode; style?: ViewStyle; colorsFrom?: string; colorsTo?: string }) {
  return (
    <View style={[s.hero, style]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="hero" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colorsFrom} />
            <Stop offset="1" stopColor={colorsTo} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#hero)" />
      </Svg>
      <View style={[s.heroCircle, { width: 160, height: 160, top: -60, end: -40 }]} />
      <View style={[s.heroCircle, { width: 90, height: 90, bottom: -35, start: 30, backgroundColor: colors.accent, opacity: 0.18 }]} />
      {children}
    </View>
  );
}

export function Empty({ text, icon = "file-tray-outline" }: { text: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Ionicons name={icon} size={34} color={colors.primary} />
      </View>
      <Text style={[s.muted, { marginTop: 8 }]}>{text}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={[s.empty, { flex: 1 }]}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export function Fab({ onPress, icon = "add" }: { onPress: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.fab, endEdge(20), pressed && { opacity: 0.85 }]}>
      <Ionicons name={icon} size={28} color="#fff" />
    </Pressable>
  );
}

/** قائمة اختيار مع بحث — للعملاء والمطاعم لما يكثرون */
export function PickList<T extends string>({
  options,
  value,
  onChange,
  placeholder = tr("بحث..."),
  max = 6,
  collapse = false,
}: {
  options: { value: T; label: string; sub?: string; search?: string }[];
  value: T;
  onChange: (v: T) => void;
  placeholder?: string;
  max?: number;
  /** لما فيه اختيار وما فيه بحث: نخفي باقي الخيارات */
  collapse?: boolean;
}) {
  const [q, setQ] = React.useState("");
  const query = q.trim().toLowerCase();
  const selected = options.find((o) => o.value === value);
  const matches = options.filter((o) => !query || `${o.label} ${o.sub ?? ""} ${o.search ?? ""}`.toLowerCase().includes(query));
  const others = matches.filter((o) => o.value !== value);
  const shown = collapse && selected && !query ? [] : others.slice(0, max);
  const hidden = collapse && selected && !query ? 0 : others.length - shown.length;
  return (
    <View>
      {selected && (
        <View style={[s.pickRow, s.pickRowActive]}>
          <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={s.bold}>{selected.label}</Text>
            {selected.sub ? <Text style={s.muted}>{selected.sub}</Text> : null}
          </View>
        </View>
      )}
      {options.length > 1 && (
        <TextInput placeholder={placeholder} placeholderTextColor={colors.placeholder} value={q} onChangeText={setQ} style={[s.input, { marginVertical: 8 }]} />
      )}
      {shown.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => {
            onChange(o.value);
            setQ("");
          }}
          style={({ pressed }) => [s.pickRow, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="ellipse-outline" size={20} color={colors.muted} />
          <View style={{ flex: 1 }}>
            <Text style={s.text}>{o.label}</Text>
            {o.sub ? <Text style={s.muted}>{o.sub}</Text> : null}
          </View>
        </Pressable>
      ))}
      {hidden > 0 && <Text style={[s.muted, { marginTop: 4 }]}>{tr("و")}{hidden}{" "}{tr("غيرهم… اكتب للبحث")}</Text>}
      {query && matches.length === 0 && <Text style={[s.muted, { marginTop: 4 }]}>{tr("ما فيه نتائج")}</Text>}
    </View>
  );
}

export function IconButton({
  icon,
  onPress,
  color = colors.primary,
  bg = colors.primaryLight,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
  bg?: string;
  label?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={({ pressed }) => [{ backgroundColor: bg, padding: 8, borderRadius: 20, opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={icon} size={18} color={color} />
    </Pressable>
  );
}

export function OfflineBanner({ online, onRetry }: { online: boolean; onRetry: () => void }) {
  if (online) return null;
  return (
    <Pressable onPress={onRetry} style={s.offline}>
      <Ionicons name="cloud-offline-outline" size={18} color="#fff" />
      <Text style={{ color: "#fff", fontFamily: F.bold, flex: 1 }}>{t("offline_banner")}</Text>
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 10 }} />;
}

const buildStyles = () =>
  StyleSheet.create({
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    marginTop: 6,
  },
  backdrop: { flex: 1, backgroundColor: "#0008", alignItems: "center", justifyContent: "center" },
  pickRowActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight + "66" },
  offline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.danger,
    padding: 10,
    borderRadius: 12,
    marginBottom: 12,
  },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 100 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadow,
  },
  title: { fontSize: 18, fontFamily: F.bold, color: colors.text, marginBottom: 10, textAlign: "left" },
  muted: { fontSize: 13, color: colors.muted, textAlign: "left", fontFamily: F.regular },
  text: { fontSize: 15, color: colors.text, textAlign: "left", fontFamily: F.regular },
  bold: { fontSize: 15, fontFamily: F.bold, color: colors.text, textAlign: "left" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  btnText: { fontSize: 15, fontFamily: F.bold },
  badge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 20 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: 12, fontFamily: F.bold },
  label: { fontSize: 13, color: colors.muted, marginBottom: 6, fontFamily: F.semibold, textAlign: "left" },
  input: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: F.regular,
    color: colors.text,
    textAlign: "left", // في وضع RTL تعني بداية السطر (اليمين)
  },
  chip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 14, fontFamily: F.semibold, color: colors.text },
  stat: { flex: 1, minWidth: "45%", alignItems: "flex-start", overflow: "hidden" },
  statAccent: { position: "absolute", top: 0, start: 0, end: 0, height: 3, opacity: 0.85 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  statValue: { fontSize: 26, fontFamily: F.bold, color: colors.text, textAlign: "left" },
  empty: { alignItems: "center", justifyContent: "center", paddingVertical: 40 },
  hero: { borderRadius: 22, padding: 20, marginBottom: 12, overflow: "hidden", ...shadow, shadowOpacity: 0.18, elevation: 4 },
  heroCircle: { position: "absolute", borderRadius: 999, backgroundColor: "#fff", opacity: 0.07 },
  fab: {
    position: "absolute",
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.card,
    elevation: 6,
    shadowColor: colors.primaryDark,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
});

/** الأنماط المشتركة — تنبني من جديد لما يتغير الوضع الليلي */
export let s = buildStyles();
onThemeChange(() => {
  s = buildStyles();
});

/** نافذة اختيار سبب (إلغاء / رفض) مع أسباب جاهزة ونص حر */
export function ReasonModal({
  visible,
  title,
  reasons,
  reasonLabels,
  confirmLabel = t("confirm"),
  danger,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  title: string;
  reasons: string[];
  /** نص العرض لكل سبب (لو مختلف عن القيمة اللي تنحفظ) */
  reasonLabels?: string[];
  confirmLabel?: string;
  danger?: boolean;
  onSubmit: (reason: string) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = React.useState("");
  const [text, setText] = React.useState("");
  React.useEffect(() => {
    if (visible) {
      setPicked("");
      setText("");
    }
  }, [visible]);
  const reason = [picked, text.trim()].filter(Boolean).join(" — ");
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={[s.card, { width: "92%", maxWidth: 460, padding: 18 }]} onPress={() => {}}>
          <Text style={s.title}>{title}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {reasons.map((r, i) => (
              <Pressable key={r} onPress={() => setPicked(picked === r ? "" : r)} style={[s.chip, picked === r && s.chipActive]}>
                <Text style={[s.chipText, picked === r && { color: "#fff" }]}>{reasonLabels?.[i] ?? tr(r)}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput placeholder={t("details_optional")} placeholderTextColor={colors.placeholder} value={text} onChangeText={setText} style={[s.input, { marginBottom: 12 }]} />
          <View style={s.row}>
            <Button label={t("back")} variant="ghost" onPress={onClose} style={{ flex: 1 }} />
            <Button label={confirmLabel} variant={danger ? "danger" : "primary"} onPress={() => onSubmit(reason)} style={{ flex: 1 }} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** نجوم التقييم (للعرض أو الاختيار) */
export function Stars({ value, onChange, size = 22 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} disabled={!onChange} onPress={() => onChange?.(n)} hitSlop={4}>
          <Ionicons name={n <= Math.round(value) ? "star" : "star-outline"} size={size} color="#F59E0B" />
        </Pressable>
      ))}
    </View>
  );
}

/** شريط تقدم صغير */
export function Bar({ value, color = colors.primary }: { value: number; color?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden", flex: 1 }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value * 100))}%`, height: "100%", backgroundColor: color }} />
    </View>
  );
}
