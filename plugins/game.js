// plugins/games.js — ألعاب إضافية في قسم الألعاب (RICO BOT)
//
// الأوامر (الجايزة بالـ RC، ونفس الرصيد اللي في .نقاط):
//   .صحخطأ    عبارة صح ولا خطأ                (50 RC)
//   .عواصم    عاصمة الدولة                     (60 RC)
//   .رياضيات  حساب سريع                        (80 RC)
//   .جمع      جمع 3 أرقام                      (80 RC)
//   .اختلاف   طرح سريع                         (80 RC)
//   .اكمل     كمّل المثل                        (60 RC)
//   .كتابة    اكتب الجملة بالظبط                (70 RC)
//   .سرعة     اكتب الكلمة أسرع من غيرك          (70 RC)
//   .ذاكرة    احفظ الأرقام واكتبها              (90 RC)
//   .شخصية    خمّن الشخصية من الوصف            (80 RC)
//   .أنمي     خمّن شخصية الأنمي                 (80 RC)
//   .كرة      خمّن اللاعب من الوصف             (80 RC)
//   .حجر      حجر ورقة مقص ضد البوت (بدون جايزة)
//   .نرد      رمية نرد ضد البوت (بدون جايزة)
//   .حظ       حظك اليوم (تسلية)
//
// الإجابة: اكتب الإجابة في الشات. الجولة الشغالة بتتسجل في global.ricoGames عشان الذكاء الاصطناعي ما يبلعها.

const PREFIX = /^[.!\/#]/;
const LINE = "── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──";

/* ================= بيانات ================= */

const CAPITALS = [
  ["السودان", "الخرطوم"], ["مصر", "القاهرة"], ["السعودية", "الرياض"], ["الإمارات", "ابوظبي"],
  ["قطر", "الدوحة"], ["الكويت", "الكويت"], ["الأردن", "عمان"], ["لبنان", "بيروت"],
  ["ليبيا", "طرابلس"], ["تونس", "تونس"], ["المغرب", "الرباط"], ["الجزائر", "الجزائر"],
  ["اليمن", "صنعاء"], ["العراق", "بغداد"], ["فرنسا", "باريس"], ["ألمانيا", "برلين"],
  ["إيطاليا", "روما"], ["اليابان", "طوكيو"], ["الصين", "بكين"], ["البرازيل", "برازيليا"]
];

const TRUE_FALSE = [
  ["الماء يغلي عند 100 درجة مئوية تحت الضغط الجوي العادي", true],
  ["الشمس تدور حول الأرض", false],
  ["القمر أكبر من الأرض", false],
  ["النيل يجري من الجنوب إلى الشمال في السودان ومصر", true],
  ["الإنسان البالغ عنده 206 عظمة تقريباً", true],
  ["الذهب عنصر رمزه Ag", false],
  ["الفيل أكبر حيوان بري على الأرض", true],
  ["البرق يصل للأرض قبل الرعد", false]
];

const PROVERBS = [
  ["الصبر", "مفتاح الفرج"], ["اللي ما عندو", "كان عندو"], ["من جد", "وجد"],
  ["الجار قبل", "الدار"], ["اللي فات", "مات"], ["ما حك جلدك", "مثل ظفرك"]
];

const SENTENCES = [
  "الحياة جميلة وتستاهل نعيشها", "البوت شغال وبيرد عليك في أي وقت",
  "القراية نور والعلم ما بيقف", "خليك طيب والدنيا بتمشي معاك"
];
const WORDS = ["بوت", "ريكو", "واتساب", "تفاح", "كمبيوتر", "سماء", "مطر", "شمس"];

const CHARACTERS = [
  ["أنا أشهر لاعب سابق من البرتغال وحصلت على كرة الذهب كتير", ["كرستيانو", "رونالدو", "كريستيانو رونالدو", "ronaldo"]],
  ["لاعب أرجنتيني قاد منتخب بلادو لكأس العالم 2022", ["ميسي", "messi", "ليونيل ميسي"]],
  ["مدرب ومهاجم فرنسي فاز بكأس العالم 2018 كلاعب", ["مبابي", "mbappe", "امبابي"]],
  ["لاعب برازيلي لُقب بالظاهرة ومن أشهر مهاجمي التاريخ", ["رونالدو", "ronaldo nazario", "ريكاردو"]],
  ["لاعب مصري وصل لنهائي دوري أبطال أوروبا مع ليفربول", ["صلاح", "محمد صلاح", "salah"]]
];
const ANIME = [
  ["بطل شونين بيحلم يبقى هوكاجي وعنده ثعلب في بطنه", ["ناروتو", "naruto"]],
  ["قرصان بيحلم يبقى ملك القراصنة وعنده قبعة قش", ["لوفي", "luffy"]],
  ["صياد صغير بيدور على أبوه، وعنده بطاقات ومجموعة شخصيات", ["غون", "gon"]],
  ["شاب بيقاتل بسيف، وبيقول إنو هيبقى أقوى صياد سيف", ["زورو", "zoro"]],
  ["ولد عنده مفكرة الموت، وبيحاول يحكم العالم بيها", ["لايت", "light", "لايت ياغامي"]]
];

const RAND = n => Math.floor(Math.random() * n);
const pick = arr => arr[RAND(arr.length)];
const cleanNum = v => String(v || "").split("@")[0].split(":")[0].replace(/\D/g, "");
const botNumber = sock => cleanNum(sock?.user?.id);
const tag = jid => "@" + cleanNum(jid);
const panel = (title, body) => `*⪩ ${title} ↯ •*\n${LINE}\n\n${body}\n\n${LINE}\n> ⦂ RICO BOT ╷`;

const normBase = s =>
  String(s || "").toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/\s+/g, " ").trim();
