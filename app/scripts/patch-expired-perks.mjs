/**
 * 把「版权到期 → 转成通用」的那批技能单独归成一组：**版权到期技能**
 *
 * 背景：这几个章节的授权到期下架后，Behaviour 把角色的三条技能换名重发进了通用池
 * （效果不变、名字和图标换成自家的），于是通用池里混着两种东西：
 * 真正「所有角色都能用」的原生通用技能，和这些因版权到期而"退役"的技能。
 * 站内把后者单独归一组，避免和原生通用混在一起。
 *
 * 归组规则：
 *   杀手侧（`expired-k`）
 *     · 迈尔斯：留到最后 / 玩弄掌间 / 优胜劣汰 —— **从「通用」里移过来**（本来就混在里面）
 *     · 地狱修士：厄咒：玩物 / 天灾钩子：痛苦礼物 / 死锁 —— 从他自己的页面**复制**
 *     · 好孩子：厄咒：以牙还牙 / 友谊天长地久 / 配套电池 —— 同上
 *   人类侧（`expired-s`）
 *     · 劳丽：活到最后 / 求生意志 / 心系彼此 —— **从「通用」里移过来**
 *
 * 复制过来的条目：图标沿用角色页那一份（都是 wiki 的 `IconPerks_*.png` 转的 WebP，
 * 缺了就现下），正文直接复用角色页的 `description`。
 *
 * 幂等：分组角色已存在则不重复插入；已有的条目只校正 ownerId / 图标 / 正文。
 * 用法：node scripts/patch-expired-perks.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const API = 'https://deadbydaylight.wiki.gg/api.php';
const UA = { 'User-Agent': 'dbd-tool/0.1 (personal non-commercial archive)' };
const WEBP_OPTIONS = { nearLossless: true, quality: 60, effort: 6 };

const DATA = path.resolve('public/data');
const ICON_DIR = path.resolve('public/icons');

const read = (rel) => JSON.parse(fs.readFileSync(path.join(DATA, rel), 'utf8'));
const write = (rel, obj) => fs.writeFileSync(path.join(DATA, rel), JSON.stringify(obj) + '\n');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/* ---------- 分组的定义 ---------- */
const GROUPS = [
  {
    id: 'expired-k',
    side: 'killer',
    file: 'perks/killer.json',
    nameEn: 'Expired Licence',
    /** 从「通用」里搬过来的（原来混在 universal 名下） */
    moveFromUniversal: ['留到最后', '玩弄掌间', '优胜劣汰'],
    /** 从角色页复制过来的 */
    copyFrom: [
      { ownerId: 'k-25', titles: ['厄咒：玩物', '天灾钩子：痛苦礼物', '死锁'] },
      { ownerId: 'k-34', titles: ['厄咒：以牙还牙', '友谊天长地久', '配套电池'] },
    ],
  },
  {
    id: 'expired-s',
    side: 'survivor',
    file: 'perks/survivor.json',
    nameEn: 'Expired Licence',
    moveFromUniversal: ['活到最后', '求生意志', '心系彼此'],
    copyFrom: [],
  },
];

const GROUP_NAME = '版权到期技能';

/* ---------- 图标：缺了就从 wiki 现下 ---------- */
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

async function ensureIcon(iconPath) {
  // iconPath 形如 /icons/IconPerks_xxx.webp
  const dest = path.join(ICON_DIR, path.basename(iconPath));
  if (fs.existsSync(dest)) return false;
  const png = path.basename(iconPath).replace(/\.webp$/i, '.png');
  const u = new URL(API);
  u.searchParams.set('action', 'query');
  u.searchParams.set('format', 'json');
  u.searchParams.set('formatversion', '2');
  u.searchParams.set('prop', 'imageinfo');
  u.searchParams.set('iiprop', 'url');
  u.searchParams.set('titles', `File:${png}`);
  let url = null;
  for (let i = 0; i < 4 && !url; i++) {
    const j = await (await fetch(u, { headers: UA })).json();
    if (j.error) {
      await sleep(2500 * (i + 1));
      continue;
    }
    const p = j.query?.pages?.[0];
    if (p?.missing) throw new Error(`wiki 上找不到 ${png}`);
    url = p?.imageinfo?.[0]?.thumburl ?? p?.imageinfo?.[0]?.url ?? null;
  }
  if (!url) throw new Error(`解析失败 ${png}`);
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const webp = await sharp(Buffer.from(await r.arrayBuffer()), { failOn: 'none' })
    .webp(WEBP_OPTIONS)
    .toBuffer();
  fs.writeFileSync(dest, webp);
  console.log(`  (下载) ${path.basename(dest)} ${(webp.length / 1024).toFixed(1)}KB`);
  await sleep(800);
  return true;
}

