/**
 * العنوان الكويتي: منطقة، قطعة، شارع، جادة، منزل/عمارة، دور، شقة، الرقم الآلي (PACI).
 *
 * العنوان ينحفظ كنص منسّق بصيغة ثابتة في عمود address (بدون أي تغيير في قاعدة البيانات):
 *   "السالمية، قطعة 10، شارع 5، جادة 3، منزل 12، الدور 2، شقة 7، الرقم الآلي 12345678 — الباب الأخضر"
 * ونقدر نرجع نقرأه بـ parseAddress، ونفس الدالة تفهم العناوين اللي يرسلها العملاء بالواتساب
 * (مثل "سالميه ق10 ش5 ج3 م12" أو "Block 4, Street 12, Jabriya").
 */
import { parseLatLng } from "./utils";

export type Governorate = "capital" | "hawalli" | "farwaniya" | "mubarak" | "ahmadi" | "jahra";

export interface Area {
  ar: string;
  en: string;
  gov: Governorate;
  /** مركز تقريبي للمنطقة (للترتيب والوقت المتوقع لما ما فيه موقع دقيق) */
  lat: number;
  lng: number;
  alias?: string[];
}

export const GOVERNORATES: Record<Governorate, { ar: string; en: string }> = {
  capital: { ar: "العاصمة", en: "Capital" },
  hawalli: { ar: "حولي", en: "Hawalli" },
  farwaniya: { ar: "الفروانية", en: "Farwaniya" },
  mubarak: { ar: "مبارك الكبير", en: "Mubarak Al-Kabeer" },
  ahmadi: { ar: "الأحمدي", en: "Ahmadi" },
  jahra: { ar: "الجهراء", en: "Jahra" },
};

const A = (ar: string, en: string, gov: Governorate, lat: number, lng: number, alias?: string[]): Area => ({ ar, en, gov, lat, lng, alias });