const normAns = s => normBase(s).replace(/^ال/, "");

/* ================= الرصيد (نفس قاعدة بيانات الألعاب) ================= */

function store(sock) {
  const root = (global.db.gameStats ||= {});
  return (root[botNumber(sock)] ||= {});
}
function addRC(sock, id, jid, amount) {
  const s = store(sock);
  const u = (s[id] ||= { rc: 0, wins: 0, title: null, titles: [], jid });
  u.rc += amount;
  u.wins += amount > 0 ? 1 : 0;
  u.jid = jid;
  if (global.saveDB) global.saveDB();
  return u.rc;
}

/* ================= الجولات ================= */

const rounds = new Map(); // "bot|jid" -> round
const rkey = ctx => `${botNumber(ctx.sock)}|${ctx.jid}`;

function syncActive() {
  const set = (global.ricoGames instanceof Set ? global.ricoGames : (global.ricoGames = new Set()));
  set.clear();
  for (const r of rounds.values()) set.add(r.jid);
}
function endRound(key) {
  const r = rounds.get(key);
  if (!r) return;
  clearTimeout(r.timer);
  rounds.delete(key);
  syncActive();
}
function startRound(ctx, round) {
  const key = rkey(ctx);
  Object.assign(round, { key, jid: ctx.jid, sock: ctx.sock, done: false });
  round.timer = setTimeout(async () => {
    if (rounds.get(key) !== round || round.done) return;
    endRound(key);
    try {
      await round.sock.sendMessage(round.jid, { text: `⏰ انتهى الوقت!\n✅ الإجابة: ${round.reveal}` });
    } catch {}
  }, round.seconds * 1000);
  if (round.timer.unref) round.timer.unref();
  rounds.set(key, round);
  syncActive();
}

// هل الرسالة إجابة صح؟ وبيرجع null لو مش محاولة
function evaluate(r, text) {
  const bare = String(text || "").trim().replace(PREFIX, "").trim();
  if (!bare) return null;
  if (r.type === "mc") {
    const n = normBase(bare);
    const i = r.options.findIndex(o => normBase(o) === n);
    if (i >= 0) return { correct: i === r.answer };
    const m = /^(\d)$/.exec(n);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= r.options.length) return { correct: Number(m[1]) - 1 === r.answer };
    return null;
  }
  if (r.type === "text") {
    const n = normAns(bare);
    return r.answers.includes(n) ? { correct: true } : null;
  }
  if (r.type === "number") {
    if (!/^-?\d+$/.test(bare)) return null;
    return { correct: Number(bare) === r.number };
  }
  return null;
}

