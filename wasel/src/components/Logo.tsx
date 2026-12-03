import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { colors } from "../theme";

/** شعار واصل: دبوس موقع بخطوط سرعة */
export function Logo({ size = 76 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 76 76">
      <Defs>
        <LinearGradient id="pin" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#F3C06B" />
          <Stop offset="1" stopColor={colors.accent} />
        </LinearGradient>
      </Defs>
      <Rect x="1" y="1" width="74" height="74" rx="22" fill="#ffffff" fillOpacity={0.12} stroke="#ffffff" strokeOpacity={0.25} />
      <Path d="M14 30h12M10 38h14M16 46h9" stroke="#ffffff" strokeOpacity={0.7} strokeWidth={3.2} strokeLinecap="round" />
      <Path d="M45 14c-9.4 0-17 7.4-17 16.6C28 43 45 60 45 60s17-17 17-29.4C62 21.4 54.4 14 45 14z" fill="url(#pin)" />
      <Circle cx="45" cy="31" r="6.5" fill={colors.primaryDark} />
    </Svg>
  );
}
