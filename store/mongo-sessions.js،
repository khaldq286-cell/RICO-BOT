// store/mongo-sessions.js — حفظ جلسات واتساب في MongoDB Atlas، عشان ترجع بعد إعادة تشغيل السيرفر
// لو MONGODB_URI مش مضبوط، كل الدوال بترجع من غير ما تعمل حاجة (الحفظ على الديسك زي ما كان).

const fs = require("fs");
const path = require("path");

let colPromise = null;

const enabled = () => !!process.env.MONGODB_URI;

function collection() {
  if (!enabled()) return Promise.resolve(null);
  if (!colPromise) {
    colPromise = (async () => {
      const { MongoClient } = require("mongodb");
      const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
      await client.connect();
      const col = client.db(process.env.MONGODB_DB || "rico").collection("sessions");
      await col.createIndex({ phone: 1, name: 1 }, { unique: true });
      return col;
    })().catch(e => {
      colPromise = null; // نحاول تاني في المرة الجاية
      throw e;
    });
  }
  return colPromise;
}

// يرفع كل ملفات فولدر جلسة رقم واحد
async function saveFolder(phone, dir) {
  const col = await collection();
  if (!col || !fs.existsSync(dir)) return;
  const ops = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (!fs.statSync(full).isFile()) continue;
    ops.push({
      updateOne: {
        filter: { phone, name },
        update: { $set: { data: fs.readFileSync(full, "utf8") } },
        upsert: true
      }
    });
  }
  if (ops.length) await col.bulkWrite(ops, { ordered: false });
}

// ينزّل كل الجلسات المحفوظة لفولدرات الأرقام، ويرجّع قائمة الأرقام
async function restoreAll(sessionDir) {
  const col = await collection();
  if (!col) return [];
  const docs = await col.find({}, { projection: { _id: 0, phone: 1, name: 1, data: 1 } }).toArray();
  const phones = new Set();
  for (const d of docs) {
    const dir = path.join(sessionDir, d.phone);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, d.name), d.data);
    phones.add(d.phone);
  }
  return [...phones];
}

// يمسح جلسة رقم من القاعدة (لما الرقم يتشال)
async function removePhone(phone) {
  const col = await collection();
  if (col) await col.deleteMany({ phone });
}

module.exports = { enabled, saveFolder, restoreAll, removePhone };