export const AREAS: Area[] = [
  // العاصمة
  A("مدينة الكويت", "Kuwait City", "capital", 29.3759, 47.9774, ["العاصمة", "الكويت العاصمة", "City"]),
  A("شرق", "Sharq", "capital", 29.385, 47.995),
  A("المرقاب", "Mirqab", "capital", 29.37, 47.98),
  A("دسمان", "Dasman", "capital", 29.39, 48.003),
  A("الصالحية", "Salhiya", "capital", 29.371, 47.97),
  A("بنيد القار", "Bneid Al-Gar", "capital", 29.37, 48.005),
  A("الدسمة", "Dasma", "capital", 29.363, 48.001),
  A("الدعية", "Daiya", "capital", 29.36, 48.012),
  A("المنصورية", "Mansouriya", "capital", 29.357, 47.994),
  A("القادسية", "Qadsiya", "capital", 29.348, 48.002),
  A("عبدالله السالم", "Abdullah Al-Salem", "capital", 29.353, 47.981, ["ضاحية عبدالله السالم"]),
  A("الشامية", "Shamiya", "capital", 29.348, 47.962),
  A("الشويخ", "Shuwaikh", "capital", 29.351, 47.939),
  A("كيفان", "Kaifan", "capital", 29.337, 47.958),
  A("الفيحاء", "Faiha", "capital", 29.34, 47.98),
  A("النزهة", "Nuzha", "capital", 29.34, 47.993),
  A("الروضة", "Rawda", "capital", 29.329, 47.996),
  A("العديلية", "Adailiya", "capital", 29.329, 47.98),
  A("الخالدية", "Khaldiya", "capital", 29.325, 47.964),
  A("اليرموك", "Yarmouk", "capital", 29.311, 47.966),
  A("قرطبة", "Qurtuba", "capital", 29.312, 47.983),
  A("السرة", "Surra", "capital", 29.311, 47.999),
  A("غرناطة", "Granada", "capital", 29.306, 47.885),
  A("النهضة", "Nahda", "capital", 29.3, 47.905),
  A("الصليبيخات", "Sulaibikhat", "capital", 29.317, 47.832),
  A("الدوحة", "Doha", "capital", 29.317, 47.81),
  A("القيروان", "Qairawan", "capital", 29.296, 47.865),

  // حولي
  A("حولي", "Hawalli", "hawalli", 29.3375, 48.028),
  A("ميدان حولي", "Maidan Hawalli", "hawalli", 29.338, 48.045),
  A("الشعب", "Shaab", "hawalli", 29.349, 48.035),
  A("السالمية", "Salmiya", "hawalli", 29.333, 48.076, ["Salmiyah", "Salimiya"]),
  A("البدع", "Bidaa", "hawalli", 29.327, 48.088),
  A("الجابرية", "Jabriya", "hawalli", 29.32, 48.027, ["Jabriyah"]),
  A("الرميثية", "Rumaithiya", "hawalli", 29.315, 48.075),
  A("بيان", "Bayan", "hawalli", 29.303, 48.048),
  A("سلوى", "Salwa", "hawalli", 29.296, 48.079),
  A("مشرف", "Mishref", "hawalli", 29.277, 48.065),
  A("مبارك العبدالله", "Mubarak Al-Abdullah", "hawalli", 29.27, 48.048, ["غرب مشرف", "West Mishref"]),
  A("الصديق", "Siddiq", "hawalli", 29.293, 48.022),
  A("السلام", "Salam", "hawalli", 29.29, 48.001),
  A("حطين", "Hitteen", "hawalli", 29.281, 48.017),
  A("الشهداء", "Shuhada", "hawalli", 29.27, 48.01),
  A("الزهراء", "Zahra", "hawalli", 29.278, 47.995),

  // الفروانية
  A("الفروانية", "Farwaniya", "farwaniya", 29.278, 47.958),
  A("خيطان", "Khaitan", "farwaniya", 29.29, 47.975),
  A("العمرية", "Omariya", "farwaniya", 29.296, 47.952),
  A("الرابية", "Rabiya", "farwaniya", 29.296, 47.933),
  A("الرقعي", "Riggae", "farwaniya", 29.308, 47.938),
  A("الري", "Al-Rai", "farwaniya", 29.306, 47.93),
  A("الأندلس", "Andalous", "farwaniya", 29.302, 47.915),
  A("الفردوس", "Firdous", "farwaniya", 29.3, 47.895),
  A("العارضية", "Ardiya", "farwaniya", 29.29, 47.9),
  A("صباح الناصر", "Sabah Al-Nasser", "farwaniya", 29.285, 47.892),
  A("الرحاب", "Rehab", "farwaniya", 29.28, 47.93),
  A("إشبيلية", "Ishbiliya", "farwaniya", 29.274, 47.933),
  A("جليب الشيوخ", "Jleeb Al-Shuyoukh", "farwaniya", 29.265, 47.939, ["الجليب", "Jleeb"]),
  A("العباسية", "Abbasiya", "farwaniya", 29.265, 47.933),
  A("الضجيج", "Dhajeej", "farwaniya", 29.25, 47.97),
  A("عبدالله المبارك", "Abdullah Al-Mubarak", "farwaniya", 29.235, 47.9),

  // مبارك الكبير
  A("صباح السالم", "Sabah Al-Salem", "mubarak", 29.258, 48.073),
  A("المسيلة", "Messila", "mubarak", 29.26, 48.092),
  A("صبحان", "Subhan", "mubarak", 29.245, 48.0),
  A("المسايل", "Masayel", "mubarak", 29.235, 48.09),
  A("الفنيطيس", "Funaitees", "mubarak", 29.228, 48.095),
  A("العدان", "Adan", "mubarak", 29.219, 48.056),
  A("القصور", "Qusour", "mubarak", 29.212, 48.073),
  A("القرين", "Qurain", "mubarak", 29.198, 48.08),
  A("مبارك الكبير", "Mubarak Al-Kabeer", "mubarak", 29.195, 48.065),
  A("أبو فطيرة", "Abu Fatira", "mubarak", 29.192, 48.095, ["Abu Ftaira"]),
  A("أبو الحصانية", "Abu Al-Hasaniya", "mubarak", 29.188, 48.115),

  // الأحمدي
  A("العقيلة", "Egaila", "ahmadi", 29.172, 48.1, ["Eqaila"]),
  A("الفنطاس", "Fintas", "ahmadi", 29.172, 48.12),
  A("جابر العلي", "Jaber Al-Ali", "ahmadi", 29.172, 48.072),
  A("الظهر", "Dhaher", "ahmadi", 29.155, 48.06),
  A("هدية", "Hadiya", "ahmadi", 29.146, 48.096),
  A("الرقة", "Riqqa", "ahmadi", 29.145, 48.085),
  A("المهبولة", "Mahboula", "ahmadi", 29.145, 48.13),
  A("أبو حليفة", "Abu Halifa", "ahmadi", 29.125, 48.125),
  A("فهد الأحمد", "Fahad Al-Ahmad", "ahmadi", 29.12, 48.115),
  A("الصباحية", "Sabahiya", "ahmadi", 29.111, 48.105),
  A("المنقف", "Mangaf", "ahmadi", 29.096, 48.13),
  A("الفحيحيل", "Fahaheel", "ahmadi", 29.082, 48.13),
  A("الأحمدي", "Ahmadi", "ahmadi", 29.077, 48.084),
  A("الشعيبة", "Shuaiba", "ahmadi", 29.04, 48.14),
  A("ميناء عبدالله", "Mina Abdullah", "ahmadi", 29.013, 48.16),
  A("علي صباح السالم", "Ali Sabah Al-Salem", "ahmadi", 28.997, 48.095, ["أم الهيمان", "Umm Al-Hayman"]),
  A("صباح الأحمد", "Sabah Al-Ahmad", "ahmadi", 28.82, 48.05),
  A("الخيران", "Khairan", "ahmadi", 28.66, 48.37),
  A("الوفرة", "Wafra", "ahmadi", 28.62, 47.93),

  // الجهراء
  A("الجهراء", "Jahra", "jahra", 29.3375, 47.658),
  A("القصر", "Qasr", "jahra", 29.35, 47.67),
  A("العيون", "Oyoun", "jahra", 29.335, 47.689),
  A("تيماء", "Taima", "jahra", 29.318, 47.687),
  A("النسيم", "Naseem", "jahra", 29.322, 47.705),
  A("النعيم", "Naeem", "jahra", 29.332, 47.625),
  A("الواحة", "Waha", "jahra", 29.329, 47.64),
  A("سعد العبدالله", "Saad Al-Abdullah", "jahra", 29.303, 47.68),
  A("جابر الأحمد", "Jaber Al-Ahmad", "jahra", 29.343, 47.76, ["مدينة جابر الأحمد", "ضاحية جابر الأحمد"]),
  A("الصليبية", "Sulaibiya", "jahra", 29.276, 47.81),
  A("أمغرة", "Amghara", "jahra", 29.29, 47.79),
  A("كبد", "Kabd", "jahra", 29.16, 47.76),
  A("المطلاع", "Mutlaa", "jahra", 29.44, 47.68),
  A("العبدلي", "Abdali", "jahra", 29.97, 47.78),
];

