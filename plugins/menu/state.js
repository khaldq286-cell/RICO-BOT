// plugins/menu/state.js — القوائم بالأرقام: البوت بيتذكر آخر قائمة بعتها لكل شات ومرسل
// الملف ده ما فيهو أمر، فاللودر بيتجاهلو.
//
// الحالات:
//   { kind: "main", count, msgId }   القائمة الرئيسية: الرقم يفتح القسم
//   { kind: "dev", items, msgId }    لوحة المطور: الرقم ينفذ الأمر، والخيارات اللي تحتاج إدخال تسأل
// الرقم بيشتغل بس لو كان ريبلاي على رسالة القائمة (msgId). الحالة بتنتهي بعد 30 دقيقة،
// وأي رسالة بتبدأ بنقطة (أمر) بتلغيها.

const TTL = 30 * 60 * 1000;
const store = new Map();   // مفتاح (شات|مرسل) -> الحالة
const byMsg = new Map();   // رقم رسالة القائمة -> المفتاح

function set(key, state) {
  store.set(key, { ...state, awaiting: null, t: Date.now() });
  if (state.msgId) byMsg.set(state.msgId, key);
  if (store.size > 2000) store.clear();
  if (byMsg.size > 2000) byMsg.clear();
}

// يمسح حالة القائمة (داخل القسم الأرقام ما تشتغل، والأوامر بالنقطة والاسم)
function clear(key) {
  store.delete(key);
}

function get(key) {
  const s = store.get(key);
  if (!s) return null;
  if (Date.now() - s.t > TTL) {
    store.delete(key);
    return null;
  }
  return s;
}

// يرجّع: { command: "..." } أو { prompt: "..." } أو null (يعني الرسالة مش رد على قائمة)
function resolve(key, text, quotedId) {
  // لو الرسالة ريبلاي على قائمة معروفة، نستخدم حالتها حتى لو المفتاح اختلف
  let k = key;
  let s = get(k);
  if (quotedId && (!s || s.msgId !== quotedId)) {
    const alt = byMsg.get(quotedId);
    if (alt) { k = alt; s = get(alt); }
  }
  const t = String(text || "").trim();
  const digits = t.replace(/^[.!\/#]/, "");
  if (/^\d{1,2}$/.test(digits)) {
    console.log("MENU NUMBER", digits, "quoted:", quotedId || "-", "stored:", s?.msgId || "-", "found:", !!s);
  }
  if (!s || !t) return null;

  // لو كان مستنيين إدخال (مثلاً نص الإعلان): أي رسالة عادية بتكون الإدخال
  if (s.awaiting) {
    store.delete(k);
    if (/^[.!\/#]/.test(t)) return null; // أمر جديد: نلغي الإدخال ونكمل عادي
    return { command: `.${s.awaiting} ${t}` };
  }

  // الرقم لازم يكون ريبلاي على رسالة القائمة (لو القائمة مسجّلة برسالتها)
  const dotted = /^[.!\/#]/.test(t); // الرقم بنقطة (.16) يشتغل حتى من غير ريبلاي
  if (s.msgId && !dotted && quotedId !== s.msgId) return null;
  if (!/^\d{1,2}$/.test(digits)) return null;
  const n = Number(digits);

  if (s.kind === "main") {
    if (n < 1 || n > s.count) return null;
    return { command: `.اوامر ${n}` };
  }

  if (s.kind === "dev") {
    const item = s.items[n - 1];
    if (!item) return null;
    if (item.ask) {
      store.set(k, { ...s, awaiting: item.cmd, t: Date.now() });
      return { prompt: item.ask };
    }
    return { command: `.${item.cmd}` };
  }
  return null;
}

module.exports = { set, get, clear, resolve };
