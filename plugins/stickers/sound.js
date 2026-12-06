// plugins/stickers/sound.js — ستيكر صوتي
//   .ستيكر_صوت            ← ريبلاي على فيديو (لحد 30 ثانية) → ستيكر متحرك بصوت (أول 10 ثواني)
//   .ستيكر_تحويل_الصوت    ← ريبلاي على ستيكر → البوت يطلب مقطع صوتي، وبعدين ابعت الصوت → نفس الستيكر بالصوت الجديد
//
// الإرسال بالصوت بيحتاج lib/nativeSoundSend.js (من مشروع Jalalkhan96/sound-sticker-whatsapp).
// لو الملف مش موجود، البوت بيبعت الستيكر من غير صوت وبيقول السبب.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const baileys = require("@whiskeysockets/baileys");

let FFMPEG = "ffmpeg";
try { FFMPEG = require("ffmpeg-static") || "ffmpeg"; } catch (e) { /* نستعمل ffmpeg من النظام */ }

let nativeSend = null;
try {
  nativeSend = require("../../lib/nativeSoundSend").sendNativeSoundSticker;
} catch (e) {
  console.error("NATIVE SOUND MISSING", e.message);
}

const MAX_SEC = 10;                 // الستيكر الصوتي بيتحمل 10 ثواني
const MAX_VIDEO_SEC = 30;           // الفيديو المسموح
const STICKER_MAX = 500 * 1024;     // حد واتساب للستيكر
const PENDING_MS = 2 * 60 * 1000;   // مدة انتظار المقطع الصوتي
const RE_VID = /^[.!\/#]?\s*ستيكر[_ ]صوت\s*$/;
const RE_CHANGE = /^[.!\/#]?\s*ستيكر[_ ]تحويل[_ ]الصوت\s*$/;

const pending = new Map(); // jid|sender -> { webp, at }

function unwrap(msg) {
  return msg?.viewOnceMessage?.message
    || msg?.viewOnceMessageV2?.message
    || msg?.viewOnceMessageV2Extension?.message
    || msg
    || {};
}

function tmpFile(name) {
  return path.join(os.tmpdir(), `rico-snd-${Date.now()}-${Math.random().toString(36).slice(2)}-${name}`);
}

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ["-loglevel", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", d => { err += d; });
    p.on("error", reject);
    p.on("close", code => (code === 0 ? resolve() : reject(new Error(err.slice(-300) || `ffmpeg ${code}`))));
  });
}

// ينزل الميديا من رسالة (الرسالة المقتبسة أو الرسالة الحالية)
async function download(ctx, keyInfo, message) {
  return baileys.downloadMediaMessage(
    { key: keyInfo, message },
    "buffer",
    {},
    { logger: ctx.sock.logger, reuploadRequest: ctx.sock.updateMediaMessage }
  );
}

// فيديو → ستيكر WebP متحرك (512×512، أول 10 ثواني)، ولو كبير بنقلل الجودة
async function videoToWebp(buf) {
  const inp = tmpFile("in.mp4");
  const out = tmpFile("out.webp");
  fs.writeFileSync(inp, buf);
  try {
    const vf = "fps=15,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";
    for (const q of ["60", "40", "25"]) {
      await ffmpeg(["-i", inp, "-t", String(MAX_SEC), "-an", "-vf", vf, "-loop", "0", "-c:v", "libwebp", "-q:v", q, out]);
      const webp = fs.readFileSync(out);
      if (webp.length <= STICKER_MAX) return webp;
    }
    throw new Error("الستيكر كبير أكتر من الحد");
  } finally {
    for (const f of [inp, out]) fs.rm(f, { force: true }, () => {});
  }
}

// أي ملف صوتي → Ogg/Opus (الصيغة اللي واتساب بيقبلها للصوت)
async function audioToOgg(buf) {
  const inp = tmpFile("in.bin");
  const out = tmpFile("out.ogg");
  fs.writeFileSync(inp, buf);
  try {
    await ffmpeg(["-i", inp, "-t", String(MAX_SEC), "-vn", "-c:a", "libopus", "-b:a", "32k", "-ac", "1", "-ar", "48000", "-f", "ogg", out]);
    return fs.readFileSync(out);
  } finally {
    for (const f of [inp, out]) fs.rm(f, { force: true }, () => {});
  }
}