export interface KwAddress {
  area?: string; // اسم المنطقة بالعربي (من AREAS) أو نص حر
  block?: string;
  street?: string;
  avenue?: string;
  house?: string;
  floor?: string;
  apt?: string;
  paci?: string; // الرقم الآلي للعنوان
  extra?: string; // وصف إضافي / تعليمات
  mapLink?: string; // رابط موقع (لو ما قدرنا نطلع منه إحداثيات)
}

export type AddrField = Exclude<keyof KwAddress, "area" | "extra" | "mapLink">;

// ===== التطبيع والبحث عن المنطقة =====
const toAsciiDigits = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));

function normAr(s: string) {
  return s
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/(^|\s)ال/g, "$1")
    .replace(/\s+/g, "");
}
function normEn(s: string) {
  return s
    .toLowerCase()
    .replace(/\b(al|el)[-\s]+/g, "")
    .replace(/[^a-z]/g, "")
    .replace(/iyyah|iyya|iyah/g, "iya")
    .replace(/ee/g, "i")
    .replace(/oo|ou/g, "u");
}
const norm = (s: string) => (/[؀-ۿ]/.test(s) ? "a:" + normAr(s) : "e:" + normEn(s));

const areaIndex = new Map<string, Area>();
for (const a of AREAS) for (const n of [a.ar, a.en, ...(a.alias ?? [])]) areaIndex.set(norm(n), a);

