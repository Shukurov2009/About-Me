// Telegram bot (webhook): /api/bot
const { rd, tg, OWNER, T, day, diag } = require('./_lib');

const REPO = process.env.GITHUB_REPO;
const BR = process.env.GITHUB_BRANCH || 'main';
const GT = process.env.GITHUB_TOKEN;
const PHOTO = 'Image/portfolio-rasm.jpg';

// ---------- Hostra: GitHub'ga yozilgach, Hostra'ga "yangilan" signali ----------
// Hostra'dagi deploy.php GitHub'dan yangi fayllarni (rasm, musiqa, index.html) o'zi olib joylaydi.
const HU = process.env.HOSTRA_DEPLOY_URL;   // masalan: https://utkrvc11.wwwz.uz/deploy.php
const HK = process.env.HOSTRA_SECRET;       // deploy.php ichidagi SECRET bilan bir xil
let dirty = false;                          // bu so'rovda GitHub'ga biror narsa yozildimi
async function syncHostra(wait) {
  if (!HU || !HK) return 'Hostra sozlanmagan (HOSTRA_DEPLOY_URL va HOSTRA_SECRET kerak)';
  try {
    await new Promise(r => setTimeout(r, 2000)); // GitHub o'zgarishni to'liq qabul qilib olishi uchun
    const r = await fetch(HU + (HU.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(HK), { signal: AbortSignal.timeout(wait ? 50000 : 4000) });
    return (await r.text()).slice(0, 200);    // wait=false bo'lsa, deploy.php baribir ishini davom ettiradi
  } catch (e) { return wait ? 'Hostra javob bermadi: ' + e.message : ''; }
}

// ---------- GitHub ----------
const ghH = () => ({ Authorization: 'Bearer ' + GT, Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-bot', 'Content-Type': 'application/json' });
const gh = (p, o = {}) => fetch(
  'https://api.github.com/repos/' + REPO + '/contents/' + p + (o.method && o.method !== 'GET' ? '' : '?ref=' + BR),
  { ...o, headers: ghH() }
);
async function ghErr(r) {
  let m = ''; try { const j = await r.json(); m = j && j.message ? j.message : ''; } catch (e) { }
  if (r.status === 401) return new Error("GitHub 401: token yaroqsiz yoki muddati tugagan. Vercel'da GITHUB_TOKEN ni yangilang" + (m ? ' (' + m + ')' : ''));
  if (r.status === 403) return new Error('GitHub 403: token ruxsati yetarli emas yoki limit tugagan' + (m ? ' (' + m + ')' : ''));
  return new Error('GitHub ' + r.status + (m ? ': ' + m : ''));
}
async function ghCheck() {
  if (!REPO || !GT) return { ok: false, status: 0, error: 'GITHUB_REPO yoki GITHUB_TOKEN sozlanmagan' };
  try {
    const r = await fetch('https://api.github.com/repos/' + REPO, { headers: ghH() });
    let message = ''; try { const j = await r.json(); message = j && j.message ? j.message : ''; } catch (e) { }
    if (r.ok) return { ok: true, status: r.status };
    return { ok: false, status: r.status, message, hint: r.status === 401 ? "GITHUB_TOKEN yaroqsiz yoki muddati tugagan" : r.status === 403 ? "Token ruxsati yetarli emas yoki limit tugagan" : r.status === 404 ? "Repo topilmadi yoki token ruxsati yo'q" : '' };
  } catch (e) { return { ok: false, status: 0, error: e.message }; }
}
async function getF(p) {
  const r = await gh(p);
  if (r.status === 404) return null;
  if (!r.ok) throw await ghErr(r);
  return r.json();
}
async function putF(p, buf, msg, sha) {
  const r = await gh(p, { method: 'PUT', body: JSON.stringify({ message: msg, content: buf.toString('base64'), branch: BR, sha }) });
  if (!r.ok) throw await ghErr(r);
  dirty = true;
}
async function delF(p, msg) {
  const f = await getF(p);
  if (f) {
    const r = await gh(p, { method: 'DELETE', body: JSON.stringify({ message: msg, sha: f.sha, branch: BR }) });
    if (!r.ok) throw await ghErr(r);
    dirty = true;
  }
}

// ---------- Sayt ma'lumotlari (index.html ichidagi DATA bloki) ----------
const RE = /\/\*DATA_START\*\/var SITE_DATA=([\s\S]*?);\/\*DATA_END\*\//;
async function readData() {
  const f = await getF('index.html');
  const m = Buffer.from(f.content, 'base64').toString('utf8').match(RE);
  if (!m) throw new Error('index.html ichida DATA bloki topilmadi');
  return JSON.parse(m[1]);
}
async function edit(fn, msg) {
  for (let k = 0; k < 2; k++) {
    const f = await getF('index.html');
    const html = Buffer.from(f.content, 'base64').toString('utf8');
    const m = html.match(RE);
    if (!m) throw new Error('index.html ichida DATA bloki topilmadi');
    const d = JSON.parse(m[1]);
    const out = await fn(d);
    const json = JSON.stringify(d).replace(/</g, '\\u003c');
    const nh = html.replace(RE, () => '/*DATA_START*/var SITE_DATA=' + json + ';/*DATA_END*/');
    try { await putF('index.html', Buffer.from(nh), msg, f.sha); return out; } catch (e) { if (k) throw e; }
  }
}

// ---------- Telegram fayl ----------
async function dl(fileId) {
  const f = await tg('getFile', { file_id: fileId });
  if (!f.ok) throw new Error("Faylni olib bo'lmadi (Telegram botlari uchun chegara 20 MB)");
  const r = await fetch('https://api.telegram.org/file/bot' + T + '/' + f.result.file_path);
  return Buffer.from(await r.arrayBuffer());
}
const say = (c, t) => tg('sendMessage', { chat_id: c, text: t });
const slug = s => (String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'track') + '-' + Date.now().toString(36);
const list = (a, f) => a.length ? a.map((x, i) => (i + 1) + '. ' + f(x)).join('\n') : "(bo'sh)";

// ---------- Loyihalar: bot orqali qo'shish (savol-javob wizard) ----------
const DRAFT_KEY = 'project:draft';
const DRAFT_TTL = 3600;
const PROJECT_IMG_DIR = 'assets/img/projects/';

// Saytdagi 4 ta asosiy loyiha (index.html dagi statik kartalar) — bot ularni o'chirmaydi.
const BUILTIN = [
  { name: 'AgroServ', status: 'Live product' },
  { name: "Ta'limIjro", status: 'Live product' },
  { name: 'Telegram Monitoring Bot', status: 'Live on Telegram' },
  { name: 'DDLC Education CRM', status: 'Pilot-ready' }
];
const STATUSES = {
  live: 'Live product',
  dev: 'In active development',
  pilot: 'Pilot-ready',
  demo: 'Demo'
};
const STATUS_WORDS = {
  '1': 'live', 'live': 'live', 'live product': 'live', 'ishlayapti': 'live', 'ishlayotgan': 'live', 'ishlayotgan mahsulot': 'live',
  '2': 'dev', 'dev': 'dev', 'development': 'dev', 'active': 'dev', 'in active development': 'dev', 'rivojlantirish': 'dev', 'rivojlantirishda': 'dev', 'faol rivojlantirishda': 'dev', 'jarayonda': 'dev',
  '3': 'pilot', 'pilot': 'pilot', 'pilot-ready': 'pilot', 'pilotga tayyor': 'pilot',
  '4': 'demo', 'demo': 'demo', 'namoyish': 'demo'
};

const NEXT_STEP = { name: 'cat', cat: 'status', status: 'problem', problem: 'solution', solution: 'features', features: 'tech', tech: 'demo', demo: 'github', github: 'img' };
const OPTIONAL_STEP = { cat: 1, problem: 1, solution: 1, features: 1, tech: 1, demo: 1, github: 1, img: 1 };
const QUESTIONS = {
  name: "1/10 · Loyiha nomi nima?\n(Masalan: KitobXona)",
  cat: "2/10 · Qisqa kategoriya yozing (ixtiyoriy).\nMasalan: Education · Web app",
  status: "3/10 · Loyiha holati qaysi?\n1 — Live product (ishlayapti)\n2 — In active development (rivojlantirishda)\n3 — Pilot-ready (pilotga tayyor)\n4 — Demo\nRaqam yoki nomini yozing.",
  problem: "4/10 · Qanday muammoni hal qiladi? (ixtiyoriy, qisqa matn)",
  solution: "5/10 · Yechim nima? (ixtiyoriy, qisqa matn)",
  features: "6/10 · Asosiy imkoniyatlarni yozing (ixtiyoriy).\nHar birini yangi qatordan yoki ';' bilan ajrating (maks. 10 ta).",
  tech: "7/10 · Texnologiyalarni yozing (ixtiyoriy).\nVergul, yangi qator yoki ';' bilan ajrating (maks. 16 ta).\nMasalan: React 19, Vite, Supabase",
  demo: "8/10 · Jonli havola (demo URL) bormi? (ixtiyoriy)\nhttps:// bilan yozing.",
  github: "9/10 · GitHub havolasi bormi? (ixtiyoriy)\nhttps://github.com/... ko'rinishida.",
  img: "10/10 · Skrinshot yuklang — rasm yuboring (yoki /otkaz bilan rasmsiz yakunlang)."
};

function currentQuestionLine(draft) {
  return QUESTIONS[draft.step] + '\n\n' + (OPTIONAL_STEP[draft.step] ? "/otkaz — o'tkazish · " : '') + '/bekor — bekor qilish';
}

async function getDraft() {
  const raw = await rd(['GET', DRAFT_KEY]);
  if (!raw) return null;
  let d = null;
  try { d = JSON.parse(raw); } catch (e) { d = null; }
  if (!d || typeof d !== 'object' || !QUESTIONS[d.step]) {
    try { await rd(['DEL', DRAFT_KEY]); } catch (_) { }
    return null;
  }
  if (!d.data || typeof d.data !== 'object') d.data = {};
  return d;
}
async function peekDraft() {
  try { return await getDraft(); } catch (e) { return null; }
}
function saveDraft(draft) {
  return rd(['SET', DRAFT_KEY, JSON.stringify(draft), 'EX', DRAFT_TTL]);
}
async function delDraft() {
  await rd(['DEL', DRAFT_KEY]);
}
async function delDraftSafe() {
  try { await rd(['DEL', DRAFT_KEY]); } catch (_) { }
}

const projectSlug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'loyiha';

function normUrl(input) {
  let s = String(input == null ? '' : input).trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) {
    if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/i.test(s)) s = 'https://' + s;
    else return null;
  }
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname || (!u.hostname.includes('.') && u.hostname !== 'localhost')) return null;
    return u.href;
  } catch (e) { return null; }
}

