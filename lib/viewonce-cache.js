// lib/viewonce-cache.js — نحفظ الصورة/الفيديو "لعرض مرة واحدة" لحظة وصولها، عشان .صورة يجيبها في أي وقت
// الذاكرة بتتمسح بعد 24 ساعة، وبيكون فيها 50 ميديا كحد أقصى، ولكل ميديا حد مليون بايت.

const baileys = require("@whiskeysockets/baileys");

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ITEMS = 20;
const MAX_BYTES = 5 * 1024 * 1024; // الحد الأقصى لحجم الميديا المحفوظة (5 ميقا، عشان صور الآيفون)

const store = new Map(); // message id -> { buf, media, caption, at }

function unwrap(msg) {
  const m = msg?.ephemeralMessage?.message || msg;
  return m?.viewOnceMessage?.message
    || m?.viewOnceMessageV2?.message
    || m?.viewOnceMessageV2Extension?.message
    || null;
}

function prune() {
  const now = Date.now();
  for (const [id, v] of store) if (now - v.at > TTL_MS) store.delete(id);
  while (store.size > MAX_ITEMS) store.delete(store.keys().next().value);
}

// لو الرسالة view-once (صورة أو فيديو) بننزّلها ونحفظها
async function remember(sock, m) {
  const inner = unwrap(m.message);
  if (!inner || !m.key?.id) return;
  const media = inner.imageMessage ? "image" : inner.videoMessage ? "video" : null;
  if (!media) return;
  try {
    const buf = await baileys.downloadMediaMessage(
      { key: m.key, message: inner },
      "buffer",
      {},
      { logger: sock.logger, reuploadRequest: sock.updateMediaMessage }
    );
    if (!buf || buf.length > MAX_BYTES) return;
    store.set(m.key.id, { buf, media, caption: inner[`${media}Message`].caption || "", at: Date.now() });
    prune();
  } catch (e) {
    console.error("VIEWONCE CACHE ERROR", e.message);
  }
}

function get(id) {
  const v = store.get(id);
  if (!v) return null;
  if (Date.now() - v.at > TTL_MS) { store.delete(id); return null; }
  return v;
}

module.exports = { remember, get, unwrap };
