/** 角色页可能是重定向（Bill Overbeck → William "Bill" Overbeck），先解析出真身 */
async function resolveTitle(title) {
  const j = await api({ action: 'query', titles: title, redirects: '1' });
  const page = j.query?.pages?.[0];
  if (!page || page.missing) return title;
  return page.title ?? title;
}

/** 按名字在 File 命名空间里找 Adept 成就图标 */
async function findAdeptFile(nameEn) {
  const key = (nameEn ?? '').replace(/^The\s+/i, '').split(/[\s']/)[0];
  for (const q of [`adept ${key}`, `Ach adept ${key}`, `adept`]) {
    const u = new URL(API);
    u.searchParams.set('action', 'query');
    u.searchParams.set('format', 'json');
    u.searchParams.set('formatversion', '2');
    u.searchParams.set('list', 'search');
    u.searchParams.set('srnamespace', '6');
    u.searchParams.set('srlimit', '10');
    u.searchParams.set('srsearch', q);
    const j = await (await fetch(u, { headers: UA })).json();
    if (j.error) continue;
    const hit = (j.query?.search ?? [])
      .map((x) => x.title)
      .find((t) => /^File:Ach[_ ]adept/i.test(t) && new RegExp(key, 'i').test(t));
    if (hit) return hit.replace(/^File:/, '').replace(/ /g, '_');
  }
  return null;
}

/**
 * 导入「人类简介」——每个逃生者一段（技能分区之前展示）
 *
 * 内容分工：
 *   · 图标：wiki 上该角色 **Achievements 里的 Adept** 图标（`Ach_adept<Name>.jpg`）
 *   · 正文：wiki 角色页 **Overview** 小节的**第一段**
 *   · 中文：由 `scripts/data/profile-zh.json` 提供（key = ownerId）。
 *     缺失时先把英文原文写进数据并标 `needsZh: true`，等翻译补上再跑一次。
 *
 * 落在 `public/data/profiles/{ownerId}.json`，只有逃生者有（杀手用的是「能力」）。
 *
 * 用法：node scripts/import-profiles.mjs [--force]
 *   --force  重新抓取正文与图标（默认已存在就跳过）
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const API = 'https://deadbydaylight.wiki.gg/api.php';
const UA = { 'User-Agent': 'dbd-tool/0.1 (personal non-commercial archive)' };
const WEBP_OPTIONS = { nearLossless: true, quality: 60, effort: 6 };

const DATA = path.resolve('public/data');
const PROFILE_DIR = path.join(DATA, 'profiles');
const ICON_DIR = path.resolve('public/icons');
const ZH_PATH = path.resolve('scripts/data/profile-zh.json');
const FORCE = process.argv.includes('--force');

const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

async function api(params) {
  const u = new URL(API);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set('format', 'json');
  u.searchParams.set('formatversion', '2');
  for (let i = 0; i < 4; i++) {
    const j = await (await fetch(u, { headers: UA, signal: AbortSignal.timeout(90000) })).json();
    if (!j.error) return j;
    await sleep(2500 * (i + 1));
  }
  throw new Error(`wiki API 失败: ${JSON.stringify(params)}`);
}

const clean = (h) =>
  h
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(tr|p|li|h2|h3|h4|div)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/\n{2,}/g, '\n')
    .trim();

/** 从页面 HTML 里取 Overview 小节的前两段 */
function overviewParagraphs(html) {
  const m = html.match(/id="Overview"[^>]*>[\s\S]*?<\/h2>|>Overview<[\s\S]*?<\/h2>/i);
  const from = m ? html.indexOf(m[0]) : -1;
  const region = from >= 0 ? html.slice(from) : html;
  const paras = [...region.matchAll(/<p>([\s\S]*?)<\/p>/gi)]
    .map((x) => clean(x[1]).replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return paras.slice(0, 2);
}

/**
 * 图标文件名和角色名对不上的，硬编在这里（key = wiki 重定向解析后的真名）。
 * 目前只有一组：**the Troupe**（Aestri Yazar & Baermar Uraz 是双人逃生者，
 * 但图标叫 `SurvivorTroupe.png`，姓名里一个词都对不上）。
 */
const SURVIVOR_ICON_ALIASES = {
  'Aestri Yazar & Baermar Uraz': 'SurvivorTroupe.png',
};

/**
 * 找该角色的**透明图标** `Survivor<名字>.png`。
 * 不依赖页面图片列表（那个只返回前 50 张，容易漏），直接按文件名候选去查：
 * 用 wiki 上的真名（重定向解析后）取首词/尾词做候选，再按「尾词 +2 / 首词 +1」打分，
 * 这样 David King 与 David Tapp 能靠姓氏区分开。
 */
async function resolveSurvivorIconFile(resolvedTitle) {
  const alias = SURVIVOR_ICON_ALIASES[resolvedTitle?.trim()];
  if (alias) return alias;

  // 花引号（“B ill”）、变音符号都要先归一化，否则 `William “Bill” Overbeck`
  // 会被拆成带引号的一段，`SurvivorBill.png` 永远匹配不上
  const normTitle = (resolvedTitle ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[“”„‟"«»]/g, ' ')
    .replace(/[‘’]/g, "'");
  const words = normTitle
    .replace(/^The\s+/i, '')
    .split(/[\s']+/)
    .filter(Boolean);
  if (!words.length) return null;

  const cands = [];
  for (const w of words) {
    cands.push(`Survivor${w}.png`);
    cands.push(`Survivor${w.replace(/[^A-Za-z0-9-]/g, '')}.png`);
  }
  cands.push(`Survivor${words.join('')}.png`);

  const uniq = [...new Set(cands)];
  const j = await api({
    action: 'query',
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '256',
    titles: uniq.slice(0, 40).map((c) => `File:${c}`).join('|'),
  });
  let best = null;
  let bestScore = 0;
  for (const p of j.query?.pages ?? []) {
    if (p.missing) continue;
    const name = p.title.replace(/^File:/, '').replace(/ /g, '_');
    const key = name.replace(/^Survivor/i, '').replace(/\.png$/i, '').toLowerCase();
    let score = 0;
    words.forEach((w, i) => {
      const weight = i === words.length - 1 ? 2 : 1;
      const lw = w.toLowerCase();
      if (key === lw) score += 3 * weight;
      else if (key.includes(lw) || lw.includes(key)) score += 1 * weight;
    });
    if (score > bestScore) {
      best = name;
      bestScore = score;
    }
  }
  return best;
}

/**
 * 兜底：按关键词搜 File 命名空间（搜索不区分大小写，能命中 `SurvivorYun-Jin.png` 这种大小写不规整的）。
 * 关键词从名字里逐个词取前缀（Ashley → Ashl → Ash），因为
 * `Ashley J. Williams` 对应的图标叫 `SurvivorAsh.png`。
 */
async function searchSurvivorIcon(...words) {
  const terms = [];
  for (const w of words) {
    const clean = w.replace(/[^A-Za-z0-9-]/g, '');
    for (const len of [clean.length, 5, 4, 3]) {
      if (len >= 3 && clean.length >= len) terms.push(`Survivor${clean.slice(0, len)}`);
    }
  }
  for (const term of [...new Set(terms)].slice(0, 6)) {
    const u = new URL(API);
    u.searchParams.set('action', 'query');
    u.searchParams.set('format', 'json');
    u.searchParams.set('formatversion', '2');
    u.searchParams.set('list', 'search');
    u.searchParams.set('srnamespace', '6');
    u.searchParams.set('srlimit', '10');
    u.searchParams.set('srsearch', term);
    const j = await (await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) })).json();
    if (j.error) continue;
    const hit = (j.query?.search ?? [])
      .map((x) => x.title)
      .find((t) => /^File:Survivor.*\.png$/i.test(t));
    if (hit) return hit.replace(/^File:/, '').replace(/ /g, '_');
    await sleep(500);
  }
  return null;
}


/**
 * 从页面的图片列表里挑**透明角色图标** `Survivor<名字>.png`。
 * 按与角色名的匹配度打分（双向包含匹配，因为 `Ashley J. Williams` 对应的是 `SurvivorAsh.png`）：
 * 完全相等 +3、互相包含 +1，权重上偏袒姓氏（尾词）。
 */
async function pickIconFromPage(title) {
  const j = await api({ action: 'query', prop: 'images', imlimit: '500', titles: title });
  const page = j.query?.pages?.[0];
  const files = (page?.images ?? []).map((x) => x.title);
  const words = (title ?? '')
    .replace(/^The\s+/i, '')
    .split(/[\s'&]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());

  let best = null;
  let bestScore = 0;
  for (const f of files) {
    if (!/^File:Survivor.*\.png$/i.test(f)) continue;
    const name = f.replace(/^File:/, '');
    const key = name.replace(/^Survivor/i, '').replace(/\.png$/i, '').toLowerCase();
    let score = 0;
    words.forEach((w, i) => {
      const weight = i === words.length - 1 ? 2 : 1;
      if (key === w) score += 3 * weight;
      else if (key.includes(w) || w.includes(key)) score += 1 * weight;
    });
    if (score > bestScore) {
      best = name.replace(/ /g, '_');
      bestScore = score;
    }
  }
  return best;
}

/** 下载成就图标（jpg/png 都行） */
async function ensureIcon(fileName, ownerId) {
  if (!fileName) return null;
  const j = await api({
    action: 'query',
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '256',
    titles: `File:${fileName}`,
  });
  const p = j.query?.pages?.[0];
  const url = p?.imageinfo?.[0]?.thumburl ?? p?.imageinfo?.[0]?.url ?? null;
  if (!url || p?.missing) return null;
  const webpName = `${path.parse(fileName).name}.webp`;
  const dest = path.join(ICON_DIR, webpName);
  if (FORCE || !fs.existsSync(dest)) {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
    if (!r.ok) return null;
    const webp = await sharp(Buffer.from(await r.arrayBuffer()), { failOn: 'none' })
      .resize(256, 256, { fit: 'inside' })
      .webp(WEBP_OPTIONS)
      .toBuffer();
    fs.writeFileSync(dest, webp);
    console.log(`  (下载图标) ${webpName} ${(webp.length / 1024).toFixed(1)}KB`);
    await sleep(600);
  }
  void ownerId;
  return `/icons/${webpName}`;
}

/**
 * 图标归一化：**裁掉透明留白，再把内容等比放大到 240×240，四周补 8px**
 * （最终 256×256）。
 *
 * 为什么必须做：wiki 上各种透明图的留白比例差得很远 —— 有的主体顶满画布、
 * 有的只有画布一半（在 96px 的格子里就显小一圈）。统一按「内容占比」缩放之后，
 * 55 张在卡片里的视觉大小才一致。
 *
 * 幂等：已经归一化过的图再跑一次结果不变（先 trim 掉补的 8px，再放大回 240）。
 */
async function normalizeIcon(iconPath) {
  const file = path.join('public', iconPath.replace(/^\//, ''));
  if (!fs.existsSync(file)) return;
  // ⚠️ Windows 上 libvips 会按内存映射持有输入文件，直接往同一路径写会失败，
  // 所以先读进 Buffer，再写临时文件、最后原子替换。
  const buf = fs.readFileSync(file);
  const meta = await sharp(buf).metadata();
  if (meta.width === 256 && meta.height === 256) {
    const trimmed = await sharp(buf).trim({ threshold: 1 }).toBuffer();
    const m2 = await sharp(trimmed).metadata();
    // 竖构图缩到 240 后是 187×240 这种，长边约等于 240 就是我们的规格。
    // 给 ±4px 容差：WebP 的有损编码会让边缘 alpha 抖 1~2px，卡死会导致每次都重编码。
    if (Math.abs(Math.max(m2.width, m2.height) - 240) <= 4) return;
  }
  const webp = await sharp(buf)
    .ensureAlpha()
    .trim({ threshold: 1 })
    .resize(240, 240, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: 8, bottom: 8, left: 8, right: 8, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp(WEBP_OPTIONS)
    .toBuffer();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, webp);
  fs.renameSync(tmp, file);
  console.log(`  (归一化) ${path.basename(file)} ${(webp.length / 1024).toFixed(1)}KB`);
}

/**
 * 把成就徽章的**背景抠掉**。
 * 之前只按色差抠，边缘那圈深棕没清干净；现在先用**从边框出发的洪泛填充**
 * 把与背景连通的整片区域吃掉（这样徽章内部的深色不会被误伤），
 * 再对边界做软边过渡。
 */
async function badgeWithoutBackground(badgeWebpPath) {
  const dest = path.join(ICON_DIR, `${path.parse(badgeWebpPath).name}_nobg.webp`);
  const { data, info } = await sharp(badgeWebpPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;

  // 底色 = 边框一圈像素的中位色
  const samples = [];
  for (let x = 0; x < W; x++) {
    for (const y of [0, H - 1]) {
      const i = (y * W + x) * 4;
      samples.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  const med = (k) => samples.map((s) => s[k]).sort((a, b) => a - b)[Math.floor(samples.length / 2)];
  const bg = [med(0), med(1), med(2)];
  const dist = (i) =>
    Math.max(Math.abs(data[i] - bg[0]), Math.abs(data[i + 1] - bg[1]), Math.abs(data[i + 2] - bg[2]));

  // 1) 洪泛填充：从四边出发，把「与底色足够接近」且连通的像素标为背景
  const TOL = 44;
  const isBg = new Uint8Array(W * H);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const p = y * W + x;
    if (isBg[p]) return;
    if (dist(p * 4) > TOL) return;
    isBg[p] = 1;
    stack.push(p);
  };
  for (let x = 0; x < W; x++) {
    push(x, 0);
    push(x, H - 1);
  }
  for (let y = 0; y < H; y++) {
    push(0, y);
    push(W - 1, y);
  }
  while (stack.length) {
    const p = stack.pop();
    const x = p % W;
    const y = (p - x) / W;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }

  // 2) 落 alpha：背景像素全透明；非背景里靠近底色的（孤立暗点）也给软边
  for (let p = 0; p < W * H; p++) {
    const i = p * 4;
    if (isBg[p]) {
      data[i + 3] = 0;
      continue;
    }
    const d = dist(i);
    const a = d <= 14 ? 0.25 : d >= 40 ? 1 : 0.25 + (0.75 * (d - 14)) / 26;
    data[i + 3] = Math.round(data[i + 3] * a);
  }

  const webp = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .trim({ threshold: 1 })
    .resize(240, 240, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: 8, bottom: 8, left: 8, right: 8, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp(WEBP_OPTIONS)
    .toBuffer();
  fs.writeFileSync(dest, webp);
  console.log(`  (抠底) ${path.basename(dest)} ${(webp.length / 1024).toFixed(1)}KB`);
  return `/icons/${path.basename(dest)}`;
}

const zh = fs.existsSync(ZH_PATH) ? JSON.parse(fs.readFileSync(ZH_PATH, 'utf8')) : {};

const ownersFile = JSON.parse(fs.readFileSync(path.join(DATA, 'owners.json'), 'utf8'));
const survivors = ownersFile.owners.filter((o) => o.side === 'survivor' && !o.pseudo);
console.log(`逃生者 ${survivors.length} 位`);

fs.mkdirSync(PROFILE_DIR, { recursive: true });
let written = 0;
let noIcon = 0;
let noZh = 0;
const missingZh = [];

for (const o of survivors) {
  const dest = path.join(PROFILE_DIR, `${o.id}.json`);
  const cached = !FORCE && fs.existsSync(dest) ? JSON.parse(fs.readFileSync(dest, 'utf8'))[0] : null;

  let en = cached?.en ?? '';
  let en2 = cached?.en2 ?? '';
  let icon = cached?.icon ?? null;
  let iconFile = cached?.iconFile ?? null;

  // 图标：透明角色图标优先；缓存里如果已经是 Survivor* 就不再重查
  if (!icon || !/\/icons\/Survivor/i.test(icon)) {
    const title = await resolveTitle(o.nameEn ?? o.name);
    let file = await resolveSurvivorIconFile(title);
    if (!file) file = await pickIconFromPage(title);
    if (!file) {
      const words = `${title} ${o.nameEn ?? ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[\s'“”"&]+/).filter(Boolean);
      file = await searchSurvivorIcon(...words.slice(0, 3));
    }
    if (file) {
      iconFile = file;
      icon = await ensureIcon(file, o.id);
    }
    await sleep(400);
  }

  if (!en || !en2) {
    // 页面可能是重定向（Bill Overbeck → William "Bill" Overbeck），先解析真身
    const title = await resolveTitle(o.nameEn ?? o.name);
    const page = await api({ action: 'parse', prop: 'text|images', page: title });
    if (!page.error) {
      const paras = overviewParagraphs(page.parse?.text ?? '');
      if (!en) en = paras[0] ?? '';
      if (!en2) en2 = paras[1] ?? '';
    }
    await sleep(700);
  }

  /**
   * 还没有 `Survivor*.png` 的几位：用 Adept 成就徽章**抠掉深棕底**当透明图标。
   * 抠底做一次就落盘成 `<原文件名>_nobg.webp`，之后直接复用。
   */
  if (!icon || !/\/icons\/Survivor/i.test(icon)) {
    const badgeFile = await findAdeptFile(o.nameEn ?? o.name);
    const badgeIcon = await ensureIcon(badgeFile, o.id);
    if (badgeIcon) {
      const noBg = await badgeWithoutBackground(path.join('public', badgeIcon.replace(/^\//, '')));
      if (noBg) icon = noBg;
    }
  }
  if (!icon) noIcon++;

  // 无条件归一化：裁透明留白 → 内容放大到 240 → 四周补 8px（最终 256 见方）
  if (icon && !/_nobg\.webp$/.test(icon)) await normalizeIcon(icon);

  // 中文：profile-zh.json 里可以是字符串（一段）或数组（两段）
  const zhRaw = zh[o.id] ?? null;
  const zhList = Array.isArray(zhRaw) ? zhRaw : zhRaw ? [zhRaw] : [];
  if (!zhList.length) {
    noZh++;
    missingZh.push(`${o.id} ${o.name}`);
  }

  const entry = {
    id: `profile:${o.id}`,
    kind: 'profile',
    ownerId: o.id,
    title: o.name,
    titleEn: o.nameEn ?? null,
    description: zhList.length ? zhList : [en, en2].filter(Boolean),
    ...(en && !zhList.length ? { needsZh: true } : {}),
    ...(en ? { en } : {}),
    ...(en2 ? { en2 } : {}),
    ...(iconFile ? { iconFile } : {}),
    icon,
    glyph: 0,
    confidence: 1,
  };
  fs.writeFileSync(dest, JSON.stringify([entry]) + '\n');
  written++;
}

console.log(`\n写出 ${written} 份；缺图标 ${noIcon}；缺中文 ${noZh}`);
if (missingZh.length) console.log(`  待翻译：${missingZh.join(', ')}`);

// 自检：归一化之后所有简介图标都该是 256×256。漏网的多半是 raw 小图直接落了盘
// （wiki 上的 SurvivorTroupe.png 只有 64×64），这种在卡片里会明显比别的小一圈。
const wrongSize = [];
for (const f of fs.readdirSync(PROFILE_DIR).filter((n) => n.endsWith('.json'))) {
  const [p] = JSON.parse(fs.readFileSync(path.join(PROFILE_DIR, f), 'utf8'));
  if (!p.icon) continue;
  const file = path.join('public', p.icon.replace(/^\//, ''));
  if (!fs.existsSync(file)) continue;
  const m = await sharp(file).metadata();
  if (m.width !== 256 || m.height !== 256) wrongSize.push(`${p.ownerId} ${m.width}×${m.height}`);
}
if (wrongSize.length) {
  console.log(`  ⚠ 图标尺寸不对（应为 256×256）：${wrongSize.join(', ')}`);
} else {
  console.log('  图标尺寸自检：全部 256×256');
}
console.log('\n完成。记得跑 npm run check。');