async function sendWithSound(ctx, webp, ogg) {
  if (nativeSend) {
    return nativeSend(ctx.sock, ctx.jid, webp, ogg, { quoted: ctx.msg });
  }
  await ctx.sock.sendMessage(ctx.jid, { sticker: webp }, { quoted: ctx.msg });
  return ctx.reply("🔇 الستيكر اتبعت من غير صوت، لأن ملف `lib/nativeSoundSend.js` مش موجود في السيرفر.");
}

module.exports = [
  {
    name: "sound-sticker",
    category: "stickers",
    commands: ["ستيكر صوت", "ستيكر تحويل الصوت"],
    match: (text, ctx) => {
      const t = String(text || "").trim();
      if (RE_VID.test(t) || RE_CHANGE.test(t)) return true;
      // الخطوة التانية: مقطع صوتي بعد أمر تحويل الصوت
      const key = `${ctx.jid}|${ctx.sender}`;
      const p = pending.get(key);
      return !!(p && Date.now() - p.at < PENDING_MS && ctx.msg?.message?.audioMessage);
    },
    run: async ctx => {
      const t = String(ctx.text || "").trim();
      const key = `${ctx.jid}|${ctx.sender}`;
      const ci = ctx.msg.message?.extendedTextMessage?.contextInfo || {};
      const quoted = ci.quotedMessage ? unwrap(ci.quotedMessage) : null;

      try {
        // 1) .ستيكر_صوت ← ريبلاي على فيديو
        if (RE_VID.test(t)) {
          const video = quoted?.videoMessage;
          if (!video) return ctx.reply("🎬 اعمل ريبلاي على فيديو قصير واكتب .ستيكر_صوت");
          if ((video.seconds || 0) > MAX_VIDEO_SEC) return ctx.reply(`⏱️ الفيديو أطول من ${MAX_VIDEO_SEC} ثانية.`);
          await ctx.reply("⏳ جاري التحميل...");
          const info = { stanzaId: ci.stanzaId, participant: ci.participant, remoteJid: ctx.jid, fromMe: false, id: ci.stanzaId };
          const vBuf = await download(ctx, info, { videoMessage: video });
          const webp = await videoToWebp(vBuf);
          const ogg = await audioToOgg(vBuf);
          return void await sendWithSound(ctx, webp, ogg);
        }

        // 2) .ستيكر_تحويل_الصوت ← ريبلاي على ستيكر، وبعدين نستنى الصوت
        if (RE_CHANGE.test(t)) {
          const sticker = quoted?.stickerMessage;
          if (!sticker) return ctx.reply("🎵 اعمل ريبلاي على الستيكر اللي تبي تغير صوتو واكتب .ستيكر_تحويل_الصوت");
          const info = { stanzaId: ci.stanzaId, participant: ci.participant, remoteJid: ctx.jid, fromMe: false, id: ci.stanzaId };
          const webp = await download(ctx, info, { stickerMessage: sticker });
          pending.set(key, { webp, at: Date.now() });
          return ctx.reply("🎧 ابعت الحين المقطع الصوتي اللي تبيه (في نفس الشات).");
        }

        // 3) المقطع الصوتي بعد الأمر
        const p = pending.get(key);
        if (p && ctx.msg.message?.audioMessage) {
          pending.delete(key);
          await ctx.reply("⏳ جاري التحميل...");
          const aBuf = await download(ctx, ctx.msg.key, { audioMessage: ctx.msg.message.audioMessage });
          const ogg = await audioToOgg(aBuf);
          return void await sendWithSound(ctx, p.webp, ogg);
        }
      } catch (e) {
        console.error("SOUND STICKER ERROR", e.message);
        pending.delete(key);
        return ctx.reply("❌ ما قدرت أعمل الستيكر الصوتي: " + e.message.slice(0, 120));
      }
    }
  }
];
