const { note } = require("../../lib/style");
// plugins/stickers/index.js — تحويل الصورة لستيكر، والستيكر لصورة
//   .تحويل الصورة الى ستيكر     (على صورة، أو رد على صورة)
//   .تحويل الاستيكر الى صورة    (رد على ستيكر)
//   .استيكر صوت عادي            (رد على رسالة صوتية، يرجعها كرسالة صوتية)
// بيحتاج sharp (موجودة في package.json).

const baileys = require("@whiskeysockets/baileys");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const FFMPEG = (() => { try { return require("ffmpeg-static"); } catch { return null; } })();
const tmpPath = name => path.join(os.tmpdir(), `rico-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${name}`);
const runFfmpeg = args => new Promise((resolve, reject) =>
  execFile(FFMPEG, ["-y", "-loglevel", "error", ...args], { timeout: 120000 }, err => (err ? reject(err) : resolve())));


const norm = s => String(s || "").replace(/^[.!\/#]/, "").trim().replace(/\s+/g, " ")
  .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");

// الرسالة اللي فيها الميديا: نفسها، أو الرسالة اللي اتردّ عليها
function mediaTarget(ctx) {
  const ci = ctx.msg.message?.extendedTextMessage?.contextInfo
    || ctx.msg.message?.imageMessage?.contextInfo
    || ctx.msg.message?.stickerMessage?.contextInfo;
  const quoted = ci?.quotedMessage;
  if (quoted) {
    return { key: { remoteJid: ctx.jid, id: ci.stanzaId, participant: ci.participant, fromMe: false }, message: quoted };
  }
  return { key: ctx.msg.key, message: ctx.msg.message };
}

async function download(ctx, target) {
  return baileys.downloadMediaMessage(target, "buffer", {}, {
    logger: ctx.sock.logger,
    reuploadRequest: ctx.sock.updateMediaMessage
  });
}

function sharpOrNull() {
  try { return require("sharp"); } catch { return null; }
}

// ===== .حزمة: ستيكرات متحركة من GIPHY (بيحتاج GIPHY_API_KEY في Render) =====
const GIPHY_KEY = process.env.GIPHY_API_KEY || "";
const PACK_SIZE = 30;
const MAX_STICKER_BYTES = 500 * 1024; // حد واتساب للستيكر المتحرك
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function giphySearch(kind, params) {
  const u = new URL(`https://api.giphy.com/v1/stickers/${kind}`);
  u.searchParams.set("api_key", GIPHY_KEY);
  u.searchParams.set("limit", String(PACK_SIZE));
  u.searchParams.set("rating", "pg-13");
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const res = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`giphy ${kind} HTTP ${res.status}`);
  const json = await res.json();
  return (json.data || [])
    .map(g => g.images?.original?.url || g.images?.fixed_width?.url)
    .filter(Boolean);
}

async function fetchGif(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`gif HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// يحول الـ GIF لستيكر 512×512 شفاف. لو الملف كبير بيرجع أول فريم بس
async function toSticker(sharp, buf) {
  const make = (opts, webpOpts) =>
    sharp(buf, opts)
      .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp(webpOpts)
      .toBuffer();
  let out = await make({ animated: true, limitInputPixels: false }, { quality: 50, effort: 4 });
  if (out.length > MAX_STICKER_BYTES) out = await make({ pages: 1 }, { quality: 60 });
  return out;
}

module.exports = [
  {
    name: "sticker-pack",
    category: "stickers",
    commands: ["حزمة"],
    match: text => /^[.!\/#]?\s*حزم[ةه](?:\s+.+)?$/.test(String(text || "").trim()),
    run: async ctx => {
      if (!GIPHY_KEY) return ctx.reply(note("تنبيه", "الحزم محتاجة GIPHY_API_KEY في إعدادات Render."));
      const sharp = sharpOrNull();
      if (!sharp) return ctx.reply(note("تنبيه", "الحزم محتاجة مكتبة sharp، ضيفها في package.json."));

      const name = String((ctx.args || []).join(" ")).trim().slice(0, 50);
      await ctx.reply(name ? `جاري جلب حزمة ${name}...` : "جاري جلب حزمة عشوائية...");

      let urls = [];
      let random = !name;
      if (name) {
        try { urls = await giphySearch("search", { q: name }); }
        catch (e) { console.error("PACK SEARCH ERROR", e.message); }
      }
      if (!urls.length) {
        // ما لقينا بالاسم، أو ما في اسم: نجيب ستيكرات رايجة ونخلطها
        random = true;
        try { urls = await giphySearch("trending", {}); }
        catch (e) { console.error("PACK TRENDING ERROR", e.message); }
        urls = urls.sort(() => Math.random() - 0.5);
      }
      if (!urls.length) return ctx.reply(note("تنبيه", "تعذر جلب الحزمة الآن، جرب بعد شوية 🙏"));

      const list = urls.slice(0, PACK_SIZE);
      let sent = 0;
      for (const url of list) {
        try {
          const webp = await toSticker(sharp, await fetchGif(url));
          await ctx.sock.sendMessage(ctx.jid, { sticker: webp }, { quoted: ctx.msg });
          sent++;
          await sleep(1000);
        } catch (e) {
          console.error("PACK ITEM ERROR", e.message);
        }
      }
      if (!sent) return ctx.reply(note("تنبيه", "ما قدرت أجيب ستيكرات الحزمة، جرب تاني بعد شوية 🙏"));
      const head = random ? "حزمة عشوائية" : `حزمة ${name}`;
      return ctx.reply(`╭━━ ${head} ✅ ━━╮\n\n➤ ${sent}/${list.length}\n\n╰─⟡ 𝐑𝐈𝐂𝐎 𝐁𝐎𝐓 ⟡─╯`);
    }
  },
  {
    name: "sticker-auto",
    category: "stickers",
    hidden: true,
    commands: ["تحويل"],
    run: async ctx => {
      const t = mediaTarget(ctx);
      const cmd = t.message?.imageMessage
        ? "تحويل الصورة الى ستيكر"
        : t.message?.stickerMessage ? "تحويل الاستيكر الى صورة" : null;
      if (!cmd) return ctx.reply(note("تنبيه", "رد على صورة أو ستيكر بالأمر ده."));
      const p = module.exports.find(x => x.commands?.includes(cmd));
      return p.run({ ...ctx, text: cmd, args: [] });
    }
  },
  {
    name: "sticker-make",
    category: "stickers",
    commands: ["تحويل الصورة الى ستيكر"],
    match: text => norm(text) === "تحويل الصوره الى ستيكر",
    run: async ctx => {
      const sharp = sharpOrNull();
      if (!sharp) return ctx.reply(note("تنبيه", "تحويل الستيكرات محتاج مكتبة sharp، ضيفها في package.json."));
      const t = mediaTarget(ctx);
      if (!t.message?.imageMessage) return ctx.reply(note("تنبيه", "ابعت صورة مع الأمر، أو رد على صورة بيه."));
      try {
        const buf = await download(ctx, t);
        const webp = await sharp(buf)
          .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .webp()
          .toBuffer();
        return ctx.sock.sendMessage(ctx.jid, { sticker: webp }, { quoted: ctx.msg });
      } catch (e) {
        console.error("STICKER MAKE ERROR", e.message);
        return ctx.reply(note("تنبيه", "ما قدرت أحول الصورة، جرب صورة تانية."));
      }
    }
  },
  {
    name: "sticker-to-image",
    category: "stickers",
    commands: ["تحويل الاستيكر الى صورة", "ملصق_صورة", "صورة_ملصق"],
    match: text => ["تحويل الاستيكر الى صوره", "ملصق_صوره", "صوره_ملصق"].includes(norm(text)),
    run: async ctx => {
      const sharp = sharpOrNull();
      if (!sharp) return ctx.reply(note("تنبيه", "تحويل الستيكرات محتاج مكتبة sharp، ضيفها في package.json."));
      const t = mediaTarget(ctx);
      if (!t.message?.stickerMessage) return ctx.reply(note("تنبيه", "رد على ستيكر بالأمر ده."));
      try {
        const buf = await download(ctx, t);
        const png = await sharp(buf).png().toBuffer();
        return ctx.sock.sendMessage(ctx.jid, { image: png, caption: "> ⦂ RICO BOT ╷" }, { quoted: ctx.msg });
      } catch (e) {
        console.error("STICKER TO IMAGE ERROR", e.message);
        return ctx.reply(note("تنبيه", "ما قدرت أحول الستيكر، جرب ستيكر تاني."));
      }
    }
  },
  {
    // .استيكر صوت: تعليمة فقط
    name: "sticker-voice-hint",
    category: "stickers",
    commands: ["استيكر صوت"],
    match: text => /^[.!\/#]?\s*استيكر\s+صوت\s*$/.test(String(text || "").trim()),
    run: async ctx => ctx.reply(note("تنبيه", "اعمل ريبلاي للفيديو واكتب .استيكر صوت عادي")),
  },
  {
    // .استيكر صوت عادي: رد على رسالة صوتية، ويرجعها كرسالة صوتية (PTT)
    name: "sticker-voice",
    category: "stickers",
    commands: ["استيكر صوت عادي"],
    match: text => /^[.!\/#]?\s*استيكر\s+صوت\s+عادي\s*$/.test(String(text || "").trim()),
    run: async ctx => {
      const t = mediaTarget(ctx);
      const v = t.message?.videoMessage;
      const a = t.message?.audioMessage;
      if (!v && !a) return ctx.reply(note("تنبيه", "رد على فيديو واكتب .استيكر صوت عادي"));
      if (a) {
        const buf = await download(ctx, t);
        return ctx.sock.sendMessage(ctx.jid, { audio: buf, mimetype: a.mimetype || "audio/ogg; codecs=opus", ptt: true }, { quoted: ctx.msg });
      }
      // فيديو: نسحب الصوت منو ونرجعو كرسالة صوتية
      if (!FFMPEG) return ctx.reply(note("تنبيه", "ما قدرت أحول الفيديو، ffmpeg مش متركب على السيرفر."));
      const buf = await download(ctx, t);
      const inp = tmpPath("in.mp4"), out = tmpPath("out.ogg");
      try {
        fs.writeFileSync(inp, buf);
        await runFfmpeg(["-i", inp, "-vn", "-c:a", "libopus", "-b:a", "64k", "-ac", "1", "-ar", "48000", out]);
        const audio = fs.readFileSync(out);
        await ctx.sock.sendMessage(ctx.jid, { audio, mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: ctx.msg });
      } finally {
        for (const f of [inp, out]) { try { fs.unlinkSync(f); } catch {} }
      }
    }
  },
  {
    // .استيكر_فيديو: رد على رسالة صوتية (ستيكر صوت)، ويرجعها كفيديو
    name: "sticker-to-video",
    category: "stickers",
    commands: ["استيكر_فيديو"],
    match: text => /^[.!\/#]?\s*استيكر[_ ]فيديو\s*$/.test(String(text || "").trim()),
    run: async ctx => {
      const t = mediaTarget(ctx);
      const a = t.message?.audioMessage;
      if (!a) return ctx.reply(note("تنبيه", "رد على ستيكر الصوت واكتب .استيكر_فيديو"));
      if (!FFMPEG) return ctx.reply(note("تنبيه", "ما قدرت أحول الصوت، ffmpeg مش متركب على السيرفر."));
      const buf = await download(ctx, t);
      const inp = tmpPath("in.ogg"), out = tmpPath("out.mp4");
      try {
        fs.writeFileSync(inp, buf);
        await runFfmpeg(["-f", "lavfi", "-i", "color=c=black:s=512x512:r=15", "-i", inp, "-shortest",
          "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", out]);
        const video = fs.readFileSync(out);
        await ctx.sock.sendMessage(ctx.jid, { video }, { quoted: ctx.msg });
      } finally {
        for (const f of [inp, out]) { try { fs.unlinkSync(f); } catch {} }
      }
    }
  }
];
