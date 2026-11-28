// plugins/edit/common.js — أدوات مشتركة لكل مزودات الإيديت
// الملف ده ما فيهو أمر، فاللودر بيتجاهلو.

const WANTED = 4;              // عدد الفيديوهات اللي بنرسلها
const MAX_ATTEMPTS = 10;       // أقصى عدد نتائج نحتفظ بيها
const MAX_DURATION = 90;       // ثواني
const TIMEOUT_MS = 20 * 1000;

const sleep = ms => new Promise(r => setTimeout(r, ms));

const norm = s =>
  String(s)
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();

// أسماء عربية → إنجليزية (عشان نتائج أحسن)
const ALIASES = {
  "كرستيانو": "cristiano ronaldo",
  "كريستيانو": "cristiano ronaldo",
  "رونالدو": "cristiano ronaldo",
  "ميسي": "messi",
  "نيمار": "neymar",
  "مبابي": "mbappe",
  "هالاند": "haaland",
  "فينيسيوس": "vinicius jr",
  "بنزيما": "benzema",
  "صلاح": "mohamed salah",
  "مودريتش": "modric",
  "يامال": "lamine yamal",
  "كيلوا": "killua",
  "جوكو": "goku",
  "غوكو": "goku",
  "ناروتو": "naruto",
  "لوفي": "luffy",
  "ساسكي": "sasuke",
  "ايتاتشي": "itachi",
  "زورو": "zoro"
};

function queriesFor(name) {
  const alias = ALIASES[norm(name)];
  return alias ? [`${alias} edit`, `${name} edit`] : [`${name} edit`];
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function readJson(res, label) {
  const raw = await res.text();
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${label} HTTP ${res.status} not JSON: ${raw.slice(0, 120).replace(/\s+/g, " ")}`);
  }
}

module.exports = { WANTED, MAX_ATTEMPTS, MAX_DURATION, TIMEOUT_MS, sleep, queriesFor, shuffle, readJson };
