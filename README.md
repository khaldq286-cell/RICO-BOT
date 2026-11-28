<div align="center">

# RICO BOT 🪻

**منصة RICO BOT لإدارة وتشغيل بوتات واتساب**

[![WhatsApp Channel](https://img.shields.io/badge/WhatsApp-Channel-25D366?style=flat-square&logo=whatsapp)](https://whatsapp.com/channel/0029VbE0UbjKwqSYg0WUxu42)

</div>

---

## 📌 نبذة عن المشروع

**RICO BOT** منصة لربط وتشغيل بوتات واتساب من خلال واجهة عربية بسيطة.

## ✨ المميزات

- 🔗 ربط حساب واتساب برمز الاقتران.
- 🔁 إعادة الربط تلقائياً بعد إعادة تشغيل السيرفر (يحتاج قرص دائم).
- 🧩 أوامر مقسّمة لأقسام: الإدارة، الألعاب، الردود، المعلومات، الأدوات، الذكاء الاصطناعي، اللوغو، الإسلام، والقروب.
- 🛡️ لوحة مطور للإحصائيات والحدود والحظر والصيانة.
- 💬 ردود تلقائية وشكاوي المستخدمين.

## 🚀 التشغيل

المتطلبات:

- Node.js 22.12 أو أحدث.
- npm.

```bash
npm install
npm start
```

`npm start` بيشغّل `node main.js`، فما تحتاج تغيّر أمر البداية.

## ⚙️ الإعداد

المتغيرات تتضبط في لوحة المنصة (مثلاً Environment في Render)، أو في ملف `.env` محلياً. أهمها:

| المتغير | الوظيفة |
|---|---|
| `DATA_DIR` | مسار القرص الدائم لحفظ الجلسات (مثلاً `/var/data`) |
| `RICO_ADMIN_ACTIVATION_CODE` | كود دخول لوحة المطور |
| `RICO_ADMIN_NUMBERS` | أرقام المطورين مفصولة بفاصلة |
| `ANTHROPIC_API_KEY` | مفتاح Claude (للذكاء الاصطناعي وتصميم اللوجو) |
| `OPENAI_API_KEY` | مفتاح ChatGPT (لتصميم اللوجو) |
| `GEMINI_API_KEY` | مفتاح Gemini (لتصميم اللوجو) |
| `EDIT_IG_API_URL` و`EDIT_IG_API_KEY` | مزود بحث إنستغرام لأمر `.ايديت` |

بديل `DATA_DIR`: ضع ملف `data-dir.txt` جنب `main.js` وفيهو مسار القرص في سطر واحد.

> لا ترفع كلمات المرور أو مفاتيح الـ API أو مجلد `sessions/` إلى مستودع عام.

## 📁 ملفات المشروع

```text
RICO-BOT/
├── main.js          الملف الرئيسي: السيرفر والاتصال والأوامر المدمجة
├── plugins/         أقسام الأوامر (admin, ai, edit, game, logo, welcome, Islam)
├── database/        حفظ البيانات (database.js)
├── data-dir.txt     مسار القرص الدائم (اختياري)
├── package.json
└── README.md
```

## 📢 قناة واتساب

تابع آخر أخبار وتحديثات RICO BOT:

[اضغط هنا لزيارة القناة](https://whatsapp.com/channel/0029VbE0UbjKwqSYg0WUxu42)

---

<div align="center">

**RICO BOT 🪻**

*Powered by RICO TEAM*

</div>
