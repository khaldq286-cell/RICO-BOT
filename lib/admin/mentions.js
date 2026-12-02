// lib/mentions.js — منشن صحيح داخل القروب
// المنشن بيتبعت بس لو الرقم عضو فعلي في القروب، وبنفس الـJID اللي واتساب عارفو (رقم أو LID).
// أي رقم مش عضو ما بيتمنشن (ولا يتبعت كـJID مخترع).

const digitsOf = v => String(v || "").split("@")[0].split(":")[0].replace(/\D/g, "");

async function groupParticipants(sock, groupJid) {
  try {
    const meta = await sock.groupMetadata(groupJid);
    return meta?.participants || [];
  } catch {
    return [];
  }
}

// يرجع JID العضو كما واتساب عارفو، أو null لو الرقم مش عضو
function memberJid(parts, id) {
  const d = digitsOf(id);
  if (!d) return null;
  const p = parts.find(x =>
    digitsOf(x.id) === d ||
    (x.lid && digitsOf(x.lid) === d) ||
    (x.phoneNumber && digitsOf(x.phoneNumber) === d)
  );
  return p ? p.id : null;
}

// يحول قائمة أرقام/JIDs لمنشنات صحيحة (الأعضاء بس)
async function groupMentions(sock, groupJid, ids) {
  const parts = await groupParticipants(sock, groupJid);
  const out = new Set();
  for (const id of ids || []) {
    const j = memberJid(parts, id);
    if (j) out.add(j);
  }
  return [...out];
}

// النص اللي بيظهر (@رقم) لازم يكون نفس رقم الـJID الممنشن
const tagFor = jid => "@" + digitsOf(jid);

module.exports = { digitsOf, groupParticipants, memberJid, groupMentions, tagFor };
