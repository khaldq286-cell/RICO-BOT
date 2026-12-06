// plugins/game/more.js — ألعاب قسم الألعاب اللي كانت ناقصة
// كل لعبة بتشتغل في الشات اللي بدأت فيهو، ولعبة واحدة بس في الشات في نفس الوقت.
// القواعد هنا تفسير بسيط للأسماء، ممكن تتعدل براحتك.

const LINE = "━━━━━━━━━━━━━━━";
const games = new Map(); // jid -> game

const pick = a => a[Math.floor(Math.random() * a.length)];
const rnd = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const numOf = j => String(j || "").split("@")[0].split(":")[0];
const jidOf = n => `${n}@s.whatsapp.net`;
const tagOf = n => `@${numOf(n)}`;
const norm = s => String(s || "").normalize("NFKC")
  .replace(/[ً-ْـ]/g, "")
  .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
  .replace(/[.!؟?،,]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const hasPrefix = t => /^[.!\/#]/.test(String(t || "").trim());
const cmdOf = t => String(t || "").trim().replace(/^[.!\/#]\s*/, "").replace(/\s*@\S*.*$/, "").replace(/\s+/g, " ").trim();
const mentionsOf = ctx => (ctx.msg?.message?.extendedTextMessage?.contextInfo?.mentionedJid || []).map(numOf);
const header = title => `🎮 *${title}*\n${LINE}`;

/* ================= إدارة الألعاب ================= */

function end(jid) {
  const g = games.get(jid);
  if (g) clearTimeout(g.timer);
  games.delete(jid);
  return g;
}

// يبدأ لعبة في الشات، ولو انتهى الوقت بيشغّل onTimeout ويبعت رسالتو
function begin(sock, jid, g, ms) {
  end(jid);
  g.jid = jid;
  g.sock = sock;
  g.send = (text, mentions) => sock.sendMessage(jid, { text, mentions: mentions || [] }).catch(() => {});
  g.timer = setTimeout(() => {
    if (games.get(jid) !== g) return;
    games.delete(jid);
    const t = g.onTimeout ? g.onTimeout(g) : "";
    if (t) g.send(t);
  }, ms);
  games.set(jid, g);
}

// رد في نفس الشات وبيعمل ريبلاي للرسالة، ويعمل منشن للناس اللي في القائمة
const say = (ctx, text, nums = []) =>
  ctx.sock.sendMessage(ctx.jid, { text, mentions: nums.map(jidOf) }, { quoted: ctx.msg }).catch(() => {});

async function randomMember(ctx) {
  const meta = await ctx.sock.groupMetadata(ctx.jid).catch(() => null);
  const ids = (meta?.participants || []).map(p => numOf(p.id)).filter(Boolean);
  return ids.length ? pick(ids) : null;
}

/* ================= بيانات الأسئلة ================= */

const FLAGS = [
  { q: "🇸🇩", a: ["السودان", "sudan"] }, { q: "🇪🇬", a: ["مصر", "egypt"] }, { q: "🇸🇦", a: ["السعودية", "saudi arabia"] },
  { q: "🇲🇦", a: ["المغرب", "morocco"] }, { q: "🇯🇴", a: ["الاردن", "jordan"] }, { q: "🇹🇷", a: ["تركيا", "turkey"] },
  { q: "🇧🇷", a: ["البرازيل", "brazil"] }, { q: "🇯🇵", a: ["اليابان", "japan"] }
];

const ANIME = [
  { q: "🍥 بطل أنمي عنده ثعلب جوه بطنو", a: ["ناروتو", "naruto"] },
  { q: "🏴‍☠️ أنمي قراصنة، قائدهم لوفي", a: ["ون بيس", "one piece"] },
  { q: "⚔️ أنمي فيهو عمالقة بياكلو البشر", a: ["هجوم العمالقة", "attack on titan"] },
  { q: "🍃 أنمي بطلو تانجيرو وأخوه نيزوكو", a: ["قاتل الشياطين", "demon slayer", "kimetsu no yaiba"] },
  { q: "📓 أنمي دفتر فيهو أسماء يموتو من يكتبهم", a: ["دفتر الموت", "death note"] },
  { q: "🐉 أنمي بطلو جوكو وبيجمع الكرات السبع", a: ["دراغون بول", "dragon ball"] }
];

const QUIZ = [
  { q: "عاصمة السودان شنو؟", a: ["الخرطوم", "khartoum"] },
  { q: "كم عدد أيام الأسبوع؟", a: ["7", "سبعة"] },
  { q: "أكبر كوكب في المجموعة الشمسية شنو؟", a: ["المشتري", "jupiter"] },
  { q: "كم عدد قارات العالم؟", a: ["7", "سبعة"] },
  { q: "أسرع حيوان بري شنو؟", a: ["الفهد", "cheetah"] },
  { q: "كم عدد ألوان قوس قزح؟", a: ["7", "سبعة"] },
  { q: "المثلث كم ضلع عندو؟", a: ["3", "ثلاثة", "تلاتة"] },
  { q: "في أي قارة تقع مصر؟", a: ["افريقيا", "africa"] }
];

const RIDDLES = [
  { q: "🧩 كل ما تاخد منو يكبر، شنو هو؟", a: ["الحفرة", "حفره"] },
  { q: "🧩 شنو الشي اللي بيمشي بدون رجلين؟", a: ["الوقت", "الزمن"] },
  { q: "🧩 ليهو مدن وما ليهو بيوت، وغابات وما ليهو شجر، مين هو؟", a: ["الخريطه", "خريطه"] },
  { q: "🧩 عندو مفاتيح بس ما بيفتح باب، شنو هو؟", a: ["البيانو", "piano"] },
  { q: "🧩 ماشي وما بمشي، ليهو سرير وما بنام، شنو هو؟", a: ["النهر", "نهر"] }
];

const WHO = [
  { q: "🕵️ أنا شخصية كرتونية صفرا، ساكن في قاع البحر، مين أنا؟", a: ["سبونج بوب", "spongebob"] },
  { q: "🕵️ أنا مخترع المصباح الكهربائي، مين أنا؟", a: ["اديسون", "edison"] },
  { q: "🕵️ أنا صاحب نظرية النسبية، مين أنا؟", a: ["اينشتاين", "einstein"] },
  { q: "🕵️ أنا ملك البوب، مين أنا؟", a: ["مايكل جاكسون", "michael jackson"] },
  { q: "🕵️ أنا رسام الموناليزا، مين أنا؟", a: ["دافنشي", "ليوناردو دافنشي", "leonardo da vinci"] }
];

const PASSWORDS = [
  { q: "🔑 تلميح: حيوان بيعيش في الصحرا وعندو سنام", a: ["الجمل", "جمل", "camel"] },
  { q: "🔑 تلميح: فاكهة صفرا، بتتقشر وبتتاكل", a: ["الموز", "موز", "banana"] },
  { q: "🔑 تلميح: آلة موسيقية ليها مفاتيح بيضا وسودا", a: ["البيانو", "piano"] },
  { q: "🔑 تلميح: مكان فيهو كتب كتيرة، وبيتكلم فيهو بالهمس", a: ["المكتبه", "مكتبه", "library"] }
];

const SCRAMBLE = [
  { q: "🔤 رتب الحروف: ر ي م ص", a: ["مصر"] },
  { q: "🔤 رتب الحروف: ك ت ا ب", a: ["كتاب"] },
  { q: "🔤 رتب الحروف: ب ح ر", a: ["بحر"] },
  { q: "🔤 رتب الحروف: س م ا ء", a: ["سماء"] },
  { q: "🔤 رتب الحروف: ل ق م", a: ["قلم"] },
  { q: "🔤 رتب الحروف: ر س ف", a: ["فرس"] }
];

const EMOJI = [
  { q: "😜 خمّن: 🌧️☂️", a: ["المطر", "مطر", "الشمسيه", "شمسيه"] },
  { q: "😜 خمّن: 🦁👑", a: ["الاسد", "اسد", "ملك الغابه"] },
  { q: "😜 خمّن: ❄️⛄", a: ["الثلج", "ثلج"] },
  { q: "😜 خمّن: 🐒🍌", a: ["القرد", "قرد"] }
];

const SPEED = [
  "السرعة اساس النجاح",
  "البوت شغال والحمدلله",
  "الخرطوم عاصمة السودان",
  "اكتب بسرعة ولا تغلط",
  "الصبر مفتاح الفرج"
];

const WYR = [
  { q: "لو خيروك: تعيش بدون موبايل ولا بدون كهربا؟", a: "بدون موبايل", b: "بدون كهربا" },
  { q: "لو خيروك: تكون ذكي ولا غني؟", a: "ذكي", b: "غني" },
  { q: "لو خيروك: تسافر للمستقبل ولا للماضي؟", a: "المستقبل", b: "الماضي" },
  { q: "لو خيروك: تعرف كل الأسرار ولا تعرف كل الإجابات؟", a: "كل الأسرار", b: "كل الإجابات" }
];

const HOT_Q = [
  "أحسن أكلة بتحبها شنو؟",
  "آخر فيلم شفتو كان شنو؟",
  "لو تسافر أي بلد، بتختار وين؟",
  "أكتر شي بيضحكك شنو؟",
  "أول شي بتعملو الصباح شنو؟"
];

const CHALLENGES = [
  "قول اسم شخص تحبو في القروب",
  "اكتب بيت شعر في 30 ثانية",
  "قول أغرب حاجة أكلتها",
  "قلّد صوت حيوان في فويس",
  "ابعت أقرب صورة ليك دلوقتي"
];

const R = norm("حجرة"), P = norm("ورقة"), S = norm("مقص");
const RPS_BEATS = { [R]: S, [P]: R, [S]: P };
const RPS_NAMES = { [R]: "حجرة ✊", [P]: "ورقة ✋", [S]: "مقص ✌️" };
const XO_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const MAFIA_RE = /^(انضم|ابدا|صوت \d+)$/;

/* ================= البدء ================= */

function startQA(ctx, title, items, ms = 60000) {
  const it = pick(items);
  const g = { type: "qa", answers: it.a.map(norm), a0: it.a[0] };
  g.onTimeout = () => `⏰ انتهى الوقت!\nالجواب كان: *${g.a0}*`;
  begin(ctx.sock, ctx.jid, g, ms);
  return g.send(`${header(title)}\n${it.q}\n${LINE}\n🏆 أول واحد يجاوب صح يفوز`);
}

function startGuess(ctx) {
  const g = { type: "guess", secret: rnd(1, 100), tries: 0 };
  g.onTimeout = x => `⏰ انتهى الوقت! الرقم كان ${x.secret}`;
  begin(ctx.sock, ctx.jid, g, 120000);
  return g.send(`${header("🔢 خمن الرقم")}\nفكرت في رقم من 1 لـ 100\nعندك 10 محاولات، اكتب الرقم 👇`);
}

function startRPS(ctx) {
  const g = { type: "rps" };
  g.onTimeout = () => "⏰ انتهى الوقت، ما حد لعب.";
  begin(ctx.sock, ctx.jid, g, 60000);
  return g.send(`${header("✊✋✌️ حجرة ورقة مقص")}\nاكتب: حجرة أو ورقة أو مقص 👇`);
}

function startVote(ctx) {
  const it = pick(WYR);
  const g = { type: "vote", votes: new Map(), it };
  g.onTimeout = x => {
    let a = 0, b = 0;
    for (const v of x.votes.values()) (v === "1" ? a++ : b++);
    return `📊 *النتيجة*\n${LINE}\n1️⃣ ${it.a}: ${a}\n2️⃣ ${it.b}: ${b}`;
  };
  begin(ctx.sock, ctx.jid, g, 60000);
  return g.send(`${header("🤔 لو خيروك")}\n${it.q}\n\n1️⃣ ${it.a}\n2️⃣ ${it.b}\n\nاكتب 1 أو 2 👇`);
}

function startBomb(ctx) {
  const g = { type: "bomb" };
  g.onTimeout = () => "💥 انفجرت القنبلة! ما حد فكها.";
  begin(ctx.sock, ctx.jid, g, rnd(10, 30) * 1000);
  return g.send("💣 *القنبلة اتفعلت!*\nأول واحد يكتب (فك) قبل ما تنفجر 🏃");
}

function startSniper(ctx) {
  const g = { type: "sniper", armed: false };
  g.onTimeout = () => "🎯 ما حد ضرب الهدف.";
  begin(ctx.sock, ctx.jid, g, 40000);
  g.send("🎯 الهدف ظهر... استنى الإشارة");
  setTimeout(() => {
    if (games.get(g.jid) === g) {
      g.armed = true;
      g.send("🔫 *اطلق!* اكتب (اطلق) بسرعة");
    }
  }, rnd(3, 8) * 1000);
}

async function startHot(ctx) {
  if (!ctx.isGroup) return say(ctx, "🪑 الكرسي الساخن للقروبات بس.");
  const target = mentionsOf(ctx)[0] || await randomMember(ctx);
  if (!target) return say(ctx, "ما قدرت أجيب أعضاء القروب 🙏");
  const g = { type: "hot", target };
  g.onTimeout = () => `⏰ ${tagOf(target)} ما جاوب!`;
  begin(ctx.sock, ctx.jid, g, 120000);
  return g.send(`🪑 *كرسي ساخن*\n${LINE}\n${tagOf(target)} تفضل على الكرسي!\n❓ ${pick(HOT_Q)}\n\nجاوب بأي كلمة 👇`, [jidOf(target)]);
}

async function startChallenge(ctx) {
  let target = mentionsOf(ctx)[0];
  if (!target && ctx.isGroup) target = await randomMember(ctx);
  if (!target) return say(ctx, "منشن الشخص اللي تبي تتحداه: .تحدي @...");
  return say(ctx, `⚔️ ${tagOf(target)} التحدي:\n${pick(CHALLENGES)}`, [target]);
}

function xoText(g) {
  const rows = [0, 1, 2].map(r => [0, 1, 2].map(c => {
    const i = r * 3 + c;
    const v = g.board[i];
    return v === "X" ? "❌" : v === "O" ? "⭕" : `${i + 1}️⃣`;
  }).join(" "));
  return rows.join("\n");
}

function startXO(ctx) {
  if (!ctx.isGroup) return say(ctx, "❌⭕ اكس او للقروبات بس.");
  const me = String(ctx.sender);
  const opp = mentionsOf(ctx).find(n => n !== me);
  if (!opp) return say(ctx, "منشن الشخص اللي تبي تلعب معاه: .اكس او @...");
  const g = { type: "xo", players: [me, opp], turn: 0, board: Array(9).fill(null) };
  g.onTimeout = () => "⏰ انتهت لعبة اكس او بسبب الوقت.";
  begin(ctx.sock, ctx.jid, g, 180000);
  return g.send(`❌⭕ *اكس او*\n${LINE}\n${xoText(g)}\n${LINE}\nدور ${tagOf(me)} ❌\nاكتب رقم الخانة 👇`, g.players.map(jidOf));
}

function startMafia(ctx) {
  if (!ctx.isGroup) return say(ctx, "🕵️ المافيا للقروبات بس.");
  const me = String(ctx.sender);
  const g = { type: "mafia-lobby", players: [me], starter: me };
  g.onTimeout = () => "⏰ ما اكتمل العدد، اللعبة انلغت.";
  begin(ctx.sock, ctx.jid, g, 90000);
  return g.send(`🕵️ *المافيا*\n${LINE}\nاكتبوا (انضم) عشان تدخلوا\nاللي بدأ اللعبة يكتب (ابدا)، ولازم 4 لاعبين على الأقل\nالوقت 90 ثانية`);
}

/* ================= سير اللعب ================= */

function mafiaRound(g) {
  g.type = "mafia-vote";
  g.votes = new Map();
  g.onTimeout = x => { resolveVote(x); return ""; };
  begin(g.sock, g.jid, g, 60000);
  const list = g.alive.map((p, i) => `${i + 1}. ${tagOf(p)}`).join("\n");
  return g.send(`🗳️ *الجولة ${g.round}*\n${LINE}\n${list}\n${LINE}\nاكتبوا (صوت + الرقم) عشان تطردوا واحد`, g.alive.map(jidOf));
}

function resolveVote(g) {
  const counts = new Map();
  for (const t of g.votes.values()) counts.set(t, (counts.get(t) || 0) + 1);
  let top = [], max = 0;
  for (const [p, c] of counts) {
    if (c > max) { max = c; top = [p]; } else if (c === max) top.push(p);
  }
  const out = top.length ? pick(top) : pick(g.alive);
  const isMafia = out === g.mafia;
  g.alive = g.alive.filter(p => p !== out);

  if (isMafia) {
    end(g.jid);
    return g.send(`🎉 ${tagOf(out)} كان المافيا! انتصر أهل القروب 🏆`, [jidOf(out)]);
  }
  if (g.alive.length <= 2) {
    end(g.jid);
    return g.send(`💀 ${tagOf(out)} طلع بريء. المافيا كان ${tagOf(g.mafia)} وفاز! 🕵️`, [jidOf(out), jidOf(g.mafia)]);
  }
  g.round = (g.round || 1) + 1;
  g.send(`🚫 ${tagOf(out)} طلع بريء وانطرد.\nباقي ${g.alive.length} لاعبين.`, [jidOf(out)]);
  return mafiaRound(g);
}

function mafiaCmd(ctx, c) {
  const g = games.get(ctx.jid);
  const me = String(ctx.sender);
  if (!g || !g.type.startsWith("mafia")) return say(ctx, "ما في لعبة مافيا شغالة.");
  if (c === "انضم" && g.type === "mafia-lobby") {
    if (g.players.includes(me)) return say(ctx, "انت داخل أصلاً ✅");
    g.players.push(me);
    return say(ctx, `✅ انضميت (${g.players.length} لاعبين)`);
  }
  if (c === "ابدا" && g.type === "mafia-lobby") {
    if (me !== g.starter) return say(ctx, "اللي بدأ اللعبة بس يقدر يبدأها.");
    if (g.players.length < 4) return say(ctx, "لازم 4 لاعبين على الأقل.");
    g.mafia = pick(g.players);
    g.alive = [...g.players];
    g.round = 1;
    return mafiaRound(g);
  }
  const m = /^صوت (\d+)$/.exec(c);
  if (m && g.type === "mafia-vote") {
    if (!g.alive.includes(me)) return say(ctx, "انت برا اللعبة.");
    const target = g.alive[Number(m[1]) - 1];
    if (!target) return say(ctx, "الرقم ده ما في.");
    g.votes.set(me, target);
    if (g.votes.size >= g.alive.length) return resolveVote(g);
    return say(ctx, "🗳️ تم تسجيل صوتك");
  }
  return null;
}

function xoMove(g, ctx, idx) {
  const sym = g.turn === 0 ? "X" : "O";
  g.board[idx] = sym;
  const win = XO_LINES.find(l => l.every(i => g.board[i] === sym));
  if (win) {
    end(g.jid);
    return say(ctx, `${xoText(g)}\n🏆 ${tagOf(ctx.sender)} فاز!`, [ctx.sender]);
  }
  if (g.board.every(Boolean)) {
    end(g.jid);
    return say(ctx, `${xoText(g)}\n🤝 تعادل!`);
  }
  g.turn = 1 - g.turn;
  return say(ctx, `${xoText(g)}\nدور ${tagOf(g.players[g.turn])}`, [g.players[g.turn]]);
}

/* ================= الإجابات ================= */

// هل الرسالة دي إجابة صحيحة للعبة الشغالة؟ (بس الرسايل دي بتتعامل كإجابة)
function answerOk(g, n, t, ctx) {
  const me = String(ctx.sender);
  switch (g.type) {
    case "qa": return g.answers.includes(n);
    case "guess": return /^\d{1,3}$/.test(n) && Number(n) >= 1 && Number(n) <= 100;
    case "rps": return [R, P, S].includes(n);
    case "vote": return n === "1" || n === "2";
    case "bomb": return n === norm("فك");
    case "sniper": return !!g.armed && n === norm("اطلق");
    case "hot": return me === String(g.target) && n.length > 0;
    case "xo": return /^[1-9]$/.test(n) && g.players[g.turn] === me && !g.board[Number(n) - 1];
    default: return g.type.startsWith("mafia") && MAFIA_RE.test(n);
  }
}

function answer(g, n, t, ctx) {
  const me = String(ctx.sender);
  switch (g.type) {
    case "qa": {
      end(g.jid);
      return say(ctx, `🏆 ${tagOf(me)} جاوب صح!\nالجواب: *${g.a0}*`, [me]);
    }
    case "guess": {
      const v = Number(n);
      g.tries++;
      if (v === g.secret) {
        end(g.jid);
        return say(ctx, `🎉 ${tagOf(me)} صح! الرقم هو ${g.secret}`, [me]);
      }
      if (g.tries >= 10) {
        end(g.jid);
        return say(ctx, `❌ خلصت المحاولات، الرقم كان ${g.secret}`);
      }
      return say(ctx, v < g.secret ? `⬆️ أكبر (باقي ${10 - g.tries} محاولات)` : `⬇️ أصغر (باقي ${10 - g.tries} محاولات)`);
    }
    case "rps": {
      end(g.jid);
      const bot = pick([R, P, S]);
      let res;
      if (bot === n) res = "🤝 تعادل";
      else if (RPS_BEATS[n] === bot) res = `🏆 ${tagOf(me)} فاز!`;
      else res = "🤖 البوت فاز";
      return say(ctx, `${RPS_NAMES[n]} ضد ${RPS_NAMES[bot]}\n${res}`, RPS_BEATS[n] === bot ? [me] : []);
    }
    case "vote": {
      g.votes.set(me, n);
      return; // التصويت بيتحسب في النهاية بس
    }
    case "bomb": {
      end(g.jid);
      return say(ctx, `🎉 ${tagOf(me)} فكها!`, [me]);
    }
    case "sniper": {
      end(g.jid);
      return say(ctx, `🎯 ${tagOf(me)} ضرب الهدف أولاً!`, [me]);
    }
    case "hot": {
      end(g.jid);
      return say(ctx, `🔥 ${tagOf(me)} جاوب: ${t}`, [me]);
    }
    case "xo": return xoMove(g, ctx, Number(n) - 1);
    default:
      if (g.type.startsWith("mafia")) return mafiaCmd(ctx, n);
  }
}

/* ================= الأوامر ================= */

const STARTERS = new Map();
const NAMES = [];
const on = (name, fn) => { NAMES.push(name); STARTERS.set(norm(name), fn); };

on("علم", ctx => startQA(ctx, "🏳️ خمن العلم", FLAGS));
on("انمي", ctx => startQA(ctx, "🎌 خمن الانمي", ANIME));
on("اسئلة", ctx => startQA(ctx, "❓ أسئلة", QUIZ));
on("الغاز", ctx => startQA(ctx, "🧩 الغاز", RIDDLES, 90000));
on("من انا", ctx => startQA(ctx, "🕵️ من أنا", WHO));
on("كلمة السر", ctx => startQA(ctx, "🔑 كلمة السر", PASSWORDS));
on("الكلمات", ctx => startQA(ctx, "🔤 الكلمات المبعثرة", SCRAMBLE));
on("لعبة الايموجي", ctx => startQA(ctx, "😜 لعبة الايموجي", EMOJI));
on("السرعة", ctx => startQA(ctx, "⚡ السرعة", SPEED.map(s => ({ q: `اكتب الجملة دي بسرعة:\n*${s}*`, a: [s] })), 45000));
on("الرياضيات", ctx => {
  const a = rnd(2, 20), b = rnd(2, 12), op = pick(["+", "-", "×"]);
  const ans = op === "+" ? a + b : op === "-" ? a - b : a * b;
  return startQA(ctx, "➗ الرياضيات", [{ q: `${a} ${op} ${b} = ؟`, a: [String(ans)] }], 45000);
});
on("خمن الرقم", startGuess);
on("حجرة ورقة مقص", startRPS);
on("لو خيروك", startVote);
on("القنبلة", startBomb);
on("القناص", startSniper);
on("كرسي ساخن", startHot);
on("تحدي", startChallenge);
on("اكس او", startXO);
on("مافيا", startMafia);

module.exports = {
  name: "game-more",
  category: "games",
  commands: NAMES,
  match: (text, ctx) => {
    const t = String(text || "").trim();
    if (hasPrefix(t)) {
      const c = norm(cmdOf(t));
      if (STARTERS.has(c)) return true;
      const g = games.get(ctx.jid);
      return !!g && g.type.startsWith("mafia") && MAFIA_RE.test(c);
    }
    const g = games.get(ctx.jid);
    return !!g && answerOk(g, norm(t), t, ctx);
  },
  run: async ctx => {
    const t = String(ctx.text || "").trim();
    if (hasPrefix(t)) {
      const c = norm(cmdOf(t));
      const fn = STARTERS.get(c);
      if (fn) return fn(ctx);
      return mafiaCmd(ctx, c);
    }
    const g = games.get(ctx.jid);
    if (g) return answer(g, norm(t), t, ctx);
  }
};