export function findArea(name?: string): Area | undefined {
  if (!name?.trim()) return undefined;
  return areaIndex.get(norm(name.trim()));
}

/** اسم المنطقة باللغة المطلوبة (العربي للعربي، والإنجليزي لباقي اللغات) */
export function areaName(name: string | undefined, lang: string) {
  if (!name) return "";
  const a = findArea(name);
  return a ? (lang === "ar" ? a.ar : a.en) : name;
}

export function areaCenter(name?: string) {
  const a = findArea(name);
  return a ? { lat: a.lat, lng: a.lng } : null;
}

/** نص البحث للمنطقة (يتحمل "سالميه" و "salmiyah") */
export function areaSearchText(a: Area) {
  const g = GOVERNORATES[a.gov];
  return [a.ar, a.en, ...(a.alias ?? []), normAr(a.ar), normEn(a.en), g.ar, g.en].join(" ").toLowerCase();
}

/** بحث عن مناطق للقائمة (بالعربي أو الإنجليزي) */
export function searchAreas(q: string) {
  const n = q.trim() ? norm(q.trim()).slice(2) : "";
  if (!n) return AREAS;
  return AREAS.filter((a) => [a.ar, a.en, ...(a.alias ?? [])].some((x) => norm(x).slice(2).includes(n)));
}

// ===== التنسيق =====
const AR_LABEL: Record<AddrField, string> = {
  block: "قطعة",
  street: "شارع",
  avenue: "جادة",
  house: "منزل",
  floor: "الدور",
  apt: "شقة",
  paci: "الرقم الآلي",
};
export const FIELD_ORDER: AddrField[] = ["block", "street", "avenue", "house", "floor", "apt", "paci"];

const clean = (v?: string) => (v ?? "").replace(/[،,\n—]/g, " ").replace(/\s+/g, " ").trim();

/** النص المنسّق اللي ينحفظ في address (بالعربي دايماً عشان المدير والعميل) */
export function formatAddress(a: KwAddress) {
  const parts: string[] = [];
  if (clean(a.area)) parts.push(clean(a.area));
  for (const f of FIELD_ORDER) if (clean(a[f])) parts.push(`${AR_LABEL[f]} ${clean(a[f])}`);
  let s = parts.join("، ");
  const extra = (a.extra ?? "").replace(/\s*\n\s*/g, " ").trim();
  if (extra) s = s ? `${s} — ${extra}` : extra;
  if (a.mapLink) s = s ? `${s} 🔗 ${a.mapLink}` : `🔗 ${a.mapLink}`;
  return s;
}

/** صيغة إنجليزية للبحث في خرائط Google */
export function mapsQuery(a: KwAddress) {
  const area = findArea(a.area);
  const bits = [
    a.house && /^\d/.test(a.house) ? `House ${a.house}` : "",
    a.street ? (/^\d/.test(a.street) ? `Street ${a.street}` : a.street) : "",
    a.block ? `Block ${a.block}` : "",
    area ? area.en : a.area ?? "",
    "Kuwait",
  ].filter(Boolean);
  return bits.join(", ");
}

