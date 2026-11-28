// plugins/ai/history.js — الذاكرة القصيرة للمحادثة (لكل محادثة ومرسل)

const HISTORY_TURNS = 6;               // عدد الأدوار المحفوظة
const HISTORY_TTL = 30 * 60 * 1000;

const store = new Map(); // key -> { t, msgs: [{role, content}] }

function get(key) {
  const h = store.get(key);
  if (!h || Date.now() - h.t > HISTORY_TTL) return [];
  return h.msgs;
}

function push(key, user, assistant) {
  const msgs = [...get(key), { role: "user", content: user }, { role: "assistant", content: assistant }];
  store.set(key, { t: Date.now(), msgs: msgs.slice(-HISTORY_TURNS * 2) });
  if (store.size > 1000) store.clear();
}

module.exports = { get, push };