/* ---------- 1. owners.json ---------- */
console.log('=== 1. owners.json ===');
const ownersFile = read('owners.json');

// 「通用」补上 pseudo 标记（前端/自检用它把伪条目排除在角色数之外）
for (const o of ownersFile.owners) if (o.id === 'universal') o.pseudo = true;

for (const g of GROUPS) {
  const exist = ownersFile.owners.find((o) => o.id === g.id);
  if (exist) {
    exist.name = GROUP_NAME;
    exist.nameEn = g.nameEn;
    console.log(`  已存在：${GROUP_NAME}（${g.id}）`);
    continue;
  }
  // 放在该阵营「通用」后面
  const at = ownersFile.owners.findIndex((o) => o.id === 'universal' && o.side === g.side);
  const entry = {
    id: g.id,
    side: g.side,
    nameEn: g.nameEn,
    name: GROUP_NAME,
    avatar: null,
    counts: { perk: 0, addon: 0 },
    pseudo: true,
    pinyin: 'banquandaoqijineng',
    initials: 'bqdqjn',
  };
  ownersFile.owners.splice(at >= 0 ? at + 1 : ownersFile.owners.length, 0, entry);
  console.log(`  新增：${GROUP_NAME}（${g.id}，${g.side}）`);
}

/* ---------- 2. 技能归组 ---------- */
for (const g of GROUPS) {
  console.log(`\n=== 2. ${g.file} → ${g.id} ===`);
  const perks = read(g.file);
  let moved = 0;
  let copied = 0;

  // 2a. 从「通用」搬过来（已经在本组里的跳过，保证幂等且输出干净）
  for (const title of g.moveFromUniversal) {
    if (perks.some((x) => x.ownerId === g.id && x.title === title)) continue;
    const p = perks.find((x) => x.ownerId === 'universal' && x.title === title);
    if (!p) {
      console.log(`  ⚠️ 「通用」和本组里都找不到「${title}」`);
      continue;
    }
    p.ownerId = g.id;
    moved++;
  }

  // 2b. 从角色页复制
  for (const { ownerId, titles } of g.copyFrom) {
    for (const title of titles) {
      const src = perks.find((x) => x.ownerId === ownerId && x.title === title);
      if (!src) {
        console.log(`  ⚠️ ${ownerId} 页面没有「${title}」`);
        continue;
      }
      if (src.icon) await ensureIcon(src.icon);
      const newId = `perk:${g.side}-expired-${slug(src.titleEn)}`;
      const exist = perks.find((x) => x.id === newId);
      if (exist) {
        exist.ownerId = g.id;
        exist.description = src.description;
        exist.icon = src.icon;
        continue;
      }
      perks.push({ ...src, id: newId, ownerId: g.id });
      copied++;
    }
  }

  write(g.file, perks);
  const n = perks.filter((p) => p.ownerId === g.id).length;
  console.log(`  搬运 ${moved} 条、复制 ${copied} 条；该组共 ${n} 条`);
}

/* ---------- 3. 伪条目的 counts 重算（搬走之后「通用」的条数也变了） ---------- */
const killerPerks = read('perks/killer.json');
const survivorPerks = read('perks/survivor.json');
for (const o of ownersFile.owners) {
  if (!o.pseudo) continue;
  const src = o.side === 'killer' ? killerPerks : survivorPerks;
  o.counts.perk = src.filter((p) => p.ownerId === o.id).length;
  console.log(`  counts：${o.name}（${o.side}）= ${o.counts.perk} 条技能`);
}

write('owners.json', ownersFile);
console.log('\n完成。记得跑 npm run check。');
