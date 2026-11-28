// plugins/edit/tiktok.js — مزود تيك توك (عن طريق tikwm، مجاني ومافي مفتاح)
// لو وقفت أو حظرت السيرفر: غيّر EDIT_API_URL.
// المزود بيرجع قائمة: [{ url, title }]

const { WANTED, MAX_DURATION, TIMEOUT_MS, sleep, readJson } = require("./common");

const API_URL = process.env.EDIT_API_URL || "https://www.tikwm.com/api/feed/search";
const API_ORIGIN = new URL(API_URL).origin;

// بعض الخدمات بتحظر الطلبات اللي ما فيها هيدرز متصفح
const HEADERS = {
  "user-agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
  accept: "application/json, text/plain, */*",
  origin: API_ORIGIN,
  referer: API_ORIGIN + "/"
};

const absUrl = u => (/^https?:\/\//i.test(u) ? u : API_ORIGIN + (u.startsWith("/") ? "" : "/") + u);

const toList = videos =>
  videos
    .filter(v => v && v.play && (!v.duration || v.duration <= MAX_DURATION))
    .map(v => ({ url: absUrl(v.play), title: String(v.title || "").trim() }));

async function callApi(query, method) {
  const params = new URLSearchParams({ keywords: query, count: "20", cursor: "0", hd: "1" });
  const isPost = method === "POST";

  const res = await fetch(isPost ? API_URL : `${API_URL}?${params}`, {
    method,
    headers: isPost
      ? { ...HEADERS, "content-type": "application/x-www-form-urlencoded; charset=UTF-8" }
      : HEADERS,
    body: isPost ? params : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });

  const data = await readJson(res, method);
  if (!res.ok) throw new Error(`${method} HTTP ${res.status}: ${data?.msg || ""}`);
  return data;
}

// بنجرب POST وبعدين GET، وبنعيد المحاولة لو الخدمة قالت "حد الطلبات"
async function searchOne(query) {
  let lastErr = new Error("no response");

  for (const method of ["POST", "GET"]) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const data = await callApi(query, method);
        const videos = data?.data?.videos;
        if (Array.isArray(videos)) return toList(videos);

        const msg = String(data?.msg || "");
        lastErr = new Error(`${method} API code ${data?.code}: ${msg || "no videos field"}`);
        if (/limit/i.test(msg)) {
          await sleep(1500);
          continue;
        }
        break; // رد غير متوقع: نجرب الطريقة التانية
      } catch (e) {
        lastErr = e;
        break;
      }
    }
  }
  throw lastErr;
}

module.exports = {
  id: "tiktok",
  label: "تيك توك",

  // queries: قائمة صيغ البحث (بنجرب لحد ما نجمع نتائج كفاية)
  async search(queries) {
    const found = [];
    let lastErr = null;
    for (const q of queries) {
      try {
        found.push(...(await searchOne(q)));
      } catch (e) {
        lastErr = e;
      }
      if (found.length >= WANTED * 2) break;
      await sleep(1100); // الخدمة بتسمح بطلب في الثانية
    }
    if (!found.length && lastErr) throw lastErr;
    return found;
  }
};
