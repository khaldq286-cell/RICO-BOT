// plugins/menu/state.js — القوائم بالأرقام: البوت بيتذكر آخر قائمة بعتها لكل شات ومرسل
// الملف ده ما فيهو أمر، فاللودر بيتجاهلو.
//
// الحالات:
//   { kind: "main", count }       القائمة الرئيسية: الرقم يفتح القسم
//   { kind: "dev", items }        لوحة المطور: الرقم ينفذ الأمر، والخيارات اللي تحتاج إدخال تسأل
// الحالة بتنتهي بعد 5 دقايق، وأي رسالة بتبدأ بنقطة (أمر) بتلغيها.

const TTL = 5 * 60 * 1000;
const store = new Map();

function set(key, state) {
  store.set(key, { ...state, awaiting: null, t: Date.now() });
  if (store.size > 2000) store.clear();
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
  const s = get(key);
  if (!s) return null;
  const t = String(text || "").trim();
  if (!t) return null;

  // لو كان مستنيين إدخال (مثلاً نص الإعلان): أي رسالة عادية بتكون الإدخال
  if (s.awaiting) {
    store.delete(key);
    if (/^[.!\/#]/.test(t)) return null; // أمر جديد: نلغي الإدخال ونكمل عادي
    return { command: `.${s.awaiting} ${t}` };
  }

  // الرقم لازم يكون ريبلاي على رسالة القائمة (لو القائمة مسجّلة برسالتها)
  if (s.msgId && quotedId !== s.msgId) return null;

  const digits = t.replace(/^[.!\/#]/, "");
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
      store.set(key, { ...s, awaiting: item.cmd, t: Date.now() });
      return { prompt: item.ask };
    }
    return { command: `.${item.cmd}` };
  }
  return null;
}

module.exports = { set, get, resolve };
