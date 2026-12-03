export type Side = 'killer' | 'survivor';

export type Kind = 'perk' | 'addon' | 'power';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'very-rare' | 'ultra';

export interface Owner {
  /** 'universal' | 'expired-k' | 'k-01' … —— 阶段 B 换成正式 slug */
  id: string;
  side: Side;
  name: string;
  nameEn: string | null;
  /** 头像图片路径；为 null 时用名字首字做占位 */
  avatar: string | null;
  counts: { perk: number; addon: number };
  /**
   * 伪条目（「通用」「版权到期技能」）：出现在角色网格里、点进去也是普通页面，
   * 但**不算角色数**，也不参与「每个角色正好 3 个技能」这类校验。
   */
  pseudo?: boolean;
  /** 构建期算好的检索字段，运行时零成本 */
  pinyin?: string;
  initials?: string;
}

export interface Entry {
  id: string;
  kind: Kind;
  ownerId: string;
  title: string;
  titleEn?: string | null;
  /** 仅 addon 有；技能没有稀有度概念 */
  rarity?: Rarity;
  description: string[];
  flavor?: string;
  icon: string | null;
  /** 占位图标序号（真实图标到位后由 icon 取代） */
  glyph: number;
  confidence?: number;
  /**
   * 仅 `power`（杀手能力）有：从 wiki 抽出来的「标签 + 数值」行，
   * 比如 `Terror Radius 16 米`、`8 Disarmed Bear Traps`。
   * 标签保留英文原文 —— 官方中文只能从游戏里抄，不自己翻。
   */
  numbers?: string[];
  /**
   * 「版权到期」标记：授权到期的角色那三条技能，被 Behaviour 换名重发进了通用池。
   * 它们仍然挂在 `ownerId: 'universal'` 下，只是**排在普通通用技能后面**、
   * 单独起一个小标题（见 Browse 里的「版权到期技能」分区）。
   */
  expired?: boolean;
  /** 构建期算好的检索字段 */
  pinyin?: string;
  initials?: string;
}

export interface OwnersFile {
  version: string;
  generatedAt: string;
  owners: Owner[];
}

/**
 * 配件的跨角色搜索索引条目。
 * 配件本身按角色分包（`data/addons/{ownerId}.json`），为了搜索不去下载 44 个分包，
 * 构建期额外产出一份只含检索与展示字段的轻量索引。
 */
export interface AddonIndexEntry {
  id: string;
  ownerId: string;
  title: string;
  /** 英文名（从 wiki 补齐；「通用」的枯萎血清没有对应杀手页，可能为 null） */
  titleEn?: string | null;
  rarity: Rarity | null;
  icon: string | null;
  pinyin: string;
  initials: string;
  /** 已是「只留中文/字母/数字 + 小写」的描述正文，用于按效果搜索 */
  text: string;
}

export const RARITY_LABEL: Record<Rarity, string> = {
  common: '普通',
  uncommon: '精良',
  rare: '稀有',
  'very-rare': '非常稀有',
  ultra: '非凡',
};

export const SIDE_LABEL: Record<Side, { cn: string; en: string }> = {
  killer: { cn: '杀手', en: 'Killer' },
  survivor: { cn: '人类', en: 'Survivor' },
};

export const isSide = (v: string | undefined): v is Side => v === 'killer' || v === 'survivor';

/** 条目类型的中文标签（搜索结果、详情 chips 共用） */
export const KIND_LABEL: Record<Kind, string> = {
  perk: '技能',
  addon: '配件',
  power: '能力',
};
