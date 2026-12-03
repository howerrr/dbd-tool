/**
 * 把「因版权到期而退役」的技能标出来，让它们跟在**通用页**的普通技能后面
 *
 * 背景：授权到期的章节下架后，Behaviour 会把该角色那三条技能换名重发进通用池
 * （效果不变、名字和图标换成自家的）。于是通用池里混着两种东西：
 * 真正「所有角色都能用」的原生技能，和这些"退役"技能。
 * 站内不另开一张卡，而是在通用页里把它们排在普通技能**后面**，单独起一个小标题。
 *
 * 数据侧的做法：这些技能**仍然挂在 `ownerId: 'universal'` 下**，
 * 只多一个 `expired: true` 标记；`pages/Browse.tsx` 按这个标记把通用页拆成两段。
 *
 * 名字/图标/正文一律以**迷雾笔记**为准（它的 `perks.site.json` 已经跟上了换名）：
 *   · 迈尔斯   留到最后 / 玩弄掌间 / 优胜劣汰
 *   · 好孩子   厄咒：以眼还眼 / 一心一意 / 渐入佳境
 *   · 劳丽     活到最后 / 求生意志 / 心系彼此
 * 地狱修士的三条源头还没换名，所以从他自己的页面复制一份进来（正文复用角色页）。
 *
 * 幂等：已存在就只校正 ownerId / 名称 / 图标 / 正文 / 标记。
 * 用法：node scripts/patch-expired-perks.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { pinyin } from 'pinyin-pro';

const API = 'https://deadbydaylight.wiki.gg/api.php';
const SRC = 'https://dbdwiki.com/data/dbd/perks.site.json';
const UA = { 'User-Agent': 'dbd-tool/0.1 (personal non-commercial archive)' };
const WEBP_OPTIONS = { nearLossless: true, quality: 60, effort: 6 };

const DATA = path.resolve('public/data');
const ICON_DIR = path.resolve('public/icons');

const read = (rel) => JSON.parse(fs.readFileSync(path.join(DATA, rel), 'utf8'));
const write = (rel, obj) => fs.writeFileSync(path.join(DATA, rel), JSON.stringify(obj) + '\n');
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));
const clean = (s) => s.toLowerCase().replace(/ü/g, 'v').replace(/[^a-z0-9]/g, '');

/* 与 import-dbd.mjs 一致的拼音字段 */
function keys(text) {
  const full = pinyin(text, { toneType: 'none', type: 'array', nonZh: 'consecutive' });
  const first = pinyin(text, { pattern: 'first', toneType: 'none', type: 'array', nonZh: 'consecutive' });
  return { pinyin: clean(full.join('')), initials: clean(first.join('')) };
}

/**
 * 退役技能清单（顺序就是通用页里的展示顺序）。
 * `from` 说明它从哪儿来：'universal' = 源头已在通用池里（只需打标记 + 对齐名称/图标），
 * 'page' = 源头还没换名，从该角色页复制一份。`ownerId` 仅 'page' 需要。
 */
const EXPIRED = {
  killer: [
    { title: '留到最后', from: 'universal' },
    { title: '玩弄掌间', from: 'universal' },
    { title: '优胜劣汰', from: 'universal' },
    { title: '厄咒：以眼还眼', from: 'universal' },
    { title: '一心一意', from: 'universal' },
    { title: '渐入佳境', from: 'universal' },
    { title: '厄咒：玩物', from: 'page', ownerId: 'k-25', ownerName: '地狱修士' },
    { title: '天灾钩子：痛苦礼物', from: 'page', ownerId: 'k-25', ownerName: '地狱修士' },
    { title: '死锁', from: 'page', ownerId: 'k-25', ownerName: '地狱修士' },
  ],
  survivor: [
    { title: '活到最后', from: 'universal' },
    { title: '求生意志', from: 'universal' },
    { title: '心系彼此', from: 'universal' },
  ],
};

/** 上一版按「单独分组」做的伪条目、以及从角色页复制的那批，全部清掉 */
const LEGACY_GROUP_IDS = ['expired-k', 'expired-s'];

