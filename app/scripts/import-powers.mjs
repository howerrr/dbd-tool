/**
 * 导入「杀手能力」（power）——每个杀手一项，落在 `public/data/powers/{ownerId}.json`
 *
 * 分工：
 *   · **中文正文 + 名称**：取自迷雾笔记 `killer-addons.site.json` 里每个模块的 `power`
 *     （它已经带完整中文描述，数值也在句子里）
 *   · **英文名 + 图标**：取自 dbd wiki（`Powers` 页的 tabber，每个杀手一个 tab）
 *   · **补充数值**：从 wiki 的 power 段落里抽出带单位的句子（`8 Disarmed Bear Traps`
 *     这种迷雾笔记没写的细节）。⚠️ 这些句子保留**英文原文**——官方中文只能从游戏里抄，
 *     不自己翻。将来拿到中文原文，直接在 `numbers` 里替换即可。
 *
 * 图标：wiki 文件名形如 `IconPowers_trap.png` / `T_UI_iconPowers_stalker.png`（后者要去前缀），
 * 落盘统一成 `/icons/<wiki 文件名>.webp`。
 *
 * 用法：node scripts/import-powers.mjs [--force]   （--force 重下图标）
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const API = 'https://deadbydaylight.wiki.gg/api.php';
const SRC = 'https://dbdwiki.com/data/dbd/killer-addons.site.json';
const UA = { 'User-Agent': 'dbd-tool/0.1 (personal non-commercial archive)' };
const WEBP_OPTIONS = { nearLossless: true, quality: 60, effort: 6 };

const DATA = path.resolve('public/data');
const POWER_DIR = path.join(DATA, 'powers');
const ICON_DIR = path.resolve('public/icons');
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

/**
 * 把 wiki 段落拆成「一句一条」，并按全大写小标题（`SPECIAL INTERACTION:` / `MODE:`）断开
 */
