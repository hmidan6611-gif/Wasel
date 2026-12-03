/**
 * توقيع نسخة الأندرويد بمفتاح واصل الخاص (للنشر على Google Play والتحديث فوق النسخ السابقة).
 * يقرأ المفتاح من متغيرات البيئة وقت البناء (من GitHub Secrets):
 *   WASEL_STORE_FILE, WASEL_STORE_PASSWORD, WASEL_KEY_ALIAS, WASEL_KEY_PASSWORD
 * بدونها يرجع للتوقيع التجريبي (debug) مثل قبل.
 */
const { withAppBuildGradle } = require("expo/config-plugins");

const RELEASE_CONFIG = `
        release {
            if (System.getenv("WASEL_STORE_FILE")) {
                storeFile file(System.getenv("WASEL_STORE_FILE"))
                storePassword System.getenv("WASEL_STORE_PASSWORD")
                keyAlias System.getenv("WASEL_KEY_ALIAS")
                keyPassword System.getenv("WASEL_KEY_PASSWORD")
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes("WASEL_STORE_FILE")) return cfg;
    g = g.replace(/signingConfigs \{/, (m) => m + RELEASE_CONFIG);
    g = g.replace(
      /(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig System.getenv("WASEL_STORE_FILE") ? signingConfigs.release : signingConfigs.debug',
    );
    if (!g.includes("signingConfigs.release")) throw new Error("withReleaseSigning: build.gradle layout not recognized");
    cfg.modResults.contents = g;
    return cfg;
  });
};