/* ---------- 图标：按 wiki 文件名取，缺了现下 ----------
 * 迷雾笔记给的是游戏内资源名（`T_UI_iconPerks_HExEyeForAnEye.png`），
 * wiki 上的文件名没有 `T_UI_` 前缀（`IconPerks_HExEyeForAnEye.png`），
 * 而且大小写不规整（`HEx`）。所以先按候选名试，再退回按英文名搜 File 命名空间。
 */
async function imageInfoUrl(fileName) {
  const u = new URL(API);
  u.searchParams.set('action', 'query');
  u.searchParams.set('format', 'json');
  u.searchParams.set('formatversion', '2');
  u.searchParams.set('prop', 'imageinfo');
  u.searchParams.set('iiprop', 'url');
  u.searchParams.set('iiurlwidth', '128');
  u.searchParams.set('titles', `File:${fileName}`);
  for (let i = 0; i < 4; i++) {
    const j = await (await fetch(u, { headers: UA })).json();
    if (j.error) {
      await sleep(2500 * (i + 1));
      continue;
    }
    const p = j.query?.pages?.[0];
    if (!p || p.missing) return null;
    return p.imageinfo?.[0]?.thumburl ?? p.imageinfo?.[0]?.url ?? null;
  }
  return null;
}

/** 按英文名在 File 命名空间里搜一个 `IconPerks*` 文件 */
async function findPerkFile(titleEn) {
  const u = new URL(API);
  u.searchParams.set('action', 'query');
  u.searchParams.set('format', 'json');
  u.searchParams.set('formatversion', '2');
  u.searchParams.set('list', 'search');
  u.searchParams.set('srnamespace', '6');
  u.searchParams.set('srlimit', '8');
  u.searchParams.set('srsearch', titleEn);
  for (let i = 0; i < 4; i++) {
    const j = await (await fetch(u, { headers: UA })).json();
    if (j.error) {
      await sleep(2500 * (i + 1));
      continue;
    }
    const hit = (j.query?.search ?? [])
      .map((x) => x.title)
      .find((t) => /^File:IconPerks/i.test(t));
    return hit ? hit.replace(/^File:/, '').replace(/ /g, '_') : null;
  }
  return null;
}

/** 保证本地有这个图标，返回站内路径 */
async function ensureIcon(sourceKey, titleEn) {
  const candidates = [];
  if (sourceKey) {
    candidates.push(sourceKey);
    candidates.push(sourceKey.replace(/^T_UI_iconPerks_/i, 'IconPerks_'));
  }

  let fileName = null;
  let url = null;
  for (const c of candidates) {
    url = await imageInfoUrl(c);
    if (url) {
      fileName = c;
      break;
    }
  }
  if (!url && titleEn) {
    const found = await findPerkFile(titleEn);
    if (found) {
      url = await imageInfoUrl(found);
      if (url) fileName = found;
    }
  }
  if (!url) return null;

  // MediaWiki 标题里的下划线会显示成空格，落盘要还原
  const webpName = fileName.replace(/ /g, '_').replace(/\.png$/i, '.webp');
  const dest = path.join(ICON_DIR, webpName);
  if (!fs.existsSync(dest)) {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
    if (!r.ok) return null;
    const webp = await sharp(Buffer.from(await r.arrayBuffer()), { failOn: 'none' })
      .webp(WEBP_OPTIONS)
      .toBuffer();
    fs.writeFileSync(dest, webp);
    console.log(`  (下载图标) ${webpName} ${(webp.length / 1024).toFixed(1)}KB`);
    await sleep(700);
  }
  return `/icons/${webpName}`;
}

/* ---------- 1. 拉源头数据 ---------- */
console.log('=== 1. 迷雾笔记 perks.site.json ===');
const src = await (await fetch(SRC, { headers: UA, signal: AbortSignal.timeout(60000) })).json();
console.log(`  ${src.generated_at ?? ''} / ${src.perks.length} 条`);