async function award(ctx, r) {
  r.done = true;
  endRound(r.key);
  const jid = ctx.msg.key.participant || `${ctx.sender}@s.whatsapp.net`;
  const rc = addRC(ctx.sock, ctx.sender, jid, r.prize);
  await ctx.sock.sendMessage(ctx.jid, {
    text: `*ممتاز 🎉 لقد ربح ${tag(jid)} ${r.prize}RC*\n✅ الإجابة: ${r.reveal}\n💰 رصيدك: ${rc} RC`,
    mentions: [jid]
  }, { quoted: ctx.msg });
}

/* ================= الألعاب ================= */

const say = (ctx, text, mentions = []) =>
  ctx.sock.sendMessage(ctx.jid, { text, mentions }, { quoted: ctx.msg });

function startQuestion(ctx, title, body, round) {
  startRound(ctx, round);
  return say(ctx, panel(title, `${body}\n\n🏆 الجايزة: ${round.prize} RC ⏳ ${round.seconds} ثانية`));
}

const GAMES = {
  "صحخطأ": ctx => {
    const [q, ok] = pick(TRUE_FALSE);
    return startQuestion(ctx, "صح ولا خطأ", q, {
      type: "mc", options: ["صح", "خطأ"], answer: ok ? 0 : 1,
      reveal: ok ? "صح" : "خطأ", prize: 50, seconds: 25
    });
  },
  "عواصم": ctx => {
    const [country, capital] = pick(CAPITALS);
    return startQuestion(ctx, "عواصم", `ما هي عاصمة *${country}*؟`, {
      type: "text", answers: [normAns(capital)], reveal: capital, prize: 60, seconds: 30
    });
  },
  "اكمل": ctx => {
    const [start, end] = pick(PROVERBS);
    return startQuestion(ctx, "كمّل المثل", `"${start} ..."`, {
      type: "text", answers: [normAns(end)], reveal: end, prize: 60, seconds: 30
    });
  },
  "كتابة": ctx => {
    const s = pick(SENTENCES);
    return startQuestion(ctx, "الكتابة", `اكتب الجملة دي بالظبط:\n\n*${s}*`, {
      type: "text", answers: [normBase(s)], reveal: s, prize: 70, seconds: 40
    });
  },
  "سرعة": ctx => {
    const w = pick(WORDS);
    return startQuestion(ctx, "السرعة ⚡", `أول زول يكتب الكلمة دي يربح:\n\n*${w}*`, {
      type: "text", answers: [normBase(w)], reveal: w, prize: 70, seconds: 15
    });
  },
  "رياضيات": ctx => mathRound(ctx, "رياضيات", () => {
    const a = 2 + RAND(40), b = 2 + RAND(20), op = pick(["+", "-", "×"]);
    const v = op === "+" ? a + b : op === "-" ? a - b : a * b;
    return { text: `${a} ${op} ${b} = ?`, value: v };
  }, 80),
  "جمع": ctx => mathRound(ctx, "جمع", () => {
    const n = [1 + RAND(50), 1 + RAND(50), 1 + RAND(50)];
    return { text: `${n[0]} + ${n[1]} + ${n[2]} = ?`, value: n[0] + n[1] + n[2] };
  }, 80),
  "اختلاف": ctx => mathRound(ctx, "طرح", () => {
    const a = 50 + RAND(50), b = 1 + RAND(49);
    return { text: `${a} - ${b} = ?`, value: a - b };
  }, 80),
  "شخصية": ctx => clueRound(ctx, "شخصية", CHARACTERS, 80),
  "أنمي": ctx => clueRound(ctx, "أنمي", ANIME, 80),
  "كرة": ctx => clueRound(ctx, "كرة القدم", CHARACTERS.slice(0, 3), 80),
  "ذاكرة": ctx => {
    const seq = Array.from({ length: 4 }, () => 1 + RAND(9));
    const shown = seq.join(" ");
    say(ctx, panel("الذاكرة 🧠", `احفظ الأرقام دي:\n\n*${shown}*\n\nبعد 5 ثواني الرسالة دي بتتقفل وتكتب الأرقام بالترتيب.`));
    setTimeout(() => {
      startQuestion(ctx, "الذاكرة 🧠", "اكتب الأرقام بالترتيب (بمسافات أو من غير):", {
        type: "text", answers: [seq.join(""), seq.join(" ")], reveal: shown, prize: 90, seconds: 30
      });
    }, 5000);
    return null;
  }
};

