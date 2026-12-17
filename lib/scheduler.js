// lib/scheduler.js — مهام تلقائية
//   1) كل 12 ساعة: تقرير لكل قروب: صورة صاحب أعلى نقاط ألعاب في القروب، ومنشن ليهو. النقاط بتتصفر بعد كل تقرير.
//   2) كل يوم 3:00 الصبح (توقيت الخرطوم): تحديث أسعار المتجر، وإعلان في كل القروبات.

const TZ = "Africa/Khartoum";
const REPORT_MS = 12 * 60 * 60 * 1000;
const LINE = "━━━━━━━━━━━━━━━";

const numOf = j => String(j || "").split("@")[0].split(":")[0];

function khartoumParts(d) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(d);
  const get = t => parts.find(p => p.type === t)?.value;
  return {
    day: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
    minute: Number(get("minute"))
  };
}

async function fetchBuffer(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return Buffer.from(await res.arrayBuffer());
}

async function groupsOf(sock) {
  const all = await sock.groupFetchAllParticipating().catch(() => ({}));
  return Object.keys(all || {});
}

async function reportFor(sock) {
  const db = global.db;
  const bn = numOf(sock.user?.id);
  const gp = (db.groupPts ||= {});
  const groups = await groupsOf(sock);

  for (const jid of groups) {
    const k = `${bn}|${jid}`;
    const top = Object.entries(gp[k] || {}).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] > 0) {
      const winner = top[0];
      const wjid = `${winner}@s.whatsapp.net`;
      let img = null;
      try {
        const url = await sock.profilePictureUrl(wjid, "image");
        if (url) img = await fetchBuffer(url);
      } catch (e) { /* صورة الزول مش متاحة */ }
      if (!img && process.env.LOGO_URL) {
        try { img = await fetchBuffer(process.env.LOGO_URL); } catch (e) { /* ما في صورة */ }
      }
      const text = `🏆 *الأكثر تفاعلاً في آخر 12 ساعة*\n${LINE}\n@${winner}\n⭐ ${top[1]} نقطة\n${LINE}`;
      const payload = img ? { image: img, caption: text, mentions: [wjid] } : { text, mentions: [wjid] };
      await sock.sendMessage(jid, payload).catch(e => console.error("REPORT SEND ERROR", e.message));
    }
  }

  // نبدأ الفترة الجاية من صفر لكل قروبات البوت ده
  for (const k of Object.keys(gp)) if (k.startsWith(`${bn}|`)) delete gp[k];
}

async function announcePrices(sock) {
  const groups = await groupsOf(sock);
  const text = `🛒 *تحديث أسعار المتجر*\n${LINE}\nالأسعار اتغيرت الصبح! اكتب .متجر عشان تشوف الجديد 🛍️`;
  for (const jid of groups) {
    await sock.sendMessage(jid, { text }).catch(e => console.error("PRICE SEND ERROR", e.message));
  }
}

async function tick(getSocks) {
  const db = global.db;
  if (!db) return;
  const now = new Date();
  const kp = khartoumParts(now);
  const st = (db.scheduler ||= {});
  const socks = getSocks();
  for (const sock of socks) { try { require("./guild").attach(sock); } catch (e) { console.error("GUILD ATTACH", e.message); } }

  // 3:00 الصبح: مرة في اليوم (نافذة 10 دقايق عشان لو السيرفر كان نايم)
  if (kp.hour === 3 && kp.minute <= 10 && st.priceDay !== kp.day) {
    st.priceDay = kp.day;
    if (global.ricoShopRefresh) global.ricoShopRefresh();
    if (global.saveDB) global.saveDB();
    for (const sock of socks) await announcePrices(sock).catch(e => console.error("PRICE ERROR", e.message));
  }

  // كل 12 ساعة
  if (!st.lastReport) {
    st.lastReport = now.getTime();
    if (global.saveDB) global.saveDB();
  } else if (now.getTime() - st.lastReport >= REPORT_MS) {
    st.lastReport = now.getTime();
    if (global.saveDB) global.saveDB();
    for (const sock of socks) await reportFor(sock).catch(e => console.error("REPORT ERROR", e.message));
    if (global.saveDB) global.saveDB();
  }
}

let started = false;
function start(getSocks) {
  if (started) return;
  started = true;
  setInterval(() => {
    tick(getSocks).catch(e => console.error("SCHEDULER ERROR", e.message));
  }, 60 * 1000);
}

module.exports = { start, khartoumParts };
