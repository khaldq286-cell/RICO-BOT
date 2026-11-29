// plugins/decor.js — أدوات النصوص: زخرفة بأشكال مختلفة، وعكس، وقلب، وحروف كبيرة وصغيرة، وعد

const range = (src, dst, n) => Array.from({ length: n }, (_, i) => [String.fromCodePoint(src + i), String.fromCodePoint(dst + i)]);
const mapFrom = (pairs) => new Map(pairs);

// خرائط الزخرفة: كل نمط له حروفه (أ-ي/إنجليزي/أرقام)
const STYLES = [
  { name: "عريض", map: mapFrom([...range(0x41, 0x1d400, 26), ...range(0x61, 0x1d41a, 26), ...range(0x30, 0x1d7ce, 10)]) },
  { name: "مائل", map: mapFrom([...range(0x41, 0x1d434, 26), ...range(0x61, 0x1d44e, 26)]) },
  { name: "مائل عريض", map: mapFrom([...range(0x41, 0x1d468, 26), ...range(0x61, 0x1d482, 26)]) },
  { name: "خط يد", map: mapFrom([...range(0x41, 0x1d4d0, 26), ...range(0x61, 0x1d4ea, 26)]) },
  { name: "ثابت", map: mapFrom([...range(0x41, 0x1d670, 26), ...range(0x61, 0x1d68a, 26), ...range(0x30, 0x1d7f6, 10)]) },
  { name: "عريض ساندس", map: mapFrom([...range(0x41, 0x1d5d4, 26), ...range(0x61, 0x1d5ee, 26), ...range(0x30, 0x1d7ec, 10)]) },
  { name: "عرض كامل", map: mapFrom([...range(0x41, 0xff21, 26), ...range(0x61, 0xff41, 26), ...range(0x30, 0xff10, 10)]) },
  { name: "دائري", map: mapFrom([...range(0x41, 0x24b6, 26), ...range(0x61, 0x24d0, 26)]) },
  { name: "مربع", map: mapFrom([...range(0x41, 0x1f130, 26), ...range(0x61, 0x1f150, 26)]) },
  { name: "حروف صغيرة مزخرفة", map: mapFrom([..."abcdefghijklmnopqrstuvwxyz".split("").map((c, i) => [c, "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘqʀꜱᴛᴜᴠᴡxʏᴢ"[i]])]) }
];

// قلب النص (مقلوب رأساً على عقب)
const FLIP = mapFrom([
  ["a", "ɐ"], ["b", "q"], ["c", "ɔ"], ["d", "p"], ["e", "ǝ"], ["f", "ɟ"], ["g", "ƃ"], ["h", "ɥ"],
  ["i", "ı"], ["j", "ɾ"], ["k", "ʞ"], ["l", "l"], ["m", "ɯ"], ["n", "u"], ["o", "o"], ["p", "d"],
  ["q", "b"], ["r", "ɹ"], ["s", "s"], ["t", "ʇ"], ["u", "n"], ["v", "ʌ"], ["w", "ʍ"], ["x", "x"],
  ["y", "ʎ"], ["z", "z"], ["?", "¿"], ["!", "¡"], [".", "˙"], [",", "'"]
]);

const need = ctx => {
  const t = ctx.args.join(" ").trim();
  return t || null;
};
const EMPTY = "اكتب النص بعد الأمر، مثال: .زخرف رico";

module.exports = [
  {
    name: "decor-styles",
    category: "tools",
    commands: ["زخرف", "زخرفة"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      const lines = STYLES.map((s, i) => `> ${i + 1}. ${[...t].map(c => s.map.get(c) || c).join("")}`);
      return ctx.reply(`*⪩ الزخرفة ↯ •*\n── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──\n\n${lines.join("\n")}\n\n── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──\n> ⦂ RICO BOT ╷`);
    }
  },
  {
    name: "decor-mono",
    category: "tools",
    commands: ["خط"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      const s = STYLES[4];
      return ctx.reply([...t].map(c => s.map.get(c) || c).join(""));
    }
  },
  {
    name: "text-copy",
    category: "tools",
    commands: ["نسخ"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      return ctx.reply("```" + t + "```");
    }
  },
  {
    name: "text-reverse",
    category: "tools",
    commands: ["عكس"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      return ctx.reply([...t].reverse().join(""));
    }
  },
  {
    name: "text-flip",
    category: "tools",
    commands: ["قلب النص"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      return ctx.reply([...t.toLowerCase()].reverse().map(c => FLIP.get(c) || c).join(""));
    }
  },
  {
    name: "text-upper",
    category: "tools",
    commands: ["حروف كبيرة"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      return ctx.reply(t.toUpperCase());
    }
  },
  {
    name: "text-lower",
    category: "tools",
    commands: ["حروف صغيرة"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      return ctx.reply(t.toLowerCase());
    }
  },
  {
    name: "text-count-words",
    category: "tools",
    commands: ["عد الكلمات"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      return ctx.reply(`عدد الكلمات: ${t.split(/\s+/).filter(Boolean).length}`);
    }
  },
  {
    name: "text-count-chars",
    category: "tools",
    commands: ["عد الحروف"],
    run: async ctx => {
      const t = need(ctx);
      if (!t) return ctx.reply(EMPTY);
      return ctx.reply(`عدد الحروف: ${[...t.replace(/\s/g, "")].length}`);
    }
  }
];