async function mathRound(ctx, title, make, prize) {
  const { text, value } = make();
  return startQuestion(ctx, title, `احسب بسرعة:\n\n*${text}*`, {
    type: "number", number: value, reveal: String(value), prize, seconds: 25
  });
}

async function clueRound(ctx, title, list, prize) {
  const [clue, answers] = pick(list);
  return startQuestion(ctx, title, `خمّن من الوصف دا:\n\n${clue}`, {
    type: "text", answers: answers.map(normAns), reveal: answers[0], prize, seconds: 40
  });
}

// ألعاب فورية بدون جايزة
async function playRPS(ctx, arg) {
  const map = { حجر: 0, ورقه: 1, ورقة: 1, مقص: 2 };
  const m = map[normBase(arg)];
  if (m === undefined) return say(ctx, "اكتب: .حجر حجر أو .حجر ورقة أو .حجر مقص");
  const e = ["✊", "✋", "✌️"], b = RAND(3);
  const res = m === b ? "تعادل 🤝" : (m - b + 3) % 3 === 1 ? "كسبت 🎉" : "البوت كسب 😎";
  return say(ctx, panel("حجر ورقة مقص", `${e[m]} ضد ${e[b]}\n${res}`));
}

async function playDice(ctx) {
  const me = 1 + RAND(6), bot = 1 + RAND(6);
  const res = me === bot ? "تعادل 🤝" : me > bot ? "كسبت 🎉" : "البوت كسب 😎";
  return say(ctx, panel("النرد 🎲", `رميتك: ${me}\nرمية البوت: ${bot}\n${res}`));
}

async function playLuck(ctx) {
  const p = RAND(101);
  return say(ctx, panel("حظك اليوم 🍀", `حظك اليوم: *${p}%*\n${p > 70 ? "يوم ممتاز، استغلو 😎" : p > 40 ? "يوم عادي، خليك مبسوط 🙂" : "اليوم هادي، صبر وبيجي الخير 🌙"}`));
}

const INSTANT = { "حجر": playRPS, "نرد": playDice, "حظ": playLuck };
const ALL = new Set([...Object.keys(GAMES), ...Object.keys(INSTANT)]);

function parse(text) {
  const t = String(text || "").trim();
  if (!PREFIX.test(t)) return null;
  const parts = t.slice(1).trim().split(/\s+/);
  const cmd = normBase(parts[0]).replace(/\s/g, "");
  const key = [...ALL].find(k => normBase(k) === cmd);
  if (!key) return null;
  return { cmd: key, arg: parts.slice(1).join(" ") };
}

/* ================= الإضافة ================= */

module.exports = {
  name: "games-extra",
  category: "games",
  commands: ["صحخطأ", "عواصم", "اكمل", "كتابة", "سرعة", "رياضيات", "جمع", "اختلاف", "ذاكرة", "شخصية", "أنمي", "كرة", "حجر", "نرد", "حظ"],

  match(text, ctx) {
    if (parse(text)) return true;
    const r = rounds.get(rkey(ctx));
    return !!(r && !r.done && evaluate(r, text));
  },

  async run(ctx) {
    try {
      const p = parse(ctx.text);
      if (p) {
        if (INSTANT[p.cmd]) return await INSTANT[p.cmd](ctx, p.arg);
        if (rounds.has(rkey(ctx))) {
          return ctx.reply("في جولة شغالة في المحادثة دي 🎯 جاوب عليها أول.");
        }
        return await GAMES[p.cmd](ctx);
      }

      const r = rounds.get(rkey(ctx));
      if (!r || r.done) return;
      const res = evaluate(r, ctx.text);
      if (!res) return;
      if (res.correct) return await award(ctx, r);
    } catch (e) {
      console.error("GAMES-EXTRA ERROR", e.message);
      await ctx.reply("حصل خطأ في اللعبة، جرب تاني.").catch(() => {});
    }
  }
};