/* ---------- 2. 逐个保证「退役技能」在通用池里 ---------- */
console.log('\n=== 2. 归到通用池并打标记 ===');
for (const [side, list] of Object.entries(EXPIRED)) {
  const file = `perks/${side}.json`;
  const perks = read(file);

  // 2a. 清掉上一版的伪条目分组与角色页复制品
  for (let i = perks.length - 1; i >= 0; i--) {
    if (LEGACY_GROUP_IDS.includes(perks[i].ownerId)) perks.splice(i, 1);
  }

  for (const item of list) {
    // 源头的「通用」版本（换名后的官方名称）
    const srcUniversal = src.perks.find(
      (p) => p.owner === '通用' && p.side === side && p.title === item.title,
    );
    const srcPage = item.from === 'page'
      ? src.perks.find((p) => p.owner === item.ownerName && p.title === item.title)
      : null;
    const source = srcUniversal ?? srcPage;

    // 现有条目：优先找通用池里的，再找他页面上的
    let local = perks.find((p) => p.ownerId === 'universal' && p.title === item.title);
    if (!local && item.from === 'page') {
      local = perks.find((p) => p.ownerId === item.ownerId && p.title === item.title);
    }

    const iconPath = local?.icon ?? (await ensureIcon(source?.icon?.key, source?.icon?.name_en ?? local?.titleEn));

    if (local && local.ownerId !== 'universal') {
      // 从角色页复制一份进通用池（角色页自己保留）
      const copy = {
        ...local,
        id: `perk:${side}-expired-${clean(local.titleEn ?? local.title)}`,
        ownerId: 'universal',
        expired: true,
      };
      perks.push(copy);
      console.log(`  复制进通用：${item.title}（来自 ${local.ownerId}）`);
      continue;
    }

    if (local) {
      local.expired = true;
      if (source) {
        local.title = source.title;
        if (source.icon?.name_en) local.titleEn = source.icon.name_en;
      }
      if (iconPath) local.icon = iconPath;
      // 拼音字段补/校正（拼音搜索要用）
      if (!local.pinyin || !local.initials) {
        const k = keys(local.title);
        local.pinyin = k.pinyin;
        local.initials = k.initials;
      }
      continue;
    }

    // 本地没有 → 按源头新建到通用池
    if (!source) {
      console.log(`  ⚠️ 源头与本地都没有「${item.title}」`);
      continue;
    }
    const k = keys(source.title);
    perks.push({
      id: `perk:${side}-${source.id}`,
      kind: 'perk',
      ownerId: 'universal',
      title: source.title,
      titleEn: source.icon?.name_en ?? null,
      description: source.description ?? [],
      ...(source.flavor ? { flavor: source.flavor } : {}),
      icon: iconPath,
      glyph: 0,
      confidence: 1,
      source: `https://deadbydaylight.wiki.gg/wiki/${encodeURIComponent((source.icon?.name_en ?? source.title).replace(/ /g, '_'))}`,
      pinyin: k.pinyin,
      initials: k.initials,
      expired: true,
    });
    console.log(`  新建进通用：${item.title}`);
  }

  // 2b. 把退役条目挪到数组末尾（页面里靠标记分组，这里保证顺序也顺）
  const expiredRows = perks.filter((p) => p.ownerId === 'universal' && p.expired);
  const order = new Map(list.map((x, i) => [x.title, i]));
  expiredRows.sort((a, b) => (order.get(a.title) ?? 99) - (order.get(b.title) ?? 99));
  const kept = perks.filter((p) => !(p.ownerId === 'universal' && p.expired));
  write(file, [...kept, ...expiredRows]);
  console.log(`  ${file}：通用池 ${kept.filter((p) => p.ownerId === 'universal').length} 普通 + ${expiredRows.length} 退役`);
}

/* ---------- 3. owners.json：清掉伪条目、重算通用 counts ---------- */
console.log('\n=== 3. owners.json ===');
const ownersFile = read('owners.json');
ownersFile.owners = ownersFile.owners.filter((o) => !LEGACY_GROUP_IDS.includes(o.id));
for (const o of ownersFile.owners) {
  if (o.id !== 'universal') continue;
  const src = read(`perks/${o.side}.json`);
  o.counts.perk = src.filter((p) => p.ownerId === 'universal').length;
  o.pseudo = true;
  console.log(`  ${o.name}（${o.side}）= ${o.counts.perk} 条`);
}
write('owners.json', ownersFile);

console.log('\n完成。记得跑 npm run check。');
