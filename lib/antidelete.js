// lib/antidelete.js — قسم الرسائل: لما المستخدم يحذف رسالة في الخاص، البوت يكتبها تاني
// بيحفظ الرسايل النصية الواردة في الخاص لمدة 24 ساعة (في الذاكرة بس)، ولو اتحذفت يرجعها.

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ITEMS = 2000;
const REVOKE = 0; // ProtocolMessage.Type.REVOKE

const store = new Map(); // message id -> { text, kind, jid, sender, at }

function textOf(m) {
  const msg = m.message || {};
  if (msg.conversation) return { text: msg.conversation, kind: "text" };
  if (msg.extendedTextMessage?.text) return { text: msg.extendedTextMessage.text, kind: "text" };
  if (msg.imageMessage) return { text: msg.imageMessage.caption || "", kind: "صورة" };
  if (msg.videoMessage) return { text: msg.videoMessage.caption || "", kind: "فيديو" };
  if (msg.audioMessage) return { text: "", kind: "صوت" };
  if (msg.stickerMessage) return { text: "", kind: "ستيكر" };
  if (msg.documentMessage) return { text: msg.documentMessage.caption || msg.documentMessage.fileName || "", kind: "ملف" };
  return null;
}

function prune() {
  const now = Date.now();
  for (const [id, v] of store) if (now - v.at > TTL_MS) store.delete(id);
  while (store.size > MAX_ITEMS) store.delete(store.keys().next().value);
}

// نحفظ الرسالة الواردة في الخاص (مش من البوت، ومش في القروبات)
function remember(m) {
  const jid = m.key?.remoteJid || "";
  if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast") return;
  if (m.key.fromMe || !m.key.id) return;
  const info = textOf(m);
  if (!info) return;
  store.set(m.key.id, { ...info, jid, sender: m.key.participant || jid, at: Date.now() });
  if (store.size % 200 === 0) prune();
}

// لو الرسالة دي حذف (REVOKE) في الخاص: نرجع الرسالة المحذوفة. بترجع true عشان ما تتعالجش كأمر
async function handleRevoke(sock, m) {
  const proto = m.message?.protocolMessage;
  if (!proto || proto.type !== REVOKE) return false;
  const jid = m.key?.remoteJid || "";
  if (!jid || jid.endsWith("@g.us")) return false;

  const targetId = proto.key?.id;
  const saved = targetId && store.get(targetId);
  if (!saved || Date.now() - saved.at > TTL_MS) {
    // ما عندنا نسخة من الرسالة دي (اتبعتت قبل التشغيل، أو مرت 24 ساعة)
    return true;
  }

  const num = String(saved.sender || "").split("@")[0].split(":")[0];
  const who = num ? `@${num}` : "";
  const body = saved.kind === "text"
    ? `"${saved.text}"`
    : `(${saved.kind}${saved.text ? ": " + saved.text : ""}) ما بقدر أرجعها بالكامل`;
  await sock.sendMessage(jid, {
    text: `🗑️ ${who} حذف رسالة:\n${body}`,
    mentions: num ? [`${num}@s.whatsapp.net`] : []
  }).catch(() => {});
  store.delete(targetId);
  return true;
}

module.exports = { remember, handleRevoke, _store: store };
