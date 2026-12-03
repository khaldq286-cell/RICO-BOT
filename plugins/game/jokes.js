// .نكتة: نكت من data/jokes.json. ما بتتكرر في نفس الشات لحد ما تخلص كل النكت
const { box } = require("../../lib/style");
const JOKES = require("./data/jokes.json");

const used = new Map(); // الشات -> النكت اللي اتقالت

function pick(chat) {
  let seen = used.get(chat);
  if (!seen || seen.size >= JOKES.length) {
    seen = new Set();
    used.set(chat, seen);
  }
  let i;
  do {
    i = Math.floor(Math.random() * JOKES.length);
  } while (seen.has(i));
  seen.add(i);
  return JOKES[i];
}

module.exports = {
  name: "jokes",
  category: "games",
  commands: ["نكتة", "نكته"],
  run: async ctx => ctx.reply(box("نكتة 😂", pick(ctx.jid))),
};
