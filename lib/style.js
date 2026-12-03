// lib/style.js — شكل موحّد لرسايل البوت (عنوان مزخرف + خانات + فوتر)
const TOP = "˚.𖦹 ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🪷˼‏ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ 𖦹.˚";
const FOOT = "♢ •┆˹🪸╵ 𝑴𝑨𝑫𝑬 𝑩𝒀 𝑹𝑶𝑫𝒀 ╷⇊˼";

// خانة: عنوان + أيقونة + قيمة
const field = (label, icon, value) => `🝮 ${label} ˼${icon}˹ ⇣\n•「 ${value} 」•`;

// كارت كامل: عنوان، خطوط زخرفة، الخانات، فوتر
const card = (head, fields) =>
  [`〘 ${head} 〙`, TOP, ...fields, TOP, FOOT].join("\n\n");

module.exports = { card, field, TOP, FOOT };

// صندوق بعنوان ومحتوى حر (للقوائم الطويلة)
const box = (head, body) => [`〘 ${head} 〙`, TOP, body, TOP, FOOT].join("\n\n");
// تنبيه قصير بنفس الشكل
const note = (head, text) => card(head, [field("الرسالة", "💬", text)]);
module.exports.box = box;
module.exports.note = note;
