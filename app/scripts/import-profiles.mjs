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
 * 找该角色的**透明图标** `Survivor<名字>.png`。
 * 不依赖页面图片列表（那个只返回前 50 张，容易漏），直接按文件名候选去查：
 * 用 wiki 上的真名（重定向解析后）取首词/尾词做候选，再按「尾词 +2 / 首词 +1」打分，
 * 这样 David King 与 David Tapp 能靠姓氏区分开。
 */
async function resolveSurvivorIconFile(resolvedTitle) {
  const words = (resolvedTitle ?? '')
    .replace(/^The\s+/i, '')
    .split(/[\s']+/)
    .filter(Boolean);
  if (!words.length) return null;
  const first = words[0];
  const last = words[words.length - 1];
  const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const cands = [...new Set([`Survivor${first}`, `Survivor${strip(first)}`, `Survivor${last}`, `Survivor${strip(last)}`])].map(
    (n) => `${n}.png`,
  );

  const j = await api({
    action: 'query',
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '256',
    titles: cands.map((c) => `File:${c}`).join('|'),
  });
  let best = null;
  let bestScore = 0;
  for (const p of j.query?.pages ?? []) {
    if (p.missing) continue;
    const name = p.title.replace(/^File:/, '').replace(/ /g, '_');
    const key = name.replace(/^Survivor/i, '').replace(/\.png$/i, '').toLowerCase();
    let score = 0;
    if (key.includes(last.toLowerCase())) score += 2;
    if (key.includes(first.toLowerCase())) score += 1;
    if (score > bestScore) {
      best = name;
      bestScore = score;
    }
  }
  return best;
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
    iiurlwidth: '128',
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
      .resize(128, 128, { fit: 'cover' })
      .webp(WEBP_OPTIONS)
      .toBuffer();
    fs.writeFileSync(dest, webp);
    console.log(`  (下载图标) ${webpName} ${(webp.length / 1024).toFixed(1)}KB`);
    await sleep(600);
  }
  void ownerId;
  return `/icons/${webpName}`;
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

  // 透明图标实在没有（或还没抓到），退回角色总览用的那张抠图 / Adept 成就图
  if (!icon) {
    icon = `/icons/chars/${o.id}.webp`;
    const cacheFile = path.join(ICON_DIR, `${o.id}.webp`);
    if (!fs.existsSync(cacheFile) && !fs.existsSync(path.join(ICON_DIR, 'chars', `${o.id}.webp`))) {
      // 连抠图都没有时才退回成就徽章
      const badge = await findAdeptFile(o.nameEn ?? o.name);
      const badgeIcon = await ensureIcon(badge, o.id);
      if (badgeIcon) icon = badgeIcon;
    }
  }
  if (!icon) noIcon++;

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
console.log('\n完成。记得跑 npm run check。');
