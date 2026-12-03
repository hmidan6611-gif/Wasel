/** الجوال: نفس محرك السماء داخل WebView، والأوامر توصله بـ injectJavaScript */
import { forwardRef, useImperativeHandle, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { STORM_HTML, type StormApi } from "./engine";

export type StormHandle = Omit<StormApi, "destroy">;

export const StormSky = forwardRef<StormHandle>(function StormSky(_, ref) {
  const web = useRef<WebView>(null);
  const run = (js: string) => web.current?.injectJavaScript(`try{window.storm&&(${js})}catch(e){};true;`);
  useImperativeHandle(ref, () => ({
    unlock: () => run("storm.unlock()"),
    sound: (on) => run(`storm.sound(${on ? "true" : "false"})`),
    tap: (x) => run(`storm.unlock(),storm.tap(${Math.round(x)})`),
    hit: (x, y) => run(`storm.unlock(),storm.hit(${Math.round(x)},${Math.round(y)})`),
    clear: () => run("storm.clear()"),
    reset: () => run("storm.reset()"),
  }));
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#05070b" }]} pointerEvents="none">
      <WebView
        ref={web}
        source={{ html: STORM_HTML }}
        originWhitelist={["*"]}
        style={{ flex: 1, backgroundColor: "#05070b" }}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        javaScriptEnabled
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        setSupportMultipleWindows={false}
      />
    </View>
  );
});
