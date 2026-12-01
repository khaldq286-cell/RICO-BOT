// plugins/stickers/index.js — تحويل الصورة لستيكر، والستيكر لصورة
//   .تحويل الصورة الى ستيكر     (على صورة، أو رد على صورة)
//   .تحويل الاستيكر الى صورة    (رد على ستيكر)
//   .استيكر صوت عادي            (رد على رسالة صوتية، يرجعها كرسالة صوتية)
// بيحتاج sharp (موجودة في package.json).

const baileys = require("@whiskeysockets/baileys");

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

module.exports = [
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
      if (!cmd) return ctx.reply("رد على صورة أو ستيكر بالأمر ده.");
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
      if (!sharp) return ctx.reply("تحويل الستيكرات محتاج مكتبة sharp، ضيفها في package.json.");
      const t = mediaTarget(ctx);
      if (!t.message?.imageMessage) return ctx.reply("ابعت صورة مع الأمر، أو رد على صورة بيه.");
      try {
        const buf = await download(ctx, t);
        const webp = await sharp(buf)
          .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .webp()
          .toBuffer();
        return ctx.sock.sendMessage(ctx.jid, { sticker: webp }, { quoted: ctx.msg });
      } catch (e) {
        console.error("STICKER MAKE ERROR", e.message);
        return ctx.reply("ما قدرت أحول الصورة، جرب صورة تانية.");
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
      if (!sharp) return ctx.reply("تحويل الستيكرات محتاج مكتبة sharp، ضيفها في package.json.");
      const t = mediaTarget(ctx);
      if (!t.message?.stickerMessage) return ctx.reply("رد على ستيكر بالأمر ده.");
      try {
        const buf = await download(ctx, t);
        const png = await sharp(buf).png().toBuffer();
        return ctx.sock.sendMessage(ctx.jid, { image: png, caption: "> ⦂ RICO BOT ╷" }, { quoted: ctx.msg });
      } catch (e) {
        console.error("STICKER TO IMAGE ERROR", e.message);
        return ctx.reply("ما قدرت أحول الستيكر، جرب ستيكر تاني.");
      }
    }
  },
  {
    // .استيكر صوت عادي: رد على رسالة صوتية، ويرجعها كرسالة صوتية (PTT)
    name: "sticker-voice",
    category: "stickers",
    commands: ["استيكر صوت عادي"],
    match: text => /^[.!\/#]?\s*استيكر\s+صوت\s+عادي\s*$/.test(String(text || "").trim()),
    run: async ctx => {
      const t = mediaTarget(ctx);
      const a = t.message?.audioMessage;
      if (!a) return ctx.reply("رد على رسالة صوتية واكتب .استيكر صوت عادي");
      const buf = await download(ctx, t);
      await ctx.sock.sendMessage(ctx.jid, { audio: buf, mimetype: a.mimetype || "audio/ogg; codecs=opus", ptt: true }, { quoted: ctx.msg });
    }
  }
];