function imageExt(mime, fileName) {
  const s = ((mime || '') + ' ' + (fileName || '')).toLowerCase();
  if (/png/.test(s)) return 'png';
  if (/webp/.test(s)) return 'webp';
  return 'jpg';
}

async function finishProject(c, draft, img) {
  const d = draft.data || {};
  if (!d.name) {
    await delDraftSafe();
    return say(c, "Loyiha nomi yo'qolgan. /loyiha bilan qaytadan boshlang.");
  }
  const imgPath = img && img.buf ? img.path : '';
  if (imgPath) {
    await putF(imgPath.replace(/^\//, ''), img.buf, 'Bot: loyiha rasmi', undefined);
  }
  const project = {
    id: 'p-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: d.name,
    cat: d.cat || '',
    status: d.status || 'demo',
    problem: d.problem || '',
    solution: d.solution || '',
    features: Array.isArray(d.features) ? d.features : [],
    tech: Array.isArray(d.tech) ? d.tech : [],
    demo: d.demo || '',
    github: d.github || '',
    img: imgPath
  };
  let out;
  try {
    out = await edit(x => {
      if (!Array.isArray(x.projects)) x.projects = [];
      x.projects.push(project);
      return { total: BUILTIN.length + x.projects.length };
    }, "Bot: loyiha qo'shildi");
  } catch (e) {
    if (imgPath) { try { await delF(imgPath.replace(/^\//, ''), 'Bot: loyiha rasmi bekor qilindi'); } catch (_) { } }
    throw e;
  }
  await delDraftSafe();
  return say(c, "✅ Loyiha qo'shildi: " + d.name + '\n📁 Jami loyihalar: ' + out.total + "\n\nSaytda 1-2 daqiqada ko'rinadi. Ro'yxat: /loyihalar");
}

async function startWizard(c) {
  const draft = await getDraft();
  if (draft) {
    return say(c, "🆕 Loyiha qo'shish allaqachon boshlangan." + (draft.data.name ? '\nLoyiha: ' + draft.data.name : '') + '\n\n' + currentQuestionLine(draft));
  }
  const d = { step: 'name', data: {} };
  await saveDraft(d);
  return say(c, "🆕 Yangi loyiha qo'shamiz. 10 ta qisqa savol — ixtiyoriy savollarni /otkaz bilan o'tkazish mumkin.\n\n" + currentQuestionLine(d));
}

async function cancelWizard(c) {
  await delDraft();
  return say(c, "❌ Loyiha qo'shish bekor qilindi.");
}

async function skipStep(c, draft) {
  if (!OPTIONAL_STEP[draft.step]) {
    return say(c, "Bu savolni o'tkazib bo'lmaydi — javob yozing yoki /bekor qiling.\n\n" + currentQuestionLine(draft));
  }
  if (draft.step === 'img') return finishProject(c, draft, null);
  draft.step = NEXT_STEP[draft.step];
  await saveDraft(draft);
  return say(c, "⏭ O'tkazildi.\n\n" + currentQuestionLine(draft));
}

async function answerDraft(c, draft, text) {
  const step = draft.step;
  const val = String(text || '').trim();
  const data = draft.data || (draft.data = {});

  if (step === 'name') {
    if (val.length < 2) return say(c, 'Nom juda qisqa. Kamida 2 belgi kiriting.');
    if (val.length > 60) return say(c, 'Nom juda uzun (maks. 60 belgi). Qisqartirib yozing.');
    data.name = val;
  } else if (step === 'cat') {
    if (val.length > 60) return say(c, "Kategoriya juda uzun (maks. 60 belgi). Qisqartirib yozing yoki /otkaz qiling.");
    data.cat = val;
  } else if (step === 'status') {
    const key = STATUS_WORDS[val.toLowerCase()];
    if (!key) return say(c, "Iltimos, 1–4 raqamdan birini yoki nomini yozing:\n1 — Live product\n2 — In active development\n3 — Pilot-ready\n4 — Demo");
    data.status = key;
  } else if (step === 'problem') {
    if (val.length > 400) return say(c, "Juda uzun (maks. 400 belgi). Qisqartirib yozing yoki /otkaz qiling.");
    data.problem = val;
  } else if (step === 'solution') {
    if (val.length > 400) return say(c, "Juda uzun (maks. 400 belgi). Qisqartirib yozing yoki /otkaz qiling.");
    data.solution = val;
  } else if (step === 'features') {
    const items = val.split(/[\n;]+/).map(s => s.replace(/^\s*[-•*]\s+/, '').trim()).filter(Boolean);
    if (!items.length) return say(c, "Kamida bitta imkoniyat yozing yoki /otkaz qiling.");
    if (items.length > 10) return say(c, "Ko'p: maksimum 10 ta imkoniyat. Qisqartirib qayta yozing yoki /otkaz qiling.");
    if (items.some(s => s.length > 150)) return say(c, "Har bir imkoniyat maks. 150 belgi bo'lsin. Qayta yozing yoki /otkaz qiling.");
    data.features = items;
  } else if (step === 'tech') {
    const items = val.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    if (!items.length) return say(c, "Kamida bitta texnologiya yozing yoki /otkaz qiling.");
    if (items.length > 16) return say(c, "Ko'p: maksimum 16 ta texnologiya. Qisqartirib qayta yozing yoki /otkaz qiling.");
    if (items.some(s => s.length > 40)) return say(c, "Har bir texnologiya nomi maks. 40 belgi bo'lsin. Qayta yozing yoki /otkaz qiling.");
    data.tech = items;
  } else if (step === 'demo') {
    const u = normUrl(val);
    if (!u) return say(c, "URL noto'g'ri. https:// bilan boshlanadigan havola yozing yoki /otkaz qiling.");
    data.demo = u;
  } else if (step === 'github') {
    const u = normUrl(val);
    if (!u) return say(c, "URL noto'g'ri. Masalan: https://github.com/foydalanuvchi/repo — yoki /otkaz qiling.");
    data.github = u;
  } else if (step === 'img') {
    return say(c, "Bu bosqichda rasm yuboring yoki /otkaz bilan rasmsiz yakunlang.");
  }

  draft.step = NEXT_STEP[step];
  await saveDraft(draft);
  return say(c, currentQuestionLine(draft));
}

async function listProjects() {
  const d = await readData();
  const custom = Array.isArray(d.projects) ? d.projects : [];
  const total = BUILTIN.length + custom.length;
  const lines = ['📁 Loyihalar (jami: ' + total + ')', '', "Asosiy loyihalar (o'chirilmaydi):"];
  BUILTIN.forEach((p, i) => lines.push((i + 1) + '. ' + p.name + ' — ' + p.status));
  lines.push('', "Bot orqali qo'shilganlar:");
  if (!custom.length) lines.push("(hali yo'q)");
  else custom.forEach((p, i) => {
    const st = STATUSES[p && p.status] || 'Demo';
    const extra = [];
    if (p && p.demo) extra.push('demo: ' + p.demo);
    if (p && p.github) extra.push('GitHub: ' + p.github);
    if (p && p.img) extra.push('rasm: bor');
    lines.push((BUILTIN.length + i + 1) + '. ' + ((p && p.name) || '—') + ' — ' + st + (extra.length ? ' (' + extra.join(', ') + ')' : ''));
  });
  lines.push('', 'Yangi loyiha: /loyiha', "O'chirish: /loyiha_ochir <raqam> (5 dan boshlanadi)");
  return lines.join('\n');
}

async function removeProject(n) {
  if (!Number.isInteger(n) || n < 1) return 'Namuna: /loyiha_ochir 5';
  if (n <= BUILTIN.length) {
    return "1–4 — asosiy loyihalar, ularni o'chirib bo'lmaydi.\nBot orqali qo'shilgan loyihalar raqami 5 dan boshlanadi.";
  }
  const out = await edit(x => {
    const arr = Array.isArray(x.projects) ? x.projects : [];
    const idx = n - BUILTIN.length - 1;
    if (idx < 0 || idx >= arr.length) return null;
    const removed = arr.splice(idx, 1)[0];
    return { removed, total: BUILTIN.length + arr.length };
  }, "Bot: loyiha o'chirildi");
  if (!out || !out.removed) return "Bunday raqam yo'q. /loyihalar bilan ro'yxatni ko'ring.";
  const img = out.removed.img;
  if (typeof img === 'string' && /^\/assets\/img\/projects\/[A-Za-z0-9._-]+$/.test(img)) {
    try { await delF(img.replace(/^\//, ''), "Bot: loyiha rasmi o'chirildi"); } catch (_) { }
  }
  return "🗑 O'chirildi: " + (out.removed.name || 'loyiha') + '\n📁 Jami loyihalar: ' + out.total;
}

const HELP = `Portfolyo boti. Buyruqlar:

📷 Rasm yuboring: portfolyo rasmi almashadi
🎵 Audio (mp3) yuboring: playlistga qo'shiladi. Izohga "Nom - Artist" yozsangiz, nomi shunday bo'ladi.

🆕 Loyihalar:
/loyiha: yangi loyiha qo'shish (savol-javob orqali)
/loyihalar: barcha loyihalar ro'yxati va soni
/loyiha_ochir 5: bot orqali qo'shilgan loyihani o'chirish
/otkaz: joriy ixtiyoriy savolni o'tkazib yuborish
/bekor: loyiha qo'shishni bekor qilish

/sertifikat Nom | Izoh: sertifikat qo'shish
/sertifikatlar: ro'yxat
/sertifikat_ochir 2: 2-sertifikatni o'chirish

/qoshiqlar: playlist ro'yxati
/qoshiq_ochir 3: 3-qo'shiqni o'chirish

/stat: tashriflar statistikasi
/xabar on yoki /xabar off: har tashrifda xabar kelishini yoqish/o'chirish
/diag: analitika sozlamalarini tekshirish
/sync: Hostra saytini qo'lda yangilash

Eslatma: o'zgarishlar saytda 1-2 daqiqada ko'rinadi.`;

function draftReminder(draft) {
  return "⏳ Loyiha qo'shish jarayoni tugallanmagan" + (draft.data.name ? ' (' + draft.data.name + ')' : '') +
    ". Avval uni yakunlang yoki /bekor bilan bekor qiling.\n\n" + currentQuestionLine(draft);
}

async function handle(m) {
  const c = m.chat.id;
  const tx = (m.text || '').trim();
  const cmd = tx.split(/\s+/)[0].toLowerCase().replace(/@.*/, '');
  const arg = tx.slice(tx.split(/\s+/)[0].length).trim();

  if (m.photo) {
    const draft = await peekDraft();
    if (draft) {
      if (draft.step !== 'img') {
        return say(c, '📷 Rasm hozir qabul qilinmaydi. Hozirgi bosqich:\n\n' + currentQuestionLine(draft));
      }
      const buf = await dl(m.photo[m.photo.length - 1].file_id);
      const path = PROJECT_IMG_DIR + 'bot-' + projectSlug(draft.data.name || 'loyiha') + '-' + Date.now().toString(36) + '.jpg';
      return finishProject(c, draft, { buf, path: '/' + path });
    }
    const buf = await dl(m.photo[m.photo.length - 1].file_id);
    const f = await getF(PHOTO);
    await putF(PHOTO, buf, 'Bot: portfolyo rasmi yangilandi', f && f.sha);
    await edit(d => { d.v = (d.v || 1) + 1; }, 'Bot: rasm versiyasi');
    return say(c, "✅ Rasm yangilandi. 1-2 daqiqadan keyin saytda ko'rinadi.");
  }

  const doc = m.document || null;
  if (doc && /^image\//i.test(doc.mime_type || '')) {
    const draft = await peekDraft();
    if (!draft) return say(c, "📷 Portfolyo rasmi uchun rasmni oddiy 'Photo' sifatida yuboring.");
    if (draft.step !== 'img') {
      return say(c, '📷 Rasm hozir qabul qilinmaydi. Hozirgi bosqich:\n\n' + currentQuestionLine(draft));
    }
    if (doc.file_size > 10 * 1024 * 1024) return say(c, '⚠️ Rasm 10 MB dan katta. Kichikroq rasm yuboring yoki /otkaz qiling.');
    const buf = await dl(doc.file_id);
    const ext = imageExt(doc.mime_type, doc.file_name);
    const path = PROJECT_IMG_DIR + 'bot-' + projectSlug(draft.data.name || 'loyiha') + '-' + Date.now().toString(36) + '.' + ext;
    return finishProject(c, draft, { buf, path: '/' + path });
  }

  const a = m.audio || (m.document && /audio|mpeg|mp3/i.test((m.document.mime_type || '') + (m.document.file_name || '')) ? m.document : null);
  if (a) {
    const draft = await peekDraft();
    if (draft) return say(c, draftReminder(draft));
    if (a.file_size > 20 * 1024 * 1024) return say(c, "⚠️ Fayl 20 MB dan katta, Telegram bot uni ololmaydi.");
    let t = a.title || (a.file_name || 'Qoshiq').replace(/\.[^.]+$/, ''), ar = a.performer || '';
    if (m.caption) { const p = m.caption.split(' - '); t = p[0].trim(); ar = (p[1] || '').trim(); }
    const path = 'music/' + slug(t) + '.mp3';
    await say(c, '⏳ Yuklanmoqda: ' + t);
    await putF(path, await dl(a.file_id), "Bot: qo'shiq qo'shildi", undefined);
    await edit(d => { d.tracks = d.tracks || []; d.tracks.push({ t, a: ar, s: path }); }, "Bot: playlistga qo'shildi");
    return say(c, "✅ Playlistga qo'shildi: " + t + (ar ? ' - ' + ar : ''));
  }

  /* ---- Loyiha wizardi: tugallanmagan draft bo'lsa, matnli javoblar va buyruqlar ---- */
  const draft = await peekDraft();
  if (draft) {
    if (cmd === '/bekor') return cancelWizard(c);
    if (cmd === '/loyiha') {
      return say(c, "🆕 Loyiha qo'shish allaqachon boshlangan." + (draft.data.name ? '\nLoyiha: ' + draft.data.name : '') + '\n\n' + currentQuestionLine(draft));
    }
    if (cmd === '/otkaz') return skipStep(c, draft);
    if (cmd && cmd[0] === '/') return say(c, draftReminder(draft));
    if (!tx) return;
    return answerDraft(c, draft, tx);
  }

  switch (cmd) {
    case '/start': case '/help': return say(c, HELP);
    case '/loyiha': return startWizard(c);
    case '/loyihalar': return say(c, await listProjects());
    case '/loyiha_ochir': {
      const n = parseInt(arg, 10);
      return say(c, await removeProject(n));
    }
    case '/otkaz': return say(c, "Hozir loyiha qo'shish jarayoni yo'q. Boshlash uchun /loyiha yuboring.");
    case '/bekor': return say(c, "Hozir faol loyiha qo'shish jarayoni yo'q.");
    case '/sertifikat': {
      const [t, d] = arg.split('|').map(s => s.trim());
      if (!t) return say(c, 'Namuna: /sertifikat Ingliz tili IELTS | 7.0 ball');
      await edit(x => { x.certs = x.certs || []; x.certs.push({ t, d: d || '' }); }, "Bot: sertifikat qo'shildi");
      return say(c, "✅ Qo'shildi: " + t);
    }
    case '/sertifikatlar': { const d = await readData(); return say(c, list(d.certs || [], x => x.t + (x.d ? ' (' + x.d + ')' : ''))); }
    case '/sertifikat_ochir': {
      const n = parseInt(arg, 10);
      const r = await edit(x => (x.certs && x.certs[n - 1]) ? x.certs.splice(n - 1, 1)[0] : null, "Bot: sertifikat o'chirildi");
      return say(c, r ? "🗑 O'chirildi: " + r.t : "Bunday raqam yo'q. /sertifikatlar bilan ro'yxatni ko'ring.");
    }
    case '/qoshiqlar': { const d = await readData(); return say(c, list(d.tracks || [], x => x.t + (x.a ? ' - ' + x.a : ''))); }
    case '/qoshiq_ochir': {
      const n = parseInt(arg, 10);
      const r = await edit(x => (x.tracks && x.tracks[n - 1]) ? x.tracks.splice(n - 1, 1)[0] : null, "Bot: qo'shiq o'chirildi");
      if (!r) return say(c, "Bunday raqam yo'q. /qoshiqlar bilan ro'yxatni ko'ring.");
      if (/^music\//.test(r.s)) await delF(r.s, "Bot: qo'shiq fayli o'chirildi");
      return say(c, "🗑 O'chirildi: " + r.t);
    }
    case '/xabar': {
      if (arg === 'off') await rd(['SET', 'notify:off', '1']); else await rd(['DEL', 'notify:off']);
      return say(c, arg === 'off' ? "🔕 Tashrif xabarlari o'chirildi (statistika davom etadi)." : '🔔 Tashrif xabarlari yoqildi.');
    }
    case '/stat': {
      const keys = [0, 1, 2, 3, 4, 5, 6].map(i => day(i));
      const vals = await rd(['MGET', ...keys.map(k => 'visits:' + k)]);
      const uniq = await rd(['GET', 'uniq:total']), tot = await rd(['GET', 'visits:total']);
      const hv = (await rd(['HGETALL', 'hv'])) || [], hosts = [];
      for (let i = 0; i < hv.length; i += 2) hosts.push(hv[i] + ': ' + hv[i + 1]);
      return say(c, '📊 Statistika\n\nBugun: ' + (vals[0] || 0) + '\n\nOxirgi 7 kun:\n' +
        keys.map((k, i) => k.slice(5) + ': ' + (vals[i] || 0)).join('\n') +
        '\n\nJami tashrif: ' + (tot || 0) + '\nNechta odam ko\'rgan: ' + (uniq || 0) +
        (hosts.length ? '\n\nDomenlar bo\'yicha (yangi hisob):\n' + hosts.join('\n') : ''));
    }
    case '/sync': { await say(c, '⏳ Hostra yangilanmoqda...'); return say(c, '🌐 ' + (await syncHostra(true))); }
    case '/diag': return say(c, await diag());
    default: return say(c, "Tushunmadim. /help ni bosing.");
  }
}

module.exports = async (req, res) => {
  const E = process.env;
  if (req.method === 'GET') { // brauzerda tekshirish uchun: faqat true/false va GitHub holati ko'rsatiladi, maxfiy qiymatlar emas
    return res.status(200).json({ bot_token: !!E.BOT_TOKEN, owner_id: !!E.OWNER_ID, webhook_secret: !!E.WEBHOOK_SECRET, github: !!(E.GITHUB_REPO && E.GITHUB_TOKEN), github_check: await ghCheck(), redis: !!(E.UPSTASH_REDIS_REST_URL || E.KV_REST_API_URL), hostra: !!(E.HOSTRA_DEPLOY_URL && E.HOSTRA_SECRET) });
  }
  if (!E.WEBHOOK_SECRET || req.headers['x-telegram-bot-api-secret-token'] !== E.WEBHOOK_SECRET) return res.status(401).end();
  const m = (req.body || {}).message;
  dirty = false;
  try { if (m && m.from && m.from.id === OWNER) await handle(m); }
  catch (e) { try { await say(m.chat.id, '⚠️ Xato: ' + e.message); } catch (_) { } }
  if (dirty) await syncHostra(false); // GitHub'ga yozilgan bo'lsa, Hostra'ga ham xabar beramiz
  res.status(200).end();
};
