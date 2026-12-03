/**
 * 手工补回「劳丽·斯特罗德」（Laurie Strode）—— Halloween 章节的逃生者
 *
 * 为什么手工补：Halloween 章节 2026-01 下架后，迷雾笔记把她整条移除了
 * （`perks.site.json` 里连 owner 都没有了），但仍有大量玩家拥有她，
 * 站内名册因此缺一位，人类侧数量也对不上游戏。
 *
 * 这次补：
 *   1. `owners.json` 插入劳丽（排在 妮娅·卡尔森 之后）
 *   2. `perks/survivor.json` 新增她的 3 条技能
 *   3. 头像 + 3 个技能图标从 dbd wiki 下载（200px / 128px，转 WebP）
 *   4. 顺手把「比尔 → 埃斯」的顺序对调（游戏内名册里埃斯在前）
 *
 * ⚠️ 三条技能的**正文暂时留空**（详情里显示「描述待补录」）：
 * 中文文案要用游戏内原文，不能自己翻。补文案时直接改这个脚本里的
 * `description` 数组再跑一遍即可。
 *
 * 幂等：角色/技能已存在就不会重复插入；图标已存在则跳过（`--force` 强制重下）。
 * 用法：node scripts/patch-laurie.mjs [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { pinyin } from 'pinyin-pro';

const API = 'https://deadbydaylight.wiki.gg/api.php';
const UA = { 'User-Agent': 'dbd-tool/0.1 (personal non-commercial archive)' };
/** 与 scripts/to-webp.mjs 的 ICON_WEBP / PORTRAIT_WEBP 保持一致 */
const WEBP_OPTIONS = { nearLossless: true, quality: 60, effort: 6 };

const DATA = path.resolve('public/data');
const ICON_DIR = path.resolve('public/icons');
const CHAR_DIR = path.resolve('public/icons/chars');
const FORCE = process.argv.includes('--force');

/* ---------- 字段工具（与 import-dbd.mjs 保持一致） ---------- */
const clean = (s) => s.toLowerCase().replace(/ü/g, 'v').replace(/[^a-z0-9]/g, '');
function keys(text) {
  const full = pinyin(text, { toneType: 'none', type: 'array', nonZh: 'consecutive' });
  const first = pinyin(text, { pattern: 'first', toneType: 'none', type: 'array', nonZh: 'consecutive' });
  return { pinyin: clean(full.join('')), initials: clean(first.join('')) };
}
/** 稳定小整数，用于无图标时的占位形状 */
function hashGlyph(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 8;
}

const read = (rel) => JSON.parse(fs.readFileSync(path.join(DATA, rel), 'utf8'));
const write = (rel, obj) => fs.writeFileSync(path.join(DATA, rel), JSON.stringify(obj) + '\n');

/* ---------- 本次补的内容 ---------- */
const ID = 's-55';
const NAME = '劳丽·斯特罗德';
const NAME_EN = 'Laurie Strode';
/**
 * 人类名册里这四位的相对顺序：妮娅 → 比尔 → 劳丽 → 埃斯。
 * 脚本会把它们从数组里摘出来、按这个顺序放回原来的位置（幂等）。
 */
const ORDER = ['s-05', 's-06', 's-55', 's-07'];

/** wiki 上的角色立绘（Category:Character Selection Icons 里，200px 抠图） */
const PORTRAIT_FILE = 'S06 LaurieStrode Portrait.png';

/**
 * 三条技能。
 *
 * `descFrom` 指向**通用技能里同效果的「无版权版本」**：Halloween 下架后，
 * 这三个效果被 Behaviour 换名重发进了通用池（名字变了、效果没变）：
 *
 *   最后的生还者 Sole Survivor   → 活到最后（Down to the Last）
 *   果断反击     Decisive Strike → 求生意志（Will to Live）
 *   魂牵梦绕     Object of Obsession → 心系彼此（Bound by Obsession）
 *
 * 所以正文直接复用它们的中文描述（同一效果，官方中文），
 * 不自己翻译、也不把那三条的 flavor 搬过来（那是无版权版的署名）。
 */
const PERKS = [
  {
    title: '最后的生还者',
    titleEn: 'Sole Survivor',
    icon: 'IconPerks_soleSurvivor.png',
    descFrom: '活到最后',
  },
  {
    title: '果断反击',
    titleEn: 'Decisive Strike',
    icon: 'IconPerks_decisiveStrike.png',
    descFrom: '求生意志',
  },
  {
    title: '魂牵梦绕',
    titleEn: 'Object of Obsession',
    icon: 'IconPerks_objectOfObsession.png',
    descFrom: '心系彼此',
  },
];

/* ---------- wiki 工具 ---------- */
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

async function api(params) {
  const u = new URL(API);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set('format', 'json');
  u.searchParams.set('formatversion', '2');
  for (let i = 0; i < 4; i++) {
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) });
    const j = await r.json();
    if (!j.error) return j;
    // wiki.gg 会限流，退避重试
    await sleep(2500 * (i + 1));
  }
  throw new Error(`API 失败: ${JSON.stringify(params)}`);
}