export const isStructured = (a: KwAddress) => !!(a.block || a.street || a.house || a.paci || findArea(a.area));

// ===== القراءة (النص المنسّق أو رسالة واتساب) =====
type KW = { field: AddrField; words: string[]; short?: string[] };
const KEYWORDS: KW[] = [
  { field: "paci", words: ["الرقم الالي", "الرقم الآلي", "رقم الي", "رقم آلي", "الرقم المدني للعنوان", "paci no", "paci"] },
  { field: "block", words: ["قطعة", "قطعه", "block", "blk", "blok"], short: ["ق", "b"] },
  { field: "street", words: ["شارع", "street", "st", "str", "road", "rd"], short: ["ش", "s"] },
  { field: "avenue", words: ["جادة", "جاده", "avenue", "ave", "av", "jadda", "jada"], short: ["ج", "j"] },
  { field: "house", words: ["منزل", "بيت", "قسيمة", "قسيمه", "فيلا", "عمارة", "عماره", "بناية", "بنايه", "مبنى", "house", "home", "villa", "building", "bldg", "bld"], short: ["م", "h"] },
  { field: "floor", words: ["الدور", "دور", "الطابق", "طابق", "floor", "fl"], short: ["د"] },
  { field: "apt", words: ["شقة", "شقه", "apartment", "apt", "flat"] },
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const L = "A-Za-z0-9\\u0600-\\u06FF";
const B = `(^|[^${L}])`; // بداية كلمة (عربي أو إنجليزي) — بدون lookbehind عشان محرك Hermes
const KW_ALT = KEYWORDS.flatMap((k) => k.words)
  .sort((a, b) => b.length - a.length)
  .map(esc)
  .join("|");
const STOP = new Set(["الكويت", "دولة الكويت", "kuwait", "منطقة", "منطقه", "ضاحية", "ضاحيه", "area", "العنوان", "عنوان", "address", "رقم", "no", "number"]);

function fieldOf(word: string): AddrField | undefined {
  const w = word.toLowerCase();
  return KEYWORDS.find((k) => k.words.some((x) => x.toLowerCase() === w))?.field;
}

/** يحاول يقرأ عنوان من نص (منسّق من التطبيق أو مكتوب بأي طريقة) */
export function parseAddress(text: string): KwAddress & { point?: { lat: number; lng: number } } {
  const out: KwAddress & { point?: { lat: number; lng: number } } = {};
  if (!text?.trim()) return out;
  let s = toAsciiDigits(text);

  // الروابط
  const urls = s.match(/https?:\/\/\S+/g) ?? [];
  for (const u of urls) {
    const p = parseLatLng(u);
    if (p && !out.point) out.point = p;
    else if (!out.mapLink && /goo\.gl|google\.|maps|waze|apple\.com/i.test(u)) out.mapLink = u;
  }
  s = s.replace(/🔗/g, " ").replace(/https?:\/\/\S+/g, " ");
  if (!out.point) {
    const p = parseLatLng(s);
    if (p && p.lat > 28 && p.lat < 31 && p.lng > 46 && p.lng < 49.5) {
      out.point = p;
      s = s.replace(/-?\d{1,2}\.\d+\s*,\s*-?\d{1,3}\.\d+/, " ");
    }
  }

  // الوصف بعد " — " (صيغة التطبيق)
  const extras: string[] = [];
  const dash = s.split(/\s+—\s+/);
  if (dash.length > 1) {
    s = dash[0];
    extras.push(dash.slice(1).join(" — ").trim());
  }

  // 1) كلمة مفتاحية كاملة + رقم: "قطعة 10" ، "Block: 4" ، "st.12"
  const reFull = new RegExp(`${B}(${KW_ALT})\\s*[:#.\\-]?\\s*(?:رقم|no\\.?)?\\s*(\\d+(?:[a-zA-Z]|\\s?[أ-ي](?![${L}]))?)(?![0-9])`, "gi");
  s = s.replace(reFull, (m, pre: string, kw: string, val: string) => {
    const f = fieldOf(kw);
    if (!f || out[f]) return m;
    out[f] = val.replace(/\s+/g, "");
    return pre + " ، ";
  });

  // 2) اختصارات: ق10 ش5 ج3 م12 د2 / b4 s12 h7
  for (const k of KEYWORDS) {
    for (const sh of k.short ?? []) {
      const re = new RegExp(`${B}${esc(sh)}\\s*[:.\\-]?\\s*(\\d+[a-zA-Z]?)(?![0-9])`, "gi");
      s = s.replace(re, (m, pre: string, val: string) => {
        if (out[k.field]) return m;
        out[k.field] = val;
        return pre + " ، ";
      });
    }
  }

  // 3) شارع بالاسم: "شارع عمان" ، "شارع ابن خلدون"
  if (!out.street) {
    const re = new RegExp(`${B}(?:شارع|street)\\s+((?:(?!(?:${KW_ALT})(?![${L}]))[^\\s،,\\d]+\\s*){1,3})`, "i");
    const m = s.match(re);
    if (m) {
      out.street = m[2].trim();
      s = s.replace(m[0], m[1] + " ، ");
    }
  }

  // 4) المنطقة + الباقي وصف
  for (const seg of s.split(/[،,\n|/]+/)) {
    let words = seg.trim().split(/\s+/).filter(Boolean);
    if (!out.area && words.length) {
      for (let len = Math.min(3, words.length); len >= 1 && !out.area; len--) {
        for (let i = 0; i + len <= words.length; i++) {
          const a = findArea(words.slice(i, i + len).join(" "));
          if (a) {
            out.area = a.ar;
            words = [...words.slice(0, i), ...words.slice(i + len)];
            break;
          }
        }
      }
    }
    const rest = words.filter((w) => !STOP.has(w.toLowerCase()) && !/^[-–:.#]+$/.test(w)).join(" ");
    if (rest && !/^(?:رقم|no)$/i.test(rest)) extras.push(rest);
  }
  const extra = extras.filter(Boolean).join("، ").trim();
  if (extra) out.extra = extra;
  return out;
}

/** هل النص يحتوي عنوان كويتي مفهوم؟ */
export function hasKuwaitParts(text: string) {
  return isStructured(parseAddress(text));
}

/** فك رابط مختصر (maps.app.goo.gl) للحصول على الإحداثيات — يشتغل على الجوال (على الويب غالباً يمنعه المتصفح) */
export async function resolveMapLink(url: string): Promise<{ lat: number; lng: number } | null> {
  const direct = parseLatLng(url);
  if (direct) return direct;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(url, { method: "GET", redirect: "follow", signal: ctrl.signal });
    clearTimeout(timer);
    const fromUrl = parseLatLng(decodeURIComponent(res.url || ""));
    if (fromUrl) return fromUrl;
    const body = await res.text();
    const m = body.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ?? body.match(/center=(-?\d+\.\d+)%2C(-?\d+\.\d+)/) ?? body.match(/\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/);
    if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };
  } catch {
    // ما قدرنا نفتح الرابط
  }
  return null;
}

/** رابط الملاحة للسائق: إحداثيات ← رابط الموقع ← بحث بالعنوان */
export function navigationUrl(address: string, point?: { lat?: number; lng?: number } | null) {
  if (point?.lat != null && point?.lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}&travelmode=driving`;
  const a = parseAddress(address);
  if (a.point) return `https://www.google.com/maps/dir/?api=1&destination=${a.point.lat},${a.point.lng}&travelmode=driving`;
  if (a.mapLink) return a.mapLink;
  const q = isStructured(a) ? mapsQuery(a) : address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}&travelmode=driving`;
}
