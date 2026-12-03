// 爱丝特里·亚扎尔（s-41）的手工图标
//
// wiki 上没有干净的 SurvivorTroupe.png 时，简介图标会退化成成就徽章（Ach_adeptTroupe）。
// 用户手工换上了 public/icons/SurvivorTroupe.webp，这里负责：
//   1. 归一化简介图标 → 256×256、内容 240、四边留 8px（可重复运行，幂等）
//   2. 生成卡片头像 public/icons/chars/s-41.webp → 200×200、内容 180
//   3. 把 profiles/s-41.json 的 icon / iconFile 指到新文件
//
// 重跑 `npm run import:profiles` 后需要再执行一次本脚本恢复。
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import sharp from 'sharp';

const ICON = 'public/icons/SurvivorTroupe.webp';
const AVATAR = 'public/icons/chars/s-41.webp';
const PROFILE = 'public/data/profiles/s-41.json';
const WEBP = { nearLossless: true, quality: 60, effort: 6 };

/** 内容裁到透明包围盒，缩放塞进 box，居中放到 side×side 画布。 */
async function fitInto(input, side, box, out) {
  const trimmed = await sharp(input).ensureAlpha().trim({ threshold: 1 }).toBuffer();
  const body = await sharp(trimmed).resize(box, box, { fit: 'inside' }).png().toBuffer();
  const meta = await sharp(body).metadata();
  const pad = Math.round((side - Math.max(meta.width, meta.height)) / 2);
  const canvas = await sharp({
    create: { width: side, height: side, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: body, top: pad, left: Math.round((side - meta.width) / 2) }])
    .webp(WEBP)
    .toBuffer();
  const tmp = out + '.tmp';
  writeFileSync(tmp, canvas);
  renameSync(tmp, out);
  return { ...meta, pad };
}

if (!existsSync(ICON)) {
  console.error(`缺少 ${ICON}，跳过。`);
  process.exit(0);
}

const icon = await fitInto(ICON, 256, 240, ICON);
console.log(`简介图标 ${ICON} → 256×256，内容 ${icon.width}×${icon.height}`);

const avatar = await fitInto(ICON, 200, 180, AVATAR);
console.log(`卡片头像 ${AVATAR} → 200×200，内容 ${avatar.width}×${avatar.height}`);

const list = JSON.parse(readFileSync(PROFILE, 'utf8'));
list[0].icon = '/icons/SurvivorTroupe.webp';
list[0].iconFile = 'SurvivorTroupe.png';
writeFileSync(PROFILE, JSON.stringify(list, null, 0) + '\n');
console.log(`已更新 ${PROFILE} → ${list[0].icon}`);
