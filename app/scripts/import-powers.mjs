/**
 * 导入「杀手能力」（power）——每个杀手一项，落在 `public/data/powers/{ownerId}.json`
 *
 * 分工：
 *   · **中文正文 + 名称**：取自迷雾笔记 `killer-addons.site.json` 里每个模块的 `power`
 *     （它已经带完整中文描述，数值也在句子里）
 *   · **英文名 + 图标**：取自 dbd wiki，图标名形如 `IconPowers_trap.png` /
 *     `T_UI_iconPowers_stalker.png`（后者要去前缀），落盘统一成 `/icons/<wiki 文件名>.webp`
 *
 * 用法：node scripts/import-powers.mjs [--force]   （--force 重下图标）
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { pinyin } from 'pinyin-pro';

const API = 'https://deadbydaylight.wiki.gg/api.php';
const SRC = 'https://dbdwiki.com/data/dbd/killer-addons.site.json';
const UA = { 'User-Agent': 'dbd-tool/0.1 (personal non-commercial archive)' };
const WEBP_OPTIONS = { nearLossless: true, quality: 60, effort: 6 };

const DATA = path.resolve('public/data');
const POWER_DIR = path.join(DATA, 'powers');
const ICON_DIR = path.resolve('public/icons');
const FORCE = process.argv.includes('--force');

const sleep = (ms) => new Promise((s) => setTimeout(s, ms));
const clean = (s) => s.toLowerCase().replace(/ü/g, 'v').replace(/[^a-z0-9]/g, '');

/** 与 import-dbd.mjs 一致的拼音字段 */
function keys(text) {
  const full = pinyin(text, { toneType: 'none', type: 'array', nonZh: 'consecutive' });
  const first = pinyin(text, { pattern: 'first', toneType: 'none', type: 'array', nonZh: 'consecutive' });
  return { pinyin: clean(full.join('')), initials: clean(first.join('')) };
}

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

/* ---------- 图标 ---------- */
async function ensureIcon(fileName) {
  if (!fileName) return null;
  const candidates = [fileName];
  if (/^T_UI_iconPowers_/i.test(fileName)) candidates.push(fileName.replace(/^T_UI_iconPowers_/i, 'IconPowers_'));
  let picked = null;
  let url = null;
  for (const c of candidates) {
    const j = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url', iiurlwidth: '128', titles: `File:${c}` });
    const p = j.query?.pages?.[0];
    if (p && !p.missing) {
      picked = c.replace(/ /g, '_');
      url = p.imageinfo?.[0]?.thumburl ?? p.imageinfo?.[0]?.url ?? null;
      if (url) break;
    }
  }
  if (!url) return null;
  const webpName = picked.replace(/\.png$/i, '.webp');
  const dest = path.join(ICON_DIR, webpName);
  if (FORCE || !fs.existsSync(dest)) {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
    if (!r.ok) return null;
    const webp = await sharp(Buffer.from(await r.arrayBuffer()), { failOn: 'none' })
      .webp(WEBP_OPTIONS)
      .toBuffer();
    fs.mkdirSync(ICON_DIR, { recursive: true });
    fs.writeFileSync(dest, webp);
    console.log(`  (下载图标) ${webpName} ${(webp.length / 1024).toFixed(1)}KB`);
    await sleep(600);
  }
  return `/icons/${webpName}`;
}

/* ---------- 1. 源头：迷雾笔记 ---------- */
console.log('=== 1. 迷雾笔记 killer-addons.site.json ===');
const src = await (await fetch(SRC, { headers: UA, signal: AbortSignal.timeout(60000) })).json();
const modules = src.modules.filter((m) => m.power);
console.log(`  ${src.generated_at ?? ''} / 模块 ${src.modules.length} 个，带能力 ${modules.length} 个`);

/* ---------- 2. owners：名字 → ownerId ---------- */
const ownersFile = JSON.parse(fs.readFileSync(path.join(DATA, 'owners.json'), 'utf8'));
const byName = new Map(ownersFile.owners.filter((o) => o.side === 'killer').map((o) => [o.name, o]));

/* ---------- 3. 生成每杀一个文件 ---------- */
console.log('\n=== 2. 写入 data/powers/ ===');
fs.mkdirSync(POWER_DIR, { recursive: true });
let written = 0;
let noIcon = 0;

for (const m of modules) {
  const owner = byName.get(m.owner);
  if (!owner) {
    console.log(`  ⚠️ 本地没有杀手「${m.owner}」，跳过`);
    continue;
  }
  const p = m.power;
  const icon = await ensureIcon(p.iconFilename);
  if (!icon) noIcon++;

  const k = keys(p.title);
  const entry = {
    id: p.id ?? `power:${p.source?.slug ?? owner.id}`,
    kind: 'power',
    ownerId: owner.id,
    title: p.title,
    titleEn: p.source?.name_en ?? null,
    description: (p.description ?? []).filter(Boolean),
    ...(p.flavor ? { flavor: p.flavor } : {}),
    icon,
    glyph: 0,
    confidence: 1,
    source: p.source?.url ?? '',
    pinyin: k.pinyin,
    initials: k.initials,
  };
  fs.writeFileSync(path.join(POWER_DIR, `${owner.id}.json`), JSON.stringify([entry]) + '\n');
  written++;
}

console.log(`  写出 ${written} 个文件；缺图标 ${noIcon}`);
console.log('\n完成。记得跑 npm run check。');
