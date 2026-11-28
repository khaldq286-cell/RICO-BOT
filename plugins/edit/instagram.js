// plugins/edit/instagram.js — إنستغرام وأي تطبيق تاني عن طريق مزود API (يحتاج مفتاح)
//   EDIT_IG_API_URL = رابط البحث عند المزود
//   EDIT_IG_API_KEY = المفتاح
// البوت بيرسل ?query=الاسم وبيقرا أي روابط فيديو في الرد، فالمزود لازم يرجع JSON فيهو فيديوهات.
// إنستغرام ما عندو بحث عام مجاني بدون تسجيل دخول، فلازم مزود خارجي.
// لو المتغيرات فاضية: المزود بيرجع قائمة فاضية وما بيعمل حاجة.
// المزود بيرجع قائمة: [{ url, title }]

const { TIMEOUT_MS, readJson } = require("./common");

const IG_API_URL = process.env.EDIT_IG_API_URL || "";
const IG_API_KEY = process.env.EDIT_IG_API_KEY || "";

// بنمشي على كل الرد ونجمع أي كائن فيهو رابط فيديو (.mp4 أو حقل video_url)
function collectVideos(node, out, depth = 0) {
  if (!node || typeof node !== "object" || depth > 8 || out.length > 60) return;
  if (Array.isArray(node)) {
    for (const x of node) collectVideos(x, out, depth + 1);
    return;
  }

  let url = null;
  for (const k of ["video_url", "videoUrl", "play", "download_url", "url", "src", "mp4"]) {
    const v = node[k];
    if (typeof v !== "string" || !/^https?:\/\//i.test(v)) continue;
    const looksVideo = /\.mp4(\?|$)/i.test(v) || /video/i.test(k) || k === "play";
    if (looksVideo) {
      url = v;
      break;
    }
  }

  if (url) {
    const cap = typeof node.caption === "string" ? node.caption : node.caption?.text;
    const title = String(node.title || cap || node.text || "").trim().slice(0, 80);
    out.push({ url, title });
  }

  for (const v of Object.values(node)) {
    if (v && typeof v === "object") collectVideos(v, out, depth + 1);
  }
}

module.exports = {
  id: "instagram",
  label: "إنستغرام",

  async search(queries) {
    if (!IG_API_URL || !IG_API_KEY) return [];

    const u = new URL(IG_API_URL);
    u.searchParams.set("query", queries[0]);

    const res = await fetch(u, {
      headers: {
        accept: "application/json",
        "x-rapidapi-key": IG_API_KEY,   // لو المزود RapidAPI
        "x-rapidapi-host": u.host
      },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });

    const data = await readJson(res, "instagram");
    if (!res.ok) throw new Error(`instagram HTTP ${res.status}: ${data?.message || data?.msg || ""}`);

    const out = [];
    collectVideos(data, out);
    return out.slice(0, 30);
  }
};
