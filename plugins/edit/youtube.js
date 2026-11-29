// plugins/edit/youtube.js — يوتيوب (احتياطي) عبر youtubei.js
// المزود بيرجع قائمة: [{ yt: id, title }] والتحميل بيتم وقت الإرسال.
// ملاحظة: الكود ده ما اتجربش على السيرفر لسه، فلو فشل اللوج بيوضح السبب.

const { MAX_DURATION } = require("./common");

const MAX_YT_BYTES = 16 * 1024 * 1024; // أقصى حجم فيديو
const YT_TIMEOUT_MS = 60 * 1000;

let clientPromise = null;
function client() {
  if (!clientPromise) {
    clientPromise = (async () => {
      const mod = await import("youtubei.js");
      return mod.Innertube.create();
    })().catch(e => {
      clientPromise = null; // نحاول تاني في المرة الجاية
      throw e;
    });
  }
  return clientPromise;
}

module.exports = {
  id: "youtube",
  label: "يوتيوب",
  fallback: true, // بيشتغل بس لو المصادر التانية ما جابت نتائج كفاية

  async search(queries) {
    const yt = await client();
    const r = await yt.search(`${queries[0]} shorts`, { type: "video" });
    return (r.videos || [])
      .filter(v => v.duration && v.duration.seconds && v.duration.seconds <= MAX_DURATION)
      .slice(0, 8)
      .map(v => ({ yt: v.id, title: String(v.title?.text || v.title || "").trim() }));
  },

  async download(id) {
    const yt = await client();
    const stream = await yt.download(id, { type: "video+audio", quality: "360p", format: "mp4" });
    const reader = stream.getReader();
    const chunks = [];
    let size = 0;
    const timer = setTimeout(() => reader.cancel("timeout").catch(() => {}), YT_TIMEOUT_MS);
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > MAX_YT_BYTES) {
          await reader.cancel("too big").catch(() => {});
          throw new Error("video too big");
        }
        chunks.push(Buffer.from(value));
      }
    } finally {
      clearTimeout(timer);
    }
    return Buffer.concat(chunks);
  }
};