function splitClauses(text) {
  return text
    .replace(/\s+/g, ' ')
    // 全大写小标题前断开：SPECIAL INTERACTION: / MODE: / ABILITY:
    .replace(/\s*(?=(?:[A-Z][A-Z'\/]+(?:\s[A-Z][A-Z'\/]+)*):)/g, '\n')
    .split(/\n|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const UNIT_MAP = { seconds: '秒', second: '秒', sec: '秒', s: '秒', meters: '米', meter: '米', metres: '米', metre: '米', m: '米' };

function fmtValue(raw, unit) {
  if (!unit) return raw;
  const u = unit.toLowerCase();
  if (u === '%') return `${raw}%`;
  if (u === 'm/s') return `${raw} m/s`;
  const zh = UNIT_MAP[u];
  return zh ? `${raw} ${zh}` : `${raw} ${unit}`;
}

/**
 * 从英文段落里抽「标签 + 数值」行。
 * 只处理 wiki 里最常见的几种句式：
 *   "... Terror Radius of 16 meters"      → Terror Radius 16 米
 *   "... Vaulting time of 1.7 seconds"    → Vaulting time 1.7 秒
 *   "Grants a +7.5 % Haste ... for 5 s"   → Haste +7.5% / 5 秒
 *   "Additionally, 8 Disarmed Bear Traps" → 8 Disarmed Bear Traps
 * ⚠️ 标签保留英文原文：官方中文只能从游戏里抄，这里不自己翻。
 */
function extractNumbers(text) {
  const out = [];
  const push = (s) => {
    const v = s.replace(/\s{2,}/g, ' ').trim();
    if (v && v.length <= 70 && !out.includes(v)) out.push(v);
  };

  for (const clause of splitClauses(text)) {
    if (!/\d/.test(clause)) continue;

    // ①「<标签> of|to|by <数值> <单位>」
    for (const m of clause.matchAll(/([A-Z][A-Za-z'\- ]{2,38}?)\s+(?:of|to|by)\s+([+\-]?\d+(?:\.\d+)?)\s*(%|seconds?|secs?|s\b|meters?|metres?|m\/s|m\b)/g)) {
      push(`${m[1].trim()} ${fmtValue(m[2], m[3])}`);
    }
    // ②「<数值>% <标签>」（Haste / Action speeds）
    for (const m of clause.matchAll(/([+\-]?\d+(?:\.\d+)?)\s*%\s+([A-Z][A-Za-z'\- ]{2,38}?)(?=[ ,.:]|$)/g)) {
      push(`${m[2].trim()} ${m[1]}%`);
    }
    // ③「… <数值> <大写开头的名词短语>」（8 Disarmed Bear Traps / 2 Bear Traps）
    for (const m of clause.matchAll(/\b(\d{1,3})\s+((?:[A-Z][A-Za-z'\-]+)(?:\s+[A-Z][A-Za-z'\-]+){0,2})\b/g)) {
      push(`$1 $2`.replace('$1', m[1]).replace('$2', m[2]));
    }
  }
  return out.slice(0, 10);
}

const clean = (h) =>
  h
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(tr|p|li|h2|h3|h4|div|dt|dd)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/\n{2,}/g, '\n')
    .trim();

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

/* ---------- 2. wiki：Powers 页按杀手的 tabber 段落 ---------- */
console.log('\n=== 2. wiki Powers 页 ===');
const parsed = await api({ action: 'parse', prop: 'text', page: 'Powers' });
const html = parsed.parse?.text ?? '';
console.log(`  页面 ${(html.length / 1024).toFixed(0)}KB`);
/** 取出某个杀手 tab 的纯文本 */
function wikiBlockText(ownerEn) {
  const anchor = `id="${ownerEn.replace(/ /g, '_')}-0"`;
  const at = html.indexOf(anchor);
  if (at < 0) return '';
  // 下一个 tab 的起点
  const next = html.indexOf('id="The_', at + anchor.length);
  const alt = html.indexOf('tabber__panel', at + anchor.length);
  const end = Math.min(...[next, alt].filter((x) => x > at).concat([html.length]));
  return clean(html.slice(at, end));
}

/* ---------- 3. owners：名字 → ownerId ---------- */
const ownersFile = JSON.parse(fs.readFileSync(path.join(DATA, 'owners.json'), 'utf8'));
const byName = new Map(ownersFile.owners.filter((o) => o.side === 'killer').map((o) => [o.name, o]));

/* ---------- 4. 生成每杀一个文件 ---------- */
console.log('\n=== 3. 写入 data/powers/ ===');
fs.mkdirSync(POWER_DIR, { recursive: true });
let written = 0;
let noIcon = 0;
let numTotal = 0;

for (const m of modules) {
  const owner = byName.get(m.owner);
  if (!owner) {
    console.log(`  ⚠️ 本地没有杀手「${m.owner}」，跳过`);
    continue;
  }
  const p = m.power;
  const icon = await ensureIcon(p.iconFilename);
  if (!icon) noIcon++;

  const block = wikiBlockText(p.owner_en);
  const numbers = block ? extractNumbers(block) : [];
  numTotal += numbers.length;

  const entry = {
    id: p.id ?? `power:${p.source?.slug ?? owner.id}`,
    kind: 'power',
    ownerId: owner.id,
    title: p.title,
    titleEn: p.source?.name_en ?? null,
    description: (p.description ?? []).filter(Boolean),
    ...(p.flavor ? { flavor: p.flavor } : {}),
    ...(numbers.length ? { numbers } : {}),
    icon,
    glyph: 0,
    confidence: 1,
    source: p.source?.url ?? '',
    pinyin: clean(p.title),
    initials: clean(p.title),
  };
  fs.writeFileSync(path.join(POWER_DIR, `${owner.id}.json`), JSON.stringify([entry]) + '\n');
  written++;
}

console.log(`  写出 ${written} 个文件；缺图标 ${noIcon}；补充数值合计 ${numTotal} 条`);
console.log('\n完成。记得跑 npm run check。');
