// plugins/edit/youtube.js — يوتيوب (اختياري، fallback)
// يشتغل بس لو نصبت المكتبتين: npm i yt-search @distube/ytdl-core
// يوتيوب بيحظر سيرفرات الاستضافة كتير، فممكن ما يشتغل حتى مع المكتبات.
// المزود بيرجع قائمة: [{ yt, title }] والتحميل بيتم وقت الإرسال.

const { MAX_DURATION } = require("./common");

const MAX_YT_BYTES = 16 * 1024 * 1024; // أقصى حجم فيديو
const YT_TIMEOUT_MS = 45 * 1000;

let yts = null;
let ytdl = null;
try {
  yts = require("yt-search");
  ytdl = require("@distube/ytdl-core");
} catch {
  // اختياري: من غير المكتبات المزود بيرجع قائمة فاضية
}

module.exports = {
  id: "youtube",
  label: "يوتيوب",
  fallback: true, // بيشتغل بس لو المصادر التانية ما جابت نتائج كفاية

  async search(queries) {
    if (!yts) return [];
    const r = await yts(`${queries[0]} shorts`);
    return (r.videos || [])
      .filter(v => v.seconds && v.seconds <= MAX_DURATION)
      .slice(0, 8)
      .map(v => ({ yt: v.url, title: String(v.title || "").trim() }));
  },

  async download(url) {
    const stream = ytdl(url, { filter: "audioandvideo", quality: "lowest" });
    const chunks = [];
    let size = 0;
    const timer = setTimeout(() => stream.destroy(new Error("yt timeout")), YT_TIMEOUT_MS);
    try {
      for await (const c of stream) {
        size += c.length;
        if (size > MAX_YT_BYTES) {
          stream.destroy();
          throw new Error("video too big");
        }
        chunks.push(c);
      }
    } finally {
      clearTimeout(timer);
    }
    return Buffer.concat(chunks);
  }
};
