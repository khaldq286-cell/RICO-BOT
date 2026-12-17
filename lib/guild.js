// lib/guild.js — نقابة الانمي: قروب استقبال + قروب أساسي، والبوت بيدير الاتنين (بوت فرعي واحد)
// الزول بيطلب ينضم للاستقبال ← البوت يقبلو لو رقمو عربي (وإلا يرفضو) ← يختار لقب ويبعت صورة
// ← البوت يطردو من الاستقبال ويبعتلو رابط الأساسي في الخاص ← ويرحب بيهو في الأساسي.
// الألقاب المستعملة بتتحرر لما الزول يطلع من الأساسي. كل 24 ساعة بينزل قائمة الألقاب في الأساسي.

const LINE = "━━━━━━━━━━━━━━━";
const DAY_MS = 24 * 60 * 60 * 1000;
const ARAB_CODES = ["213", "973", "269", "253", "20", "964", "962", "965", "961", "218", "222", "212", "968", "970", "974", "966", "252", "249", "963", "216", "971", "967"];

const numOf = j => String(j || "").split("@")[0].split(":")[0];
const jidOf = n => `${n}@s.whatsapp.net`;
const isArab = num => ARAB_CODES.some(c => String(num).startsWith(c));
const normT = s => String(s || "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();

const st = () => (global.db.guild ||= {
  on: false, reception: null, main: null, setup: null,
  all: [], used: [], owners: {}, newTitles: [], welcome: "", lastDaily: 0
});

const pending = new Map(); // رقم العضو الجديد -> { stage: "title"|"photo", title }
const attached = new WeakSet();

function codeOf(text) {
  const m = String(text || "").match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/);
  return m ? m[1] : String(text || "").trim();
}

async function finalize(sock, g, p, title, buf) {
  g.used.push(title);
  if (!g.all.includes(title)) g.all.push(title);
  g.owners[title] = p;
  g.newTitles.push(title);
  pending.delete(p);
  if (global.saveDB) global.saveDB();

  const code = await sock.groupInviteCode(g.main).catch(() => null);
  if (code) {
    await sock.sendMessage(p, { text: `✅ اتقبلت في النقابة!\nرابط القروب الأساسي:\nhttps://chat.whatsapp.com/${code}` }).catch(() => {});
  }
  await sock.groupParticipantsUpdate(g.reception, [p], "remove").catch(() => {});

  const text = `👑 *${title}*\n${LINE}\n${tagOf(p)}\n${g.welcome || "أهلاً بيك في النقابة 🔥"}`;
  const payload = buf ? { image: buf, caption: text, mentions: [p] } : { text, mentions: [p] };
  await sock.sendMessage(g.main, payload).catch(() => {});
}

const tagOf = p => `@${numOf(p)}`;

async function onJoinRequest(sock, ev) {
  const g = st();
  if (!g.on || ev.id !== g.reception || ev.action !== "created") return;
  const p = ev.participant;
  if (!p) return;
  if (!isArab(numOf(p))) {
    await sock.groupRequestParticipantsUpdate(g.reception, [p], "reject").catch(() => {});
    return;
  }
  await sock.groupRequestParticipantsUpdate(g.reception, [p], "approve").catch(() => {});
  pending.set(p, { stage: "title" });
  await sock.sendMessage(g.reception, {
    text: `👑 ${tagOf(p)}\nاختار لقبك وهات صورة لـ اللقب`,
    mentions: [p]
  }).catch(() => {});
}

async function onParticipants(sock, ev) {
  const g = st();
  if (ev.id !== g.main || ev.action !== "remove") return;
  for (const raw of ev.participants || []) {
    const p = typeof raw === "string" ? raw : raw?.id;
    for (const title of Object.keys(g.owners)) {
      if (g.owners[title] === p) {
        delete g.owners[title];
        g.used = g.used.filter(t => t !== title);
      }
    }
  }
  if (global.saveDB) global.saveDB();
}

// الرسايل في قروب الاستقبال: اللقب والصورة
async function onMessage(ctx) {
  const g = st();
  if (!ctx.isGroup || !g.on || ctx.jid !== g.reception) return;
  const p = ctx.msg.key.participant || jidOf(ctx.sender);
  const pe = pending.get(p);
  if (!pe) return;

  if (pe.stage === "title") {
    const text = String(ctx.text || "").trim();
    if (!text || text.startsWith(".")) return;
    if (g.used.map(normT).includes(normT(text))) {
      return ctx.sock.sendMessage(ctx.jid, { text: "عذرا هذا اللقب مستخدم جرب لقب اخر" }, { quoted: ctx.msg }).catch(() => {});
    }
    pe.title = text;
    pe.stage = "photo";
    return ctx.sock.sendMessage(ctx.jid, { text: "👌 تمام، هات صورة لـ اللقب" }, { quoted: ctx.msg }).catch(() => {});
  }

  if (pe.stage === "photo") {
    if (!ctx.msg.message?.imageMessage) return;
    const baileys = require("@whiskeysockets/baileys");
    const buf = await baileys.downloadMediaMessage(ctx.msg, "buffer", {}, {
      logger: ctx.sock.logger,
      reuploadRequest: ctx.sock.updateMediaMessage
    }).catch(() => null);
    return finalize(ctx.sock, g, p, pe.title, buf);
  }
}

// تقرير الألقاب كل 24 ساعة في القروب الأساسي
async function dailyTick(sock) {
  const g = st();
  if (!g.on || !g.main) return;
  const now = Date.now();
  if (now - g.lastDaily < DAY_MS) return;
  g.lastDaily = now;
  const list = g.used.map((t, i) => `│  ${i + 1}.  ┄ׅ━ׄ ${t} ━ׄ┄ׅ`).join("\n") || "│  (ما في ألقاب لسه)";
  const text = [
    "⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹👑🇸🇩˼ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅",
    "┃  *𝑹𝑰𝑪𝑶 𝑩𝑶𝑻*  ┃",
    "⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹👑🇸🇩˼ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅",
    "",
    "˹ قـائـمـة الالـقـاب 👑 ˼",
    "",
    "╭─ ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🇸🇩˼ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ ─╮",
    list,
    "╰─ ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🇸🇩˼ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ ─╯"
  ].join("\n");
  let img = null;
  try {
    const url = await sock.profilePictureUrl(g.main, "image");
    if (url) img = Buffer.from(await (await fetch(url)).arrayBuffer());
  } catch (e) { /* صورة القروب مش متاحة */ }
  await (img ? sock.sendMessage(g.main, { image: img, caption: text }) : sock.sendMessage(g.main, { text })).catch(() => {});
  g.newTitles = [];
  if (global.saveDB) global.saveDB();
}

function attach(sock) {
  if (!sock || attached.has(sock) || !sock.ev) return;
  attached.add(sock);
  sock.ev.on("group.join-request", ev => onJoinRequest(sock, ev).catch(e => console.error("GUILD JOIN ERROR", e.message)));
  sock.ev.on("group-participants.update", ev => onParticipants(sock, ev).catch(e => console.error("GUILD PART ERROR", e.message)));
  setInterval(() => dailyTick(sock).catch(e => console.error("GUILD DAILY ERROR", e.message)), 10 * 60 * 1000);
}

global.ricoGuildMessage = onMessage;

module.exports = { attach, st, isArab, codeOf, normT, LINE };