/** 取文件的可下载 URL（给宽就取缩略图） */
async function fileUrl(file, width) {
  const q = { action: 'query', prop: 'imageinfo', iiprop: 'url', titles: `File:${file}` };
  if (width) q.iiurlwidth = String(width);
  const j = await api(q);
  const p = j.query?.pages?.[0];
  if (!p || p.missing) return null;
  return p.imageinfo?.[0]?.thumburl ?? p.imageinfo?.[0]?.url ?? null;
}

async function downloadWebp(file, dest, width) {
  if (!FORCE && fs.existsSync(dest)) {
    console.log(`  (已存在) ${path.basename(dest)}`);
    return;
  }
  const url = await fileUrl(file, width);
  if (!url) throw new Error(`找不到文件: ${file}`);
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const png = Buffer.from(await r.arrayBuffer());
  const webp = await sharp(png, { failOn: 'none' }).webp(WEBP_OPTIONS).toBuffer();
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, webp);
  console.log(`  (下载) ${path.basename(dest)} ${(webp.length / 1024).toFixed(1)}KB`);
  await sleep(800);
}

/* ---------- 1. 图片 ---------- */
console.log('=== 1. 头像与技能图标 ===');
await downloadWebp(PORTRAIT_FILE, path.join(CHAR_DIR, `${ID}.webp`), 200);
for (const p of PERKS) {
  await downloadWebp(p.icon, path.join(ICON_DIR, p.icon.replace(/\.png$/i, '.webp')));
}

/* ---------- 2. owners.json：插入角色 + 摆正这四位的顺序 ---------- */
console.log('\n=== 2. owners.json ===');
const ownersFile = read('owners.json');
const owners = ownersFile.owners;

// 2a. 角色：没有才插（先插到妮娅后面，位置由 2b 统一摆）
if (owners.some((o) => o.id === ID)) {
  console.log(`  角色：${NAME} 已存在`);
} else {
  const k = keys(NAME);
  const at = owners.findIndex((o) => o.id === ORDER[0]);
  owners.splice(at >= 0 ? at + 1 : owners.length, 0, {
    id: ID,
    side: 'survivor',
    nameEn: NAME_EN,
    name: NAME,
    avatar: `/icons/chars/${ID}.webp`,
    counts: { perk: PERKS.length, addon: 0 },
    pinyin: k.pinyin,
    initials: k.initials,
  });
  console.log(`  角色：插入 ${NAME}（${ID}）`);
}

// 2b. 顺序：把 ORDER 里这四位摘出来，按期望顺序放回第一位所在的位置
const anchor = owners.findIndex((o) => o.id === ORDER[0]);
const picked = ORDER.map((id) => owners.find((o) => o.id === id)).filter(Boolean);
if (picked.length === ORDER.length && anchor >= 0) {
  const idxs = ORDER.map((id) => owners.findIndex((o) => o.id === id)).sort((a, b) => b - a);
  for (const i of idxs) owners.splice(i, 1);
  owners.splice(anchor, 0, ...picked);
  console.log(`  顺序：${picked.map((o) => o.name).join(' → ')}`);
} else {
  console.log('  ⚠️ 顺序：这四位没凑齐，跳过重排');
}

ownersFile.version = ownersFile.version.includes('laurie')
  ? ownersFile.version
  : ownersFile.version + '+laurie';
write('owners.json', ownersFile);

/* ---------- 3. perks/survivor.json ---------- */
console.log('\n=== 3. perks/survivor.json ===');
const perks = read('perks/survivor.json');
let added = 0;
let updated = 0;
for (const p of PERKS) {
  // 正文复用通用池里同效果那三条的中文描述
  const src = perks.find((x) => x.ownerId === 'universal' && x.title === p.descFrom);
  if (!src) throw new Error(`找不到通用技能「${p.descFrom}」，无法复用描述`);
  const description = src.description;

  const exist = perks.find((x) => x.ownerId === ID && x.titleEn === p.titleEn);
  if (exist) {
    if (JSON.stringify(exist.description) !== JSON.stringify(description)) {
      exist.description = description;
      updated++;
    }
    continue;
  }
  const k = keys(p.title);
  perks.push({
    id: `perk:survivor-${p.titleEn.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    kind: 'perk',
    ownerId: ID,
    title: p.title,
    titleEn: p.titleEn,
    description,
    icon: `/icons/${p.icon.replace(/\.png$/i, '.webp')}`,
    glyph: hashGlyph(p.title),
    confidence: 1,
    source: `https://deadbydaylight.wiki.gg/wiki/${encodeURIComponent(p.titleEn.replace(/ /g, '_'))}`,
    pinyin: k.pinyin,
    initials: k.initials,
  });
  added++;
}
write('perks/survivor.json', perks);
console.log(`  技能：新增 ${added} 条、更新 ${updated} 条（共 ${perks.length} 条）`);

console.log('\n完成。记得跑 npm run check 自检产物。');
