# 杀机图鉴 · app

自用的《黎明杀机》中文工具站。移动端优先，部署 **GitHub Pages**（`dbd.howerlin.top`）。

方案文档：`../docs/dbd-tool-site-plan.md`
设计稿：`../design/ui-draft-v9-final.html`
渲染截图：`../design/renders/`

## 跑起来

```bash
npm install
npm run dev         # http://localhost:5173
```

Vite 配了 `host: true`，手机连同一局域网可用 `http://<电脑IP>:5173` 真机调试。

```bash
npm run typecheck   # tsc --noEmit
npm test            # 检索逻辑单测（13 个用例，含全部 99 个角色自检 + 多选筛选 AND）
npm run build       # 产物在 dist/
npm run preview     # 预览构建产物
npm run verify      # 产物自检（引用完整性 / 数据自洽 / 体积），build 之后跑

npm run import      # 重新导入全量数据 + 图标（图标自动转 WebP）
npm run import:no-icons   # 只导文本
npm run import:portraits  # 只导角色头像
npm run to:webp     # 存量 PNG → WebP 迁移（一次性，可重复跑）
```

> 本机三个坑：`npm.ps1` 被执行策略拦，要用 `npm.cmd`；
> npm 默认缓存目录在工作区外会被沙箱拒绝，需 `$env:npm_config_cache = "$PWD\.npm-cache"`；
> Node 测试跑器 spawn 子进程会 EPERM，必须带 `--test-isolation=none`。

## 数据从哪来（重要）

| 内容 | 来源 | 授权 |
|---|---|---|
| 技能 / 配件的**中文文本、稀有度、归属** | [迷雾笔记 dbdwiki.com](https://dbdwiki.com) 的公开 JSON | **CC BY-NC-SA 4.0** |
| **图标**（1227 个）与**角色头像**（99 个） | [deadbydaylight.wiki.gg](https://deadbydaylight.wiki.gg) | 游戏素材，权利归 Behaviour |

**为什么不用 wiki.gg 的数据表**：wiki.gg 只有 de/es/fr/it/pl，**没有中文**，
`Module:Datatable` 全英文。中文内容只能另找来源。

**CC BY-NC-SA 4.0 的约束（必须遵守）**：
- **NC 非商业** —— 不挂广告、不收赞助、不做付费内容
- **BY 署名** —— 站点底部信息区已固定署名 + 协议链接，别删
- **SA 相同方式共享** —— 衍生整理也要用同样协议

## 结构

```
scripts/
├─ import-dbd.mjs        主导入：文本数据 + 图标下载（下载即转 WebP）
├─ import-portraits.mjs  角色头像（走英文名 + wiki 重定向），同样直接产出 WebP
├─ crop-frames.mjs       裁掉卡片框的透明留白，输出无损 WebP → src/assets/card/
├─ to-webp.mjs           存量 PNG → WebP 迁移 + 数据路径改写（一次性/可重复）
├─ verify-assets.mjs     产物自检（引用完整性 / 数据自洽 / 体积）
├─ fetch-addon-en-names.mjs   901 条配件的英文名回填
├─ patch-10.3.0-*.mjs    10.3.0 手工补丁（幂等，见「已知数据缺口」）
└─ assets/card-source/   **构建期素材**（3 张 wiki 背景 webp），不参与部署

src/
├─ main.tsx            路由（hash）+ 首帧阵营判定 + 挂载
├─ types.ts            Entry / Owner 类型与展示常量
├─ data/api.ts          数据加载（内存缓存 + SPA 回退兜底）
├─ lib/
│  ├─ search.ts         中文名 / 英文名 / 全拼 / 首字母匹配 + 多选筛选 AND
│  ├─ rarity.ts         稀有度 → CSS 变量
│  ├─ highlight.tsx     描述正文里的数值高亮
│  ├─ base.ts           `asset()`：子路径部署时补前缀（现在 base='/', 是 no-op）
│  └─ splash.ts         首屏加载动画的淡出（最短展示一个循环）
├─ pages/Browse.tsx     角色总览 / 钻取 / 搜索 三种状态
├─ components/
│  ├─ TopBar.tsx        顶栏（含返回与搜索）+ 底部 2 Tab
│  ├─ CharacterGrid.tsx 6 列角色卡（复刻 wiki 名册的四层结构），无名字
│  ├─ Section.tsx       一个分区（技能 / 配件）
│  ├─ DetailSheet.tsx   可拖拽底部抽屉
│  ├─ SearchBar.tsx     搜索态顶栏
│  └─ Icons.tsx         UI 图标 + 无图时的占位形状
├─ assets/card/         卡片框两张（frame-killer / frame-survivor，无损 WebP）
└─ styles/
   ├─ tokens.css        设计令牌（颜色/尺寸唯一来源，含阵营主题色）
   └─ app.css           组件样式（移动端基线 + ≥900px 桌面覆盖）

public/
├─ CNAME                GitHub Pages 自定义域名（**不能删**）
├─ data/                导入产物（owners / perks / addons / addons-index）
├─ icons/               1227 个条目图标（WebP）
├─ icons/chars/         99 个角色抠图（200×200，WebP）
├─ manifest.webmanifest + favicon.svg / favicon-*.png / icon-*.png / apple-touch-icon.png
└─ （`_headers` / `_redirects` 是 Cloudflare 时代的遗留，已删除；
      GitHub Pages 不发自定义响应头，想要长缓存只能上 SW 或反代）
```

> `scripts/assets/card-source/` 里的三张背景 webp 只用来烘焙卡片框。
> 它们曾经躺在 `public/icons/card/` 里，导致每次部署都白带 460KB —— 别再放回去。

## 数据形态

```
public/data/
├─ owners.json                    99 位角色，含 counts / pinyin / initials / avatar
├─ perks/{killer,survivor}.json   该阵营全部技能（330 条）
├─ addons/{ownerId}.json          单个屠夫的配件（46 个文件，901 条）
└─ addons-index.json              901 条配件的轻量检索索引（不含描述）
```

分包实测：`owners.json` 17.7KB、`perks/killer` 82.3KB、`perks/survivor` 98KB、
单个屠夫配件约 10KB。角色总览只需 owners.json。

### `flavor` 与描述正文的区别（很重要）

条目有两个不同的文本字段，别混：

| 字段 | 含义 | 渲染位置 |
|---|---|---|
| `description[]` | 效果说明，一条一段 | 抽屉正文（`·` 开头的走缩进列表样式） |
| `flavor` | 游戏内的「风味文本」，**不是每个条目都有** | 抽屉**底部**单独的斜体衬线块 |

- 有 flavor 的条目（多数来自迷雾笔记的数据）在 `flavor` 里**自带引号**，直接渲染。
- 没有 flavor 的条目 `flavor` 为空字符串，底部那块不出现。
- **不要把第一段正文误当成 flavor**：断魂小丑那 20 件附加品，游戏里第一段
  （如「虐待倾向，惊悚血腥，令人震惊……」）属于**描述正文**，不是引用文本，
  所以并进了 `description[0]`、`flavor` 留空。反过来把带引号的引用塞进
  `description` 也会让排版和游戏内顺序对不上。

**判断依据**：迷雾笔记的数据里 flavor 单独成字段；wiki 表格里 `{{quote}}` 生成的
`<i>` 斜体行才是 flavor，非斜体的 `<li>` 是效果正文。

### 跨角色搜索为什么要有 `addons-index.json`

配件按角色分包，总览里跨角色搜配件时不可能去下载 45 个分包（合计 **471KB**）。
所以构建期额外产出一份轻量索引（901 条，**348KB → gzip 约 103KB**），
在总览**第一次打开搜索**时按需加载一次。

索引字段：`id / ownerId / title / titleEn / rarity / icon / pinyin / initials / text`。
其中 `text` 是该条目描述正文去掉标点后的纯文本，用来支持**按效果搜索**
（输入「疲劳」「无法侦测」「发电机」等能命中提到该效果的条目）；
`titleEn` 是从 wiki 补齐的英文名，让总览也能用英文搜配件（如 `Iridescent`）。

技能不需要索引 —— 它们本来就按阵营整份加载（`perks/{side}.json`），
描述正文在客户端用 `normText()` 现算一次并缓存（`perkTextById`）。

**体积取舍**：曾对比过「只在索引里存 34 个效果词的倒排」（gzip 仅 7.6KB），
但它只能搜固定词表；选了体积大 90KB 的全文方案，换来「任意效果词都能搜」。

**结果截断**：搜「逃生者」这类泛词会命中几百条，跨角色结果一次最多渲染 60 条，
超出时在底部提示「还有 N 条未显示」。

### 快捷筛选 chip（`FILTER_TERMS`）

搜索框下方一排 **18 个效果词**，**可多选**：点一下选中，再点一下取消。

- **多选是 AND（同时满足）**，不是「或」。例：同时选 `无法侦测` + `图腾`
  → 只剩 2 条：厄咒：毁灭序曲、秘密项目。
- chip 与输入框关键词也是 AND：关键词还管名字/拼音，chip 只管效果正文。
- 一旦选了 chip，结果区**只列条目（技能/配件）、不列角色** ——
  角色没有效果正文，硬筛会把 44 个杀手全铺在前面，真正想找的技能被挤到几屏之后。
- chip 已选中的状态用 `aria-pressed` + 高亮描边/底色表示，不额外加计数。
  **选中态刻意不加粗**：加粗会让 chip 自身变宽，换行布局下会把刚点的那个词挤到下一行。

词表按**实测命中量从高到低**排序（构建期用真实数据统计的技能+配件命中总数）：

| 词 | 命中 | 词 | 命中 | 词 | 命中 |
|---|---|---|---|---|---|
| 气场 | 276 | 急速 | 57 | 血祭品 | 23 |
| 发电机 | 127 | 图腾 | 46 | 出口大门 | 22 |
| 治疗 | 99 | 翻越 | 45 | 致盲 | 13 |
| 恐惧范围 | 98 | 疲劳 | 43 | 恩赐 | 8 |
| 受伤 | 76 | 无法侦测 | 43 | | |
| 破坏 | 63 | 钩住 | 42 | | |
| | | 钩子 | 29 | | |
| | | 厄咒 | 24 | | |

杀手/人类分侧命中数（`killer / survivor / addons`）差异很大，例如：
`气场 48/71/157`、`图腾 25/21/0`、`无法侦测 11/0/32`、`厄咒 22/2/0`、`恩赐 2/6/0`。
配件那一列就是「人类页为什么没有 `无法侦测`」的原因 —— 那个词只在杀手侧有正文命中。

`钩子` 是 `天灾钩子` 的**上位词**：6 条天灾钩子技能的标题里都带「钩子」，
所以用 `钩子` 一次覆盖天灾钩子系列 + 普通钩子相关（29 条 vs 7 条）。
它和 `钩住` 也不冗余 —— 杀手侧 `钩住` 28 条、`钩子` 10 条，重合只有 4 条。

**人类页会自动隐藏 0 命中的词**（目前只有「无法侦测」：人类技能 0 条）。
判定用的是当前阵营已加载的技能描述，不依赖配件索引，所以不会出现「先隐藏后突然出现」。
切阵营时已选中但新阵营不可用的词会被自动剔除（词表为空 = 还在加载 → 不剪，避免误清空）。

**刻意没放进词表的**：

- `修理`、`冷却` —— 支配它们的其实是别的东西：修理基本被 `发电机` 覆盖，
  冷却 121 条里绝大多数是配件且语义太窄，收益低于占位成本。
- `柜子`、`一触即死`、`加速`、`献祭`、`地道`、`坚忍` —— 实测各只命中 0~3 条，放进去点了基本是空结果，只会误导。

chip 行是**自适应换行**（`flex-wrap: wrap`），不用横向滚动：18 个词在 360px 宽下
一排约放 5 个，排成 **5 + 5 + 5 + 3 四行**，整块高约 **131px**。
行距 6px 比列距 7px 略小，看起来更像一整块词云而不是散开的行。
索引里的 `id` 必须和分包条目一致，否则「点搜索结果 → 落地后自动打开抽屉」
的 focus 查找会失败。构建脚本里对 `addon:` 前缀做了幂等处理（源 id 已带前缀）。

### 滚动位置的复位规则

`.main` 是唯一的滚动容器，总览/钻取/搜索结果都在它里面滚，所以三件事必须分开管：

| 场景 | 行为 |
|---|---|
| 打开搜索 | 主区**回到顶部**（先把当前位置存进 `beforeSearchScroll`） |
| 关闭搜索 | 回到打开搜索之前的位置，不丢浏览进度 |
| 切换阵营 | 回到顶部，并清掉该阵营记住的位置 |
| 进入角色（钻取） | 回到顶部 |
| 返回总览 | 恢复该阵营上次的位置 |

两个坑：

- 搜索态滚动的是**结果列表**，所以 `handleScroll` 在 `searchOpen` 时直接 return，
  否则会把结果列表的滚动位置写进「总览记住的位置」，返回总览时落到奇怪的地方。
- 路由变化时要把 `beforeSearchScroll` 清零。否则「关闭搜索后还原」会和
  「进入角色回到顶部 / 返回总览恢复位置」抢同一帧，把滚动位置设回上一个搜索会话的值。

### 从搜索页点进角色，返回时要回到搜索页

路由一变就会清空搜索态（`setQuery('')` / `setActiveChips([])` / `setSearchOpen(false)`），
所以「搜了内容 → 点进某个角色 → 返回」原本会落到一个空的总览。现在用一个 ref 记住：

| 场景 | 行为 |
|---|---|
| 搜索（有关键词或筛选词）→ 点角色 → 返回 | **回到搜索页**，关键词与筛选词都在 |
| 搜索（空）→ 点角色 → 返回 | 普通总览（没有内容可还原） |
| 总览 → 点角色 → 返回 | 普通总览，滚动位置还原 |
| 搜索 → 切换阵营 | 搜索态与记忆一起清空（搜索词是按阵营算的） |
| 深链 / 刷新到角色页 → 返回 | 退回该阵营总览 |

三个实现要点：

- **记忆只还原一次**（还原后立刻置 null）。否则之后任何一次「从角色页返回」
  都会莫名其妙回到上一次的搜索结果。
- **还原时不自动聚焦输入框**。`SearchBar` 的 `autoFocus` 由 `searchAutoFocus`
  控制：还原时为 `false`，用户主动点搜索按钮时为 `true` ——
  否则一返回手机就弹起键盘，直接挡住半屏结果。
- **返回键走 `history.back()` 而不是重新 `navigate`**（`arrivedFromOverview` ref 判定）。
  否则「搜索 → 角色 → 返回」会压进一条新历史，再按一次系统返回又回到刚才那个角色页。
  直接深链进来（没得 back）才退回总览。

## 图片资源：全部转 WebP，分三档参数

wiki 只提供 PNG，1300 张透明图合计 **20.7MB**。杀手总览一次要拉 45 张人像
（PNG 平均 48.9KB → 单页 **2.2MB**），这是首屏最贵的一笔开销。

现在全部落盘 WebP，合计 **12.5MB**；但**三档素材用的编码参数不同**，
因为踩过的坑完全不同 —— 随便统一成一个档位就会出问题：

| 素材 | 数量 | 参数 | 相对 PNG | 实测差异（只统计 alpha≥16 的可见像素） |
|---|---|---|---|---|
| 条目图标 128px | 1227 | `nearLossless` | −28% | 最大色差 **2** |
| 角色抠图 200px | 99 | `nearLossless` | −63% | 最大色差 **2** |
| 卡片框 198×241 | 2 | `lossless` | −41% | **0**（解码后逐字节一致） |

**为什么都不用普通有损（q92）**：实测过，两个独立的原因 ——

- **角色抠图**：q92 平均色差 5.6、最大 117；换 4:4:4 不采样只到 5.5，提到 q95 还有 5.0。
  都是能看出来的糊边。nearLossless 直接把最大色差压到 2。
- **条目图标**：q92 最大色差 10（比 nearLossless 差 5 倍），体积反而**更大** ——
  `bloodyCoil` q92 11.7KB vs nearLossless 8.0KB。平面色块 + 硬边的游戏图标经不起色度采样，
  有损档白丢质量还没换来体积。
- **卡片框**：大面积平滑渐变，q92 在暗底上能看出色带，所以走无损。

**两个测量陷阱**（写在这里免得下次再踩）：

1. **必须排除 alpha<16 的透明像素**。透明区的 RGB 是未定义值，
   直接逐像素比会得到「最大色差 255」这种假报警，把结论带偏。
2. **在原始尺寸上比，比在显示尺寸上比更可靠**。缩放插值会把差异重新摊开，
   算出「92% 的像素都不同」这种没有指导意义的数字。

### 人像：只用 200px 母版（响应式试过，已回退）

线上实测原来的一次：`JS+CSS ~110KB（gzip）` + `owners.json ~4KB` + **`人像 40 张 1092KB`**
—— 首屏 75% 的流量在人像上，原因是**尺寸错配**：手机上角色卡 6 列，人像只显示
≈63 CSS px，却在下载 200×200 的图。

**做过三版响应式（`srcset` + `sizes` + `@96/@144/@180` 三档变体），最终整套回退了**：

| 版本 | iPhone 首屏人像 | 采样率 | 结果 |
|---|---|---|---|
| sizes=69px（满采样） | 963KB | 106% | DPR3 算成 207 → 落到母版，等于没优化 |
| sizes=48px | 325KB | 76% | 省得多，但**明显偏软** |
| sizes=56px + 新增 `@180`（q92） | 505KB | 95% | 折中，仍然「显示效果差太多」 |

回退原因：小图档都是有损重编码，**观感劣化比省下的流量更明显**。人像是这个站的主视觉，
优先级放在画质上。所以现在所有设备都走同一张 **200px nearLossless 母版**。

**如果以后要再优化首屏，这些数据仍然有效**：

- 单纯压人像不可行：nearLossless 在 200px 是 24.1KB/张，`@180` 用 nearLossless 还要 18.9KB
  （iPhone 首屏 754KB，相对 963KB 只省 22%），省不动；有损档则会伤观感
- 更值得走的方向（都不是压小图片）：
  1. **Service Worker 缓存** —— 第二次访问接近 0 网络，这是 GitHub Pages 上唯一能绕开
     「所有文件只有 `max-age=600`」的办法
  2. **Cloudflare 反代 / 迁回 Cloudflare Pages** —— 能自己发 `Cache-Control: immutable`
  3. **雪碧图** —— 首屏请求数 40 → 1，字节数基本不变，但对中国移动网的高 RTT 有效
- 测量的两个陷阱见上一节（透明像素、比较尺寸）

`verify-assets.mjs` 的 `[3b]` 现在反向守住这件事：**dist 里一旦出现带 `@尺寸` 后缀的人像变体就报错**，
避免残留文件白占体积又没人引用。

**GitHub Pages 的缓存限制**：它对所有文件只发 `cache-control: max-age=600`，
而且**不支持自定义响应头**（没有 `_headers`）。所以哪怕文件名带 hash 也拿不到
`immutable`，第二次访问仍要重新下载/校验。想彻底解决只有两条路：
换到能设响应头的托管（Cloudflare Pages + 自定义域名），或加 Service Worker 自己缓存。

编码参数这三个地方必须一致，否则「重新导入」和「存量转换」的产物质量会不一样：

- `scripts/import-dbd.mjs` 的 `WEBP_OPTIONS`（条目图标）
- `scripts/import-portraits.mjs` 的 `WEBP_OPTIONS`（角色抠图）
- `scripts/to-webp.mjs` 的 `ICON_WEBP` / `PORTRAIT_WEBP` / `LOSSLESS`（按路径分档）

`npm run to:webp` 是存量迁移脚本：转码 → 校验尺寸与透明通道没丢 → 改写 `public/data`
里的 `.png` 引用 → 核对每个引用都能找到文件 → 删掉原 PNG。
先跑 `--keep` 留一份 PNG 对照，确认没问题再跑一次（不带 `--keep`）只删 PNG。

## 当前进度

**W1 + W2 + W3 完成**

- [x] 项目骨架（Vite 8 + React 19 + TS 5.9）
- [x] 设计令牌 + 移动端基线（dvh / 安全区 / 颗粒 / 对称暗角）
- [x] 角色总览：**6 列竖长方形角色卡**（127:150），wiki 名册的四层结构（阴影/底/阵营色/抠图）
- [x] 头像保留原始正方形画布，固定宽度等比缩放（与 wiki 观感一致、大小统一、不裁切）
- [x] **iOS 安全**：阵营色在构建期烘焙成静态图，运行时零 CSS filter
- [x] 阵营色：杀手红底、求生者蓝底（与 wiki 同一套 `hue-rotate` 参数）
- [x] 钻取：技能（**菱形 + 1px `#612770` 边框**）+ 配件（**正方形 + 四边框稀有度色**），两者描边粗细一致
- [x] 图标尺寸：技能裁菱形顶满整框、配件 84%（与详情头部一致）
- [x] 搜索结果的图标全部换成真图（角色复用卡片图层、条目用 icon + 稀有度边框）
- [x] 「通用」用专属标记区分杀手（钩子）/ 人类（逃生者剪影），不再显示汉字
- [x] 稀有度配色对齐迷雾笔记（普通/精良/稀有/非常稀有/非凡）
- [x] 底部抽屉：Pointer Events 拖拽、下滑 90px 关闭、滚动锁定
- [x] 滚动位置：打开搜索回顶部、关闭搜索还原、切阵营回顶部、返回总览恢复位置
- [x] 搜索：中文名 / 英文名 / 拼音全拼 / 首字母
- [x] **总览可跨角色搜技能/配件**：结果带归属角色，点击直达并自动打开该条目的抽屉
- [x] **支持按效果搜索**：输入「疲劳」「无法侦测」「发电机」等，命中描述正文里提到该效果的技能与配件
- [x] **搜索框下方 18 个快捷筛选chip，可多选（AND 同时满足）**，按命中量排序，按当前阵营自动隐藏 0 命中的词
- [x] 角色卡按下只做轻微收缩（`scale .95`，0.16s）；**没有红色高亮**（长按时红框会一直挂着，与选中态混淆，已移除）
- [x] **真实数据**：330 条技能（含迈尔斯补齐的 3 条）+ **901 个配件** + 99 位角色
- [x] **真实图标**：**1227** 个条目图标（1201 原有 + 断魂小丑 20 附加品 + 6 技能）+ **99 个角色抠图**
- [x] 构建：JS **326KB**（gzip **105KB**，预算 150KB）

**优化轮（W3 之后、W4 之前）**

- [x] **图片全部转 WebP**：20.69MB → 约 **10.7MB**（现在是 10.68MB，含 10.3.0 新增素材），
      且分三档参数（图标/人像 nearLossless、卡片框无损）
- [x] 卡片框三张构建期源图移出 `public/`，部署不再白带 467KB
- [x] ~~新增 `public/_headers`~~：Cloudflare 时代的东西，迁到 GitHub Pages 后已删除（那边不支持自定义响应头）
- [x] 删掉 `gen-seed-data.mjs` —— 它会往 `public/data` 写同路径的种子数据，一条命令就能覆盖真实数据
- [x] 搜索：去掉每次按键对 881 条正文重复跑 `normText`（构建期已归一化）
- [x] 搜索：`crossHits` 与 `crossHitTotal` 合并成一次遍历
- [x] 导入脚本：下载即转 WebP，路径与落盘扩展名统一由 `iconPath()` 决定，不会翻回 `.png`
- [x] 新增 `npm run verify`：引用完整性 / 数据自洽 / 体积自检
- [x] 产物 **21.96MB → 11.91MB**（1390 个文件）；首次打开杀手总览 ≈ **1.09MB**
      （JS 326 + CSS 21 + owners 18 + 首屏 30 张人像 722 + 卡片框 35），杀手详情页 ≈ 0.55MB

**部署轮**

- [x] ~~人像响应式（`srcset` + `@96/@144/@180`）~~：**试过三版，最终整套回退**
      —— 有损小图观感劣化明显，人像是主视觉，优先保画质。现在统一走 200px nearLossless 母版，
      回退原因与后续可走的方向见「人像：只用 200px 母版」一节
- [x] 部署切到 **GitHub Pages + Actions**，自定义域名 `dbd.howerlin.top`（根路径，base=`/`）
- [x] 子路径部署能力保留：`VITE_BASE` + `src/lib/base.ts` 的 `asset()`，
      数据 JSON 里保持绝对路径、运行时补前缀
- [x] 修 `@types/node` 缺失导致的 `TS2591`（CI typecheck 挂在这）
- [x] 修 `--test-isolation=none` 在 Node 22 上不叫这个名字（是 `--experimental-test-isolation`）
- [x] 顶栏角色数不再把「通用」伪角色算进去（45 / 54）
- [x] 抽屉图标框 58 → **72px**，对齐「中文名 + 英文名 + chips」三行

**10.3.0「Terrifier」章节（手工补，源站未更新）**

- [x] 新角色 **断魂小丑**（k-45）与 **西耶娜·肖**（s-54），立绘取自 wiki 并生成三档变体
- [x] 新增 6 条技能：笑料 / 大开杀戒 / 恶作剧、女武神之怒 / 共同创伤 / 最佳礼物
- [x] 更新 7 条被调整的技能数值（暗黑感知改成印记机制、安抚生灵 23/24/25%、
      逃之夭夭 65/70/75%+7%、心暗气傲 15%、鬼魔神龛 200%+下钩后 20/25/30 秒、
      贪食 60/65/70 秒、恶灵低语 7%）
- [x] 断魂小丑 **20 件附加品**：图标取自 wiki，文本用**游戏内中文原文**
      （比 wiki 英文更新更准：爆炸礼物 12% 而非 20%、布鲁克的脓包效果完全不同等）
- [x] 全部 901 条配件补上**英文名**（`scripts/fetch-addon-en-names.mjs`，覆盖率 900/901），
      总览现在能用英文搜配件
- [x] 相关脚本：`fetch-chapter-terrifier.mjs` / `patch-10.3.0-data.mjs` /
      `patch-10.3.0-addons.mjs` / `fetch-addon-en-names.mjs`（均幂等，
      迷雾笔记跟上后 `npm run import` 会覆盖）

**视觉与首屏轮（W4 之前）**

- [x] **阵营主题色**：杀手血红 `#b32020` / 逃生者雾蓝 `#2f6ea8`，靠 `html[data-side='survivor']`
      覆盖 `--accent` / `--glow-*` 一族，组件里不判断阵营；`main.tsx` 在 render 前按 hash 先判一次，
      深链接不闪红（见「阵营主题色」一节）
- [x] 主题色落到：顶栏副标题、顶栏/搜索框底部 1px 渐变线、底部 Tab 的光带、桌面端两侧 gutter 光晕
- [x] **底部 Tab 滑动光带**：`.tabbar::before` 半宽底 `translateX` 滑动 `.42s` + `::after` 26px 余晖跟随；
      桌面端**完全沿用移动端**（满宽、两个 Tab 各占一半），只放大图标/字号
- [x] **搜索范围以固定 chip 钉在放大镜后面**（跟随阵营配色）：
      角色页显示角色名，概览页显示「杀手」/「人类」；提示词只留「搜什么」——
      杀手「搜技能、配件或效果」、逃生者「搜技能或效果」，概览页则是
      「搜角色、技能、配件或效果」/「搜角色、技能或效果」
- [x] **桌面端可读性**：搜索结果条目放大（缩略 54px、标题 18px）、全站小字逐处提一档、
      抽屉 640 → **720px**、正文 15.5px（见「网页端适配」一节的字号对照表）
- [x] **首屏加载动画**：DBD 那个「四条竖线 + 一条斜线」的计数划痕，五条笔画依次划上，
      内联在 `index.html`（零外部请求、无白闪），并把 `html` 底色一并内联；
      最短展示一个完整循环（2.4s）再淡出（见「首屏加载动画」一节）
- [x] 人像响应式三版全部回退，统一 **200px nearLossless** 母版（画质优先）

## 杀手能力（power）

每个杀手一项能力，落在 `public/data/powers/{ownerId}.json`（逃生者没有这个文件）。
角色页里它排在「技能」前面，图标格是**正方形 + 阵营色边框**（技能的菱形、配件的稀有度边框之外第三种形态）。

分工（`scripts/import-powers.mjs`）：

| 内容 | 来源 |
|---|---|
| 中文名称 + 正文描述 | 迷雾笔记 `killer-addons.site.json` 每个模块的 `power`（已含中文正文与数值） |
| 英文名 + 图标 | dbd wiki，图标 `IconPowers_*.png` / `T_UI_iconPowers_*.png` → WebP |

> 曾经试过从 wiki 的 `Powers` 页额外抽一批「标签 + 数值」行（`Terror Radius 16 米`
> 这种），但因为标签只能是英文、和中文正文混排不好看，已经**去掉**了。
> 能力页要补数值的话，直接改对应 JSON 的 `description` 更干净。

## 逃生者简介（profile）

每位逃生者在「技能」之前有一段简介，落在 `public/data/profiles/{ownerId}.json`（杀手没有这个文件，
杀手用的是「能力」）。卡片形态和「能力」一致：正方形 + 阵营色边框，点开抽屉看正文。

分工（`scripts/import-profiles.mjs`）：

| 内容 | 来源 |
|---|---|
| 图标 | wiki 上该角色的**透明角色图标** `Survivor<名字>.png`（256×256 透明 PNG → WebP） |
| 正文 | wiki 角色页 **Overview** 小节的**前两段**：第一段是人物定位，第二段讲他的三个技能与用途 |
| 中文 | `scripts/data/profile-zh.json`（key = ownerId，值是**数组**：`[第一段, 第二段]`） |

**图标为什么是透明的**：最早用的是 Achievements 里的 Adept 成就徽章（JPG、带深棕底），
在卡片里像贴了张不干胶。现在 **55/55 都是 wiki 的透明立绘 `Survivor<名字>.png`**。

**爱丝特里（The Troupe）是唯一的例外，也是唯一一张 64×64 的**：她的 wiki 页是
`Aestri Yazar & Baermar Uraz`（双人逃生者），页面里能用的透明图标叫 `SurvivorTroupe.png` ——
**名字里一个词都对不上角色名**，所以候选生成永远找不到它，靠 `SURVIVOR_ICON_ALIASES`
这张硬编表（`'Aestri Yazar & Baermar Uraz' → 'SurvivorTroupe.png'`）命中。
其余 96 张 `Survivor*.png` 都是 256×256，只有这张是 2024 年上传的 64×64，
放大到 240 会偏软；wiki 上没有更清晰的单人头像（512×512 的
`Aestri Yazar & Baermar Uraz Portrait.png` 是**双人** darkened 立绘，不是图标）。
早期没有这张图时，曾用她的 Adept 徽章抠底顶替（`badgeWithoutBackground()`），现在不再需要。
卡片头像（`icons/chars/s-41.webp`）照旧走 `import-portraits.mjs`，没动。

**图标尺寸归一化**：各张立绘的原画留白不一致，直接塞进格子会「有的显小、有的顶满」。
`normalizeIcon()` 统一成 **256×256 画布、内容缩到 240、四边留 8px**（`trim` → `resize(240,240,fit:'inside')`
→ `extend` 8px）。现在 55 张内容长边都在 **235–240**，视觉大小一致。
已归一化的文件会被跳过（长边 240±4 即认定合格），所以重复 `import:profiles` 不会重编、git 里不产生噪声。
⚠️ Windows 上 sharp 会内存映射源文件，**不能原地覆写同一路径**：先读成 Buffer，写 `.tmp` 再 `rename`。

找图规则（`resolveSurvivorIconFile` → `pickIconFromPage` → `searchSurvivorIcon`）：

1. 用重定向解析后的**真名**逐词做文件名候选。⚠️ 必须先把**花引号**和变音符号归一化，
   否则 `William "Bill" Overbeck` 会被拆成带引号的一段，`SurvivorBill.png` 永远匹配不上；
2. 还不中就走页面图片列表的**双向包含**打分，尾词（姓）权重最高 —— David King 与 David Tapp
   才不会抢同一张图；
3. 最后按前缀搜 File 命名空间（搜索不区分大小写，能命中 `Yun-Jin Lee` → `SurvivorYun-Jin.png`；
   逐级截短前缀能命中 `Ashley J. Williams` → `SurvivorAsh.png`）。

**第二段一律是「讲技能」的那一段**：wiki 上奥蕾拉 / 瑞克 / 米琼恩 / 权泰英 / 西耶娜五位的
Overview 第二段是长篇背景故事（权泰英那篇几百词），技能说明并进了第一段 ——
这五位的译文中把它们**拆成两段**（第一段人物定位、第二段技能与用途），其余角色直接对应
wiki 的第一、二段。

译文里的技能名一律用**站内已有译名**（从 `perks/survivor.json` 对出来的），不另起译法。
新增逃生者时：往 `profile-zh.json` 补一条（数组）→ `npm run import:profiles`。

## 已知数据缺口

**「版权到期技能」排在通用页里，不单独开一张卡**。
授权到期的章节下架后，Behaviour 把该角色那三条技能换名重发进通用池（效果不变），
于是通用池里混着两种东西：真正所有角色都能用的原生技能，和这些"退役"的技能。
`scripts/patch-expired-perks.mjs` 给后者打上 `expired: true`，**它们仍然挂在
`ownerId: 'universal'` 下**，只是通用页里被拆成两段：普通技能在前、版权到期技能在后。

| 阵营 | 退役技能 | 名字/图标来源 |
|---|---|---|
| 杀手（9 条） | 迈尔斯：留到最后 / 玩弄掌间 / 优胜劣汰 | 迷雾笔记（换名后的官方名称） |
| | 好孩子：厄咒：以眼还眼 / 一心一意 / 渐入佳境 | 同上（图标 `IconPerks_HExEyeForAnEye` 等，缺了从 wiki 现下） |
| | 地狱修士：**厄咒：命运眷顾 / 天灾钩子：流泪伤口 / 无限制** | **wiki**（英文名与图标都按 wiki 的无版权版本页；详见下） |
| 人类（3 条） | 劳丽：活到最后 / 求生意志 / 心系彼此 | 迷雾笔记 |

**地狱修士那三条对应的是 wiki 上的无版权版本**（页面上都标着 available to all Killers）：

| 角色页（有版权版） | 通用池（无版权版） | 图标 |
|---|---|---|
| 厄咒：玩物 Hex: Plaything | 厄咒：命运眷顾 Hex: Fortune's Fool | 复用原图 `IconPerks_hexPlaything` |
| 天灾钩子：痛苦礼物 Scourge Hook: Gift of Pain | 天灾钩子：流泪伤口 Scourge Hook: Weeping Wounds | `IconPerks_scourgeHookWeepingWounds` |
| 死锁 Deadlock | 无限制 No Holds Barred | `IconPerks_NoHoldsBarred` |

⚠️ 这三条**不带 `flavor`** —— 风味文本是挂在「钉子头」名下的署名，无版权版不该有；
**正文（description）直接用角色页那份有版权版的文案**（`usePageDescription`），
效果一模一样，不按 wiki 英文自己重写。

- 拆完：「通用」= 杀手 13 普通 + 9 退役、人类 14 普通 + 3 退役（顶栏仍是 45 / 55，
  `pseudo: true` 让伪条目不计入角色数，`verify-assets` 的「正好 3 个技能」「人人有人像」也据此跳过）
- 角色自己的页面**不受影响**：迈尔斯、好孩子、地狱修士、劳丽各自仍是 3 条
- ⚠️ 迷雾笔记给的是游戏内资源名（`T_UI_iconPerks_HExEyeForAnEye.png`），
  wiki 上的文件名没有 `T_UI_` 前缀且大小写不规整，脚本会先试候选名、再按英文名搜
  `File:` 命名空间

**迈克尔·迈尔斯的 3 个技能**：
源数据把他这三个技能归到了「通用」（下架后换名重发），导致他的技能分区是空的。
`scripts/import-dbd.mjs` 的 `OWNER_PERK_ALIASES` 会先复制一份挂回他身上，
`scripts/patch-expired-perks.mjs` 再把这 3 条**改成有版权版**的名字与图标（按 wiki）：

| 角色页（有版权版） | 通用池（无版权版） | 图标 |
|---|---|---|
| 把最好的留在最后 Save the Best for Last | 留到最后 Keep Them Waiting | `IconPerks_saveTheBestForLast` |
| 戏耍食物 Play With Your Food | 玩弄掌间 See How They Run | `IconPerks_playWithYourFood`（两版共用） |
| 湮灭之光 Dying Light | 优胜劣汰 Cull the Weak | `IconPerks_dyingLight`（两版共用） |

于是同一效果的两套名字在站内都能搜到：搜「把最好的留在最后」进迈尔斯页，
搜「留到最后」进通用页的「版权到期技能」段。
杀手技能总数因此是 **157**（13 普通通用 + 9 版权到期 + 45×3）。

**「通用」有 1 个配件**（枯萎血清，黎明鬼祟活动期间所有杀手可用）。
源数据确实有这一条，和早期「通用无配件」的假设不同，保留。
它也**没有英文名** —— 不属于任何杀手页，`fetch-addon-en-names.mjs` 取不到，
所以 901 条里 900 条有英文名。

**10.3.0「Terrifier」章节是手工补的，不是导入的**。
截至本次更新，迷雾笔记的 `perks.site.json` 仍停在 2026-10-17
（321 条技能、45 个配件模块，既没有断魂小丑也没有西耶娜·肖），
所以这一章按官方更新日志 + 游戏内原文手工落库：

- `scripts/patch-10.3.0-data.mjs` —— 2 个角色、6 条新技能、7 条技能数值更新
- `scripts/patch-10.3.0-addons.mjs` —— 20 件附加品（中文表内联在脚本里）
- `scripts/fetch-chapter-terrifier.mjs` —— 6 个技能图标 + 2 张立绘

三个脚本都幂等。**等迷雾笔记跟上后直接跑 `npm run import` 即可覆盖**，
那时可以删掉它们（或留着当历史记录）。

**劳丽·斯特罗德（Laurie Strode）是手工补回的，而且技能正文还空着**。
Halloween 章节 2026-01 下架后，迷雾笔记把她整条移除了（`perks.site.json` 里连
owner 都不剩），但仍有大量玩家拥有她 —— 于是 `scripts/patch-laurie.mjs` 把
角色 + 3 条技能补回来：

- 位置：人类名册顺序是 **妮娅 → 比尔 → 劳丽 → 埃斯**（脚本里用 `ORDER` 数组固定这四位的相对次序）
- 技能：最后的生还者（Sole Survivor）/ 果断反击（Decisive Strike）/ 魂牵梦绕（Object of Obsession）
- 图：头像与 3 个技能图标都取自 dbd wiki（`Category:Character Selection Icons` 的
  `S06 LaurieStrode Portrait.png` + `IconPerks_*.png`），按站内同一套 WebP 参数转码
- **正文复用通用池里「同效果的无版权版本」的中文描述**：Halloween 下架后 Behaviour 把这三个效果
  换名重发进了通用池，效果没变，所以描述就是官方中文、不用自己翻：

  | 劳丽的技能 | 通用池里的无版权版 |
  |---|---|
  | 最后的生还者 Sole Survivor | 活到最后 Down to the Last |
  | 果断反击 Decisive Strike | 求生意志 Will to Live |
  | 魂牵梦绕 Object of Obsession | 心系彼此 Bound by Obsession |

  ⚠️ 只搬 `description`，**不搬 `flavor`** —— 风味文本是挂在那条无版权版名下的署名。
- 角色数因此变成：杀手 45 / 人类 **55**（不含两个「通用」伪条目），人像 100 张

**爱丝特里（The Troupe）的图标靠硬编别名命中**。她的 wiki 页是
`Aestri Yazar & Baermar Uraz`，而透明图标叫 `SurvivorTroupe.png` —— 姓名与文件名零交集，
候选生成永远失败。`scripts/import-profiles.mjs` 顶部的 `SURVIVOR_ICON_ALIASES`
（`'Aestri Yazar & Baermar Uraz' → 'SurvivorTroupe.png'`）直接短路返回，重跑导入不会退化成徽章抠图。
这张图同时是**全站唯一 64×64 的立绘**（2024 年上传，其余都是 256×256），放大到 240 会偏软 ——
wiki 上没有更清楚的单人版本，512×512 的 `Aestri Yazar & Baermar Uraz Portrait.png` 是双人艺术图。

## 网页端适配（≥900px）

移动端是基准，**所有桌面规则都锁在 `@media (min-width: 900px)` 和
`@media (hover: hover) and (pointer: fine)` 里**，手机上的表现一个像素都不变。
断点选 900px 的理由：iPhone 横屏 844px、iPad 竖屏 820px 都还走移动端布局，
iPad 横屏 1180px 才切桌面。

| 项目 | 移动端 | 桌面端 |
|---|---|---|
| 容器 | 满宽 | `max-width: min(1360px, 100% - 64px)` 居中，两侧至少留 32px |
| 两侧 gutter | — | 两层光晕（跟随阵营色）+ 1px 骨白「发光接缝」，见下 |
| 搜索态 | 满宽 | 满宽（与移动端一致，只是左右留白多一点） |
| 角色网格 | 固定 6 列 | 900~1279px 自适应（7~11 列）；**≥1280px 锁定 12 列** |
| 技能网格 | `auto-fit minmax(68px)`，3 条自动撑满一行 | 固定 104px 列宽 + 左对齐（和移动端同一套排法） |
| 配件网格 | 固定 5 列 | `auto-fill minmax(96px, 1fr)` 随栏宽自适应 |
| 搜索结果 | 一行一条，满宽 | **卡片网格**：`--list-w: 1120px` 居中容器里 `repeat(auto-fill, minmax(420px,1fr))`，1120 时一行 2 张（每张约 538px），最后一行不满留在左边（见下） |
| 底部 Tab | 满宽条形，两个 Tab 各占一半 | 同一套，只把图标/字号放大一档（22px / 12px） |
| 抽屉 | 满宽贴底 | `max-width: 720px` 居中卡片，仍从底部滑入 |
| 底部信息 | 跟在角色网格后面 | 内容不满一屏时用 `margin-top: auto` **贴到容器下沿** |
| 字号 | 正文 13.5px / 小字 10~11.5px | 正文 15.5px（抽屉）/ 18px（搜索结果）｜顶栏标题 19px、详情标题 21px｜小字统一提一档 |
| 焦点 | — | `:focus-visible` 强调色描边（跟随阵营，触摸不会触发，对手机无影响） |
| 悬停 | — | 卡片描边、图标格上浮 2px、行底色、链接变亮 |
| 打开详情 | 点一下图标 | **鼠标划过就弹**，移开就收（点一下可以钉住，见下） |
| 滚动 | 整页滚 | 搜索态下**只有结果卡片自己滚**（见下） |

### 桌面端悬停预览（鼠标划过技能/配件就出详情）

手机上打开详情只有「点」，桌面端多一条更轻的路：**鼠标移到技能或配件图标上，
0.13s 后抽屉自己滑上来；移开 0.16s 后收起**。点一下则会「钉住」—— 之后鼠标移开也不消失，
直到点遮罩 / 按 Esc。

两种状态在同一个 `DetailSheet` 里，靠 `preview` 区分。**桌面端两者的外观完全一致**，
唯一的差别是「钉住时铺一层遮罩、并且能吃指针事件」：

| | 预览（悬停） | 钉住（点击） |
|---|---|---|
| 遮罩 | **不铺**（铺了会把整页压暗，而且它 `pointer-events: auto`，会拦住鼠标） | 铺，点击关闭 |
| 指针事件 | **`pointer-events: none`** | 正常 |
| 位置 / 圆角 / 最大高度 / 把手 | 浮在 Tab 栏上方、四角圆角、64%、无把手 | **同上** |
| ARIA | `role="tooltip"` | `role="dialog" aria-modal` |

外观必须一致的原因很实际：从「悬停」点下去变成「钉住」时，卡片不能突然从半空跳到贴底、
从圆角变平角 —— 那一下变化会很突兀。所以几何形状在桌面媒体查询里写一次，预览态只加
`pointer-events: none`。

四个不显眼但要命的细节：

1. **预览必须 `pointer-events: none`**。抽屉浮在底部、会盖住偏下的图标格；
   如果它还能吃指针事件，鼠标就「离开」了那个格子 → 抽屉收起 → 格子重新露出鼠标 →
   再触发移入 → 无限闪烁。
2. **移入 / 移出各留一个延迟**（130ms / 160ms）。移入延迟让「扫过一整排图标」不闪；
   移出延迟让「从一格划到旁边那格」变成**原地换内容**而不是收起再弹出。
   预览已经开着时，划到下一格是立刻换内容，不再等 130ms。
3. **离开时要认准是哪一格**。`mouseleave(A)` 和 `mouseenter(B)` 谁先触发，规范没写死；
   如果 B 先到、A 后到，A 的收起逻辑会把 B 刚打开的预览关掉。
   所以 `previewEnd` 带着条目 id，和 `hoveredRef` 比对 —— 已经被下一格接棒就直接忽略。
4. **收起时的位移要算上「抬起量」**。抽屉在桌面端被抬到 Tab 栏上方（68px），
   如果收起只写 `translateY(101%)`，那 101% 只够把它往下推自身高度那么多，
   抬起的那 68px 抵掉之后它其实还留在视口里 —— 底部就会出现一块**空白的圆角方框**。
   现在用 `--sheet-lift` 变量统一管：`bottom: var(--sheet-lift)` +
   收起 `translateY(calc(101% + var(--sheet-lift)))`。手机上这个变量是 0，行为不变。
   另外 `DetailSheet` 在关掉的那 0.3s 里**继续显示上一条内容**（`lastEntry` ref）——
   否则正文一卸掉，卡片会先塌成一条空壳再滑走，那一下同样会露出空白框。

触屏上这些全都不生效：`canHover()`（`lib/pointer.ts`）用
`(hover: hover) and (pointer: fine)` 挡掉 —— 触摸设备的 `mouseenter` 也会触发，
不挡的话「点一下」会先弹预览再被点击钉住，手机上会闪。

**字号为什么要单独提一档**：桌面的视距比手机远得多，手机上「一眼扫过」的
10~11.5px 小字（顶栏副标题、筛选词、来源说明）在 1080p 显示器上明显吃力。所以桌面不只是
把正文放大，而是**逐个查过每一处小字**：

| 位置 | 移动端 | 桌面端 |
|---|---|---|
| 搜索结果标题 / 副标题 | 13.5 / 11px | **18 / 13.5px** |
| 搜索结果缩略图 | 条目 **46px**、角色卡 38（≈46 高）、技能小菱形 34 | **72px（角色卡 58、技能小菱形 56）** |
| 抽屉正文 / 列表项 | 13.5 / 13px | **15.5 / 15px** |
| 详情标题 / 英文名 | 19 / 10px | **21 / 11px** |
| 技能·配件名称 | 9.5px | 11.5px |
| 快捷筛选词 | 12px | 13px |
| 来源说明 / 落款 | 11 / 10px | 12.5 / 11px |

**搜索结果在桌面端为什么做成「卡片网格」**：早先它是一列只有 `border-bottom` 的裸行，
760px 宽浮在 1360px 的页面中间 —— 没有任何边界，看起来像一段没写完的表格。
现在是一个 `--list-w: 1120px` 的居中容器 + 一排排小卡：

- 容器 `.results`：`display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 12px`；
  1120 一栏时**一行 2 张**，每张约 538px（窄屏（视口 900 附近）会退成 1 张通栏）；
- 每条结果 `.res`：`--elev2` 底 + 1px 边框 + 10px 圆角；悬停底色提到 `--elev3`、
  边框透出阵营色 `--accent-ring`、上浮 1px；按下 `scale(.99)`；
- 角色结果与条目结果**同一套卡宽**（同一个 grid 轨道），并且**等高**：
  高度以角色卡为准（立绘 58 宽 ≈ 71 高），所以条目卡的图标收在 **72px**，
  `.res { min-height: 96px }`（= 72 + 上下各 12 内边距），矮的靠 `align-items: center` 居中。
  ⚠️ 改图标尺寸时这个数要一起改，否则两类卡又会长短不一；
- **技能小菱形 56px、角色立绘 58px**：角色卡的主角是「名字 + 这角色的三个技能」；
  文字区：条目卡约 424px、角色卡约 244px（最长 12 字标题 ≈ 216px，仍然一行放得下）。
- 「还有 N 条未显示」和空态用 `grid-column: 1 / -1` 独占一整行；
- `.res__t` **去掉了 `nowrap` + `text-overflow`**：244px 放得下最长的 12 字标题，
  真放不下就折成两行（网格会把同一行的卡片拉成等高）。
- 副标题（`.res__s`）仍保留单行省略 —— 它是「技能 · 非凡 · 角色名」这类拼接串，天然会很长；
- `.res` 要写 `min-width: 0` —— grid 项的自动最小尺寸是 min-content，不归零会被长标题撑破。

**为什么最后没用 `space-around`**：试过 `flex-wrap` + `space-around`，问题是**每一行的间距
都不一样**，而且最后一行不满时卡片会被摊到中间 —— 只剩 1 张时孤零零贴在正中央，很难看。
grid + `auto-fill` + `1fr` 的好处是：同一行/不同行的卡宽永远一致、左对齐、间距恒定，
最后一行不满就空在右边。用 `auto-fill` 而不是 `auto-fit`，是为了让最后一行只剩 1 张时
它仍然是标准卡宽，不会被拉宽铺满整行。

**搜索态的滚动为什么要独立**：在搜索结果里往下翻，关掉搜索返回时原页面也停在底部 ——
因为两态共用 `.main` 这一个滚动容器，`scrollTop` 是同一份。
现在 `data-search='open'` 时 `.main` 直接 `overflow: hidden`，滚动交给 `.results` 自己：

```css
.app[data-search='open'] .main { display: flex; flex-direction: column; overflow: hidden; }
.app[data-search='open'] .results { max-height: 100%; overflow-y: auto; }
```

于是 `.main` 的 `scrollTop` 全程不变，返回时天然在原位（桌面端那张卡片本身在滚，
也就是「滚动在卡片上完成」）。⚠️ 卡片的 `max-height: 100%` 是按父容器**内容盒**算的，
所以卡片上方那 14px 空隙要用 `.main` 的 `padding-top`，不能用 `.results` 的 `margin`，
否则卡片底部会被父级的 `overflow: hidden` 裁掉一截。

**两侧 gutter 的处理**（大屏上不想要两条纯黑）：

1. `body` 叠两层极淡的 `radial-gradient`（顶部冷色天光 + 中栏反光），
   `background-attachment: fixed`。中栏背景不透明，所以这两层只在中栏**之外**可见。
   反光那层用 `var(--glow-body)`，跟着阵营换色。
2. `.app` 加四层 `box-shadow`：两圈彩色模糊（120px / 36px）贴着栏边往外散，
   外加 `1px 0` / `-1px 0` 两圈零模糊的骨白，形成一条「被打亮的接缝」。
   偏移阴影的好处是**与视口宽度无关**，任何屏幕上都正好贴着栏边。

实测（1920px 视口，模拟叠加结果）：紧贴栏边约 `rgb(40,14,15)`，
向外 96px 处已衰减到 `rgb(15,7,9)`，160px 外基本回到底色 `rgb(6,6,8)`。
觉得光太强/太弱就调 `.app` 的 box-shadow 两个 alpha（0.14 / 0.09）。

**列数换算**（`min(1360px, 100% - 64px)` 容器，10px 列间距）：

| 视口 | 列数 | 栏宽 | 卡片 | 单侧 gutter |
|---|---|---|---|---|
| 1024 | 8 自适应 | 960 | 107px | 32px |
| 1180 | 10 自适应 | 1116 | 99px | 32px |
| 1280 | **12 锁定** | 1216 | 89px | 32px |
| 1440 | **12 锁定** | 1360 | 101px | 40px |
| 1920 | **12 锁定** | 1360 | 101px | 280px |
| 2560 | **12 锁定** | 1360 | 101px | 600px |

**踩过的五个点**：

- **技能网格不能用 `auto-fit`**。`auto-fit` 会折叠空轨道，3 条技能在桌面会被拉成
  各占 1/3 屏宽的巨幅菱形。桌面改用 `repeat(auto-fill, 104px)` 固定列宽。
- **12 列要单独钉死**。`auto-fill` 只能保证「至少 N 列」，具体几列随宽度浮动
  （同一台机器拉宽窗口会从 11 列跳成 12 列）。要「永远 12 列」得在 ≥1280px 用
  `repeat(12, minmax(0, 1fr))`，让宽度只影响格子大小。
- **`.sheet` 的桌面居中只能改 `max-width` / `margin-inline`**。
  拖拽关闭时 JS 会直接写 `style.transform`，在媒体查询里加 `transform`
  会在手指一动就被覆盖掉，抽屉会跳回满宽。
- 悬停用了 `:not(:active)`：否则鼠标按下时 hover 的上浮会盖掉 `.cell:active` 的缩放。
- **底部信息要贴底，必须给 `.main` 的每个子项写 `flex: none`**。
  只在 `.foot` 上写 `margin-top: auto` 而忘了这条，`.main` 变成 flex 容器后
  其余子项会被 flex 压缩（`.chargrid` 的行高会被挤扁）。

**已知取舍**：角色卡在被图源卡住 —— 人像源图只有 200×200，卡片头像按 124% 显示。
12 列下面卡片约 101px、头像约 125 CSS px，DPR1 桌面是缩小（很清晰），
DPR2 的 Retina 上会被放大 1.25 倍（略软）。要在 Retina 上更锐，
把 `scripts/import-portraits.mjs` 的 `iiurlwidth` 从 200 提到 300 重跑一遍即可
（人像总量会从 2.3MB 涨到约 4MB）。

## 角色卡片：单层烘焙底 + 竖长方形外框

wiki 首页 `<div class="dbd-main-character-roster">` 里每张卡原本是三张底图叠出来的
（`charPortraitShadowBG` + `charPortraitBg` + `charPortraitRoleBg`），底图本身是 250×250，
**实体卡片只占 x 25\~222 / y 5\~244（约 198×241，比例 0.822）**，四周全是透明留白。

所以做了两步：

1. **构建期把三层合成并染色**成静态图（`frame-killer.webp` / `frame-survivor.webp`）
2. **裁掉透明留白**（`scripts/crop-frames.mjs`）→ 198×241，卡片正好填满格子

> `crop-frames.mjs` 的输入必须是 **headless Chrome 直接烘焙出来的原图**，
> 而且只做一次 `extract`。别用「合成到新画布」的方式重建原图来测试 ——
> 合成会做 alpha 预乘，半透明的柔和阴影被舍入一次就回不来了（实测文件从 34.8KB 掉到 17.7KB，
> 掉的那一半正是阴影渐变）。

结果运行时只有**一个背景图层** `.char__frame`，`background-size: 100% 100%`，
`--char-ratio: 198 / 241`。

- **外框是竖长方形**（56×68px），6 列
- **头像保留 wiki 原始 512×512 正方形画布（不裁边）**，按固定宽度等比缩放，底部对齐：

```css
.char__av img {
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 124%;
  height: auto;
  display: block;
}
```

**为什么用原始画布而不是裁到内容**：
裁边后各角色的内容宽高比从 0.67 到 1.03 不等，无论按固定宽还是固定高都必然导致大小不一；
而**保留统一的正方形画布 = 所有角色共享同一尺度**，这正是 wiki 名册看起来一致的原因。

**为什么 width 是 124%**：画布四周是透明留白（实测内容只占 **72.5% 宽 × 88% 高**），
所以可以让画布溢出格子、由 `.char__av` 的 `overflow: hidden` 裁掉，角色内容随之放大。
124% 是实测的安全上限（格子 56×68px）：

| width | 内容占卡片 | 最小余量(左/上/下) | 裁切 |
|---|---|---|---|
| 110% | 78% / 79% | 4.9 / 8.9 / 2.8 | 无 |
| **124%** | **88% / 90%** | **2.0 / 1.3 / 3.1** | **无** |
| 126% | 89% / 91% | 1.5 / 0.3 / 3.2 | 无（但头部只剩 0.3px 余量）|
| 128% | 91% / 93% | 1.1 / −0.8 / 3.2 | **16 个角色头部被切** |

- **杀手红底、求生者蓝底**（颜色已烘焙进图里）

### ⚠️ iOS Safari：运行时不能用 CSS 滤镜

wiki 的染色参数是 `sepia(1) saturate(30) hue-rotate(289.1deg) saturate(7) brightness(0.47)`
这种极端滤镜链，**iOS Safari 上会渲染异常** —— wiki 自己的 CSS 里就写着 `/* doesnt work :( */`。

所以全部改成**构建期烘焙**（用无头 Chrome 渲染成静态 PNG），运行时零 `filter`。
角色图的 `drop-shadow` 也去掉了。全站只剩 3 处 `backdrop-filter: blur()`（顶栏/底栏毛玻璃）。

两个烘焙用的临时页面在 `public/bake*.html`（用完即删），
底图源文件在 `scripts/assets/card-source/`（**不在 public 里**，避免被部署）。
重新烘焙的流程：三张底图叠加 → headless Chrome 截 250×250 → `npm run crop-frames` 裁成 198×241 无损 WebP。

**角色清单来自首页名册**，不是 `Category:Character Selection Icons`：
名册有 110 条（50 杀手 / 60 求生者）、100 个唯一图片，**覆盖全部角色包括最新的**
（`K41 TheKrasue` … `K45 TheTerrifier`、`S43 LaraCroft` … `S55 SiennaShaw`）。
分类里只有 76 个，最新那批完全没有 —— 这就是之前 21 位对不上的真正原因。

匹配结果：**99/99 全部命中**（含 10.3.0 新增的断魂小丑与西耶娜·肖），无一位走降级。

## 阵营主题色：屠夫红 / 逃生者蓝

全站的强调色本来是写死的一支血红色，现在**跟着阵营走**（`--accent` 一族全部换掉）：

| 变量 | 杀手（默认） | 逃生者 |
|---|---|---|
| `--accent` | `#b32020` | `#2f6ea8` |
| `--accent-soft` | `rgba(179,32,32,.14)` | `rgba(47,110,168,.16)` |
| `--accent-ring` | `rgba(179,32,32,.45)` | `rgba(47,110,168,.5)` |
| `--glow-body` / `--glow-far` / `--glow-edge` | 同色系三档 | 同色系三档 |

蓝色不是随便挑的：把 `frame-{side}.webp` 两张烘焙底图取样，杀手底是 H355°（红），
逃生者底是 H205°，所以蓝取了同色的**高饱和石板蓝**，和卡片底一起看不打架。

实现要点：

- 切换靠 `html[data-side='survivor']` 这一个选择器覆盖变量（`styles/tokens.css` 末尾），
  没有第二套类名，组件里不用判断阵营。
- `data-side` 由 `pages/Browse.tsx` 的 `useEffect` 写；但**深链接（`#/survivor/...` 直接打开）**
  首帧会先按杀手红渲染，闪一下才变蓝。所以 `src/main.tsx` 在 `createRoot().render()` **之前**
  又按 `location.hash` 先判了一次。两处重复是有意的，别删掉 `main.tsx` 那次。
- 主题色落到的位置：顶栏标题下的小字、顶栏/搜索框底部的 1px 渐变线、底部 Tab 的滑块与光带、
  桌面端两侧 gutter 的 `.app` box-shadow。
- **`--glow-*` 是桌面专用的**，手机端 `body` 的 radial 和 `box-shadow` 都不会显形，
  换色对移动端唯一的可见变化就是强调色本身。

**Tab 切换动画**：`.tabbar::before` 是一块占一半宽、用 `translateX` 滑动的底（0 / 100% 两档），
`.42s cubic-bezier(.22,.61,.36,1)` 缓出；`::after` 是一条 26px 的柔光带跟着一起滑，
选中的 Tab 图标 `translateY(-1px) scale(1.06)` 轻微上浮。

桌面端**完全沿用这一套**（满宽条、两个 Tab 各占一半、光带仍是 `width: 50%`），
只把图标和字号放大一档（22px / 12px），别的什么都不用改。
**别改回浮动药丸**：那是更早的一版（`max-width: 320px` + `border-radius: 999px` +
内嵌药丸滑块），脱开了底边、和顶栏毫无呼应，丑。

## 稀有度配色：取自迷雾笔记

原来用的色是我按印象定的，和迷雾笔记差别很大（尤其精良、稀有）。
现在直接用他们的 `--detail-rarity-rgb` / `--detail-rarity-glow-rgb`：

| 稀有度 | rarityKey | base（文字/描边） | glow（2px 色条） |
|---|---|---|---|
| 普通 | `common` | `#69452C` | `#AE7C50` |
| 精良 | `uncommon` | `#3EB127` | `#88E65C` |
| 稀有 | `rare` | `#2E66B8` | `#699EEE` |
| 非常稀有 | `very-rare` | `#71228B` | `#C65DE0` |
| 非凡 | `visceral` | `#D11143` | `#FF4E75` |
| （活动） | `event` | `#D57C1F` | `#FFB843` |

深底上 2px 细线用 base 太暗，所以**色条用 glow 变体，详情里的文字/描边用 base**。

## 站点图标：红钩子 + 蓝人形

站名 **杀机图鉴**，图标是两半叠加：

```
   ╱  红色杀戮钩子（斜 45°）        ← IconKiller 的形状
  ◯   蓝色人形（头 + 肩膀）压在上面   ← IconSurvivor 的形状
```

两个形状直接取自 `components/Icons.tsx` 的 `IconKiller` / `IconSurvivor`（同一套 24 空间线性语言），
所以图标和页面里的阵营图标是同一个形状，不是另画一套。

**叠法**：钩子在左上、`rotate(45)`；人形在右下压在上面。人形要画**两遍** ——
先用底色 `#0a0a0c` 描粗一圈（knockout），再描细一圈蓝色。
不这么做的话，32px 下红蓝两笔会糊成一团；那道底色的缝就是两个图形之间的「呼吸」。

**唯一来源是 `scripts/gen-icons.mjs`**：内联 SVG → sharp 渲染 → `favicon.svg` + 6 个 PNG。
改图标就改脚本里那段 SVG，然后 `npm run gen:icons`，**不要手改 `public/` 里的 PNG**。

三个尺寸的差异（不处理装到主屏会很难看）：

| 产物 | 处理 |
|---|---|
| `favicon.svg` / `favicon-32.png` | 圆角 22、留边，`glow: false`（32px 上看不出光） |
| `icon-192/512` | 同上，带顶部冷光 |
| `apple-touch-icon.png`（180） | **直角满铺、不许圆角** —— iOS 自己裁圆角，留边会显得缩了一圈 |
| `icon-maskable-512.png` | 图形缩到 `scale: 0.78`，否则安卓启动器裁圆形会把钩子切掉 |

这几个 PNG 是**全站唯一允许存在的 PNG**（Safari 的 `apple-touch-icon` 和部分安卓启动器不认 WebP），
`verify-assets.mjs` 对它们有白名单。

## 首屏加载动画（`index.html` 内联的 `#splash`）

一段雾里的加载画面，参考《黎明杀机》对局载入时的观感。主体是游戏那个**「计数划痕」标记**：

```
     │     │     │     │    四条竖线：x = 19 / 40 / 61 / 82（间距 21，线宽 7，间隙 14）
     │     │     │     │    左右两根 y 10→92（长 82）
     │     │     │     │    中间两根 y 6→96（长 90，只比左右长一点，两端各差 4）
      ╲                  一条斜线：左上 (-2,36.5) → 右下 (102,64.5)，约 15°，横穿四条
```

这个标记在设定上是「四个逃生者 + 一个屠夫」：四条竖血痕 + 一条斜痕（原图每条竖痕顶端
还压着骷髅，这里简化掉了）。所以形状按这个读法取：

- **整体接近正方形**（画满约 111×97，显示 112×112）；
- 四条竖线细而高、彼此留得开（线宽 7、间隙 14），像一组血痕而不是四根柱子；
- **中间两根比左右两根长一点**（中间 90、左右 82，两端各差 4）—— 差别是收着的，不是共用一条基线那种「中间戳出来」；
- 斜线**从左上划到右下**，只有 **~15°**，两端探出画布左右边缘 —— 它在四条竖线上的落点
  从左边的 y≈42 到右边的 y≈59，是最后才划上去的那一笔（= 屠夫）。

五条笔画**依次被「划」上去**（一笔接一笔，每条 0.31s、彼此错开 0.19s），
全部划完后短暂停留 → 整组淡出 → 从第一条重新开始。标志本身是**纯白**（`#e8e2d6`），
和游戏 logo 一致（黑底白标 / 白底黑标，都是单色）；背后是两层各自漂移的血色雾。
**画面上没有任何文字** —— 只有这个标记，所以它也不受字体加载影响。

### 「划」是怎么画出来的

每条 `path` 上写了 `pathLength="1"`，把自身长度归一化成 1，于是所有笔画共用
`stroke-dasharray: 1; stroke-dashoffset: 1 → 0` 就够了 —— **生长速度与线条长短无关**，
不会出现斜线先画完、竖线还在半路。方向由 `d` 的书写顺序决定：
竖线写 `M19 10V92`（**由上往下**），斜线写 `M-2 36.5L102 64.5`（由左上往右下）。

五条笔画各有一套 keyframes（`sp-line-1` ~ `sp-line-5`），只是时间窗不同：
`0→13 / 8→21 / 16→29 / 24→37 / 32→45 %`（整轮 2.4s）。
淡出挂在**整组** `.sp-tally` 上（86% → 93%），所以是「整块标记消失」而不是一条条褪掉；
100% 时 dashoffset 复位，下一轮从空白的雾里重新划起。

动画只用 `transform` / `opacity` / `stroke-dashoffset`，**不用任何滤镜**（iOS Safari 的老问题）。
系统开了「减少动效」时动画全停，但会额外把 `stroke-dashoffset` 强制归零，
否则停在初始值上整块标记都看不见。

### 为什么写死在 `index.html` 里，而不是做成 React 组件

它是**为了掩盖等待**而存在的，所以必须比 JS 包更早出现。写成组件的话它自己也要等 JS —— 就没有意义了。
内联之后它是 HTML 的一部分：**零外部请求**，浏览器解析完 `<head>` 就已经画出来了。

顺带解决了两件事：

- `html { background: #060608 }` 也内联了 —— 否则样式表下载完之前是一屏白闪。
- 这几 KB 内联 CSS 换来「首屏立刻有东西」，gzip 后约 1.1KB，比一次多余的网络往返便宜得多。

### 什么时候退场（含「最短一个循环」）

`src/lib/splash.ts` 的 `hideSplash()` 给 `#splash` 加 `.is-gone`（`opacity: 0`，0.32s），
`transitionend` 后 `remove()`，并带一个 700ms 定时兜底 —— 标签页在后台时 `transitionend`
可能不来，不兜底它就会一直挡着点击。

调用点在 `pages/Browse.tsx`，判据是**「第一份数据（`owners.json`）到齐」**，不是「React 挂载」：
挂载那一刻页面上还只有「正在雾中摸索…」一行字，动画多撑一会儿更连贯。
**出错也要退场**，否则用户会被永远挡在动画后面，看不到错误信息。

数据回得快时（本地、命中缓存，通常一两百毫秒）动画会被拦腰截断，看着像「闪了一下」。
所以 `hideSplash()` 卡了一个**最短展示时长 = 一个完整循环（2.4s）**：
起点来自 `index.html` 里的内联脚本记下的 `window.__splashT0 = performance.now()`
（HTML 解析到那里就开始计时，比在 JS 模块里取时间更准），不满一轮就等满再退。

⚠️ 代价是**每次首屏至少 2.4s**（包括缓存已经命中的情况）。想缩短就改 `splash.ts` 里的
`CYCLE_MS` 并同步改 `index.html` 里 `.sp-tally` 的时长；想完全去掉就设成 `0`。

### 想调的话

- 整轮时长：`.sp-tally` 与 `.sp-tally path` 上的 `2.4s`（两处要一起改，还要同步 `CYCLE_MS`）。
- 笔画间隔 / 快慢：五套 keyframes 里的百分比；「一间隔」目前是 8%（≈0.19s）。
- 标记尺寸：`.sp-tally` 的 `112 × 112`（viewBox 是 100×100，等比放大）。
- 笔画粗细与颜色：`stroke-width: 7` / `stroke: #e8e2d6`（骨白）、`stroke-linecap: butt`（平头，像刻出来的）。
- 竖线长短与间距：`d = "M19 10V92"` 这类 —— `M` 后的 y 是**顶端**（起点）、`V` 后的 y 是**下端**，
  所以四条是从上往下划的；想让某根反向生长，把两个 y 对调即可。
  x 之间差 21 就是间距。中间两根是 `M40 6V96`（两端各比左右长 4）。
- 斜线角度与长度：`d = "M-2 36.5L102 64.5"` —— dx 104、dy 28 ≈ 15°。
  想更陡就把 64.5 加大（36.5 减小），想更长就把 -2 / 102 往两边推
  （`.sp-tally` 是 `overflow: visible`，出画布也不会被裁）；方向反过来写 `M-2 64.5L102 36.5`。
- 雾的浓度：`.sp-fog` / `.sp-fog::after` 两层径向渐变的 alpha（0.17 / 0.14）。
- ⚠️ 雾的红是**写死的**，不是 `var(--accent)` —— 首帧时 `tokens.css` 还没加载、
  变量还没定义，而且阵营要到 hash 判完才知道。加载动画统一用游戏的招牌血红，不跟随阵营。

## 部署到 GitHub Pages

站点走 **Actions 构建 + 官方 Pages 部署**，不用「分支部署」——因为仓库根是工作区、
站点在 `app/` 子目录，而分支部署只支持 `/` 或 `/docs`；而且 Vite 产物不该提交进仓库。
（`gh-pages` 那条路已弃用：两套机制只能有一套管着 Pages，留着只会互相打架。）

### 域名：dbd.howerlin.top

- `howerlin.top` 是**用户站**（`howerrr.github.io` 仓库）的自定义域名，绑在你博客上，
  不能同时给这个站用 —— GitHub 的自定义域名只能绑**域名根**，也加不了路径。
- 所以本站用子域名 **`dbd.howerlin.top`**。
- 自定义域名是根路径 → **base 用默认的 `/`**，`VITE_BASE` 不需要设。

### 三件手动的事（各一次）

**1. DNS 加一条 CNAME**

| 类型 | 主机记录 | 值 |
|---|---|---|
| CNAME | `dbd` | `howerrr.github.io` |

**2. 仓库 Settings → Pages**

- **Source** 选 **GitHub Actions**（不是 Deploy from a branch）
- **Custom domain** 填 `dbd.howerlin.top` → Save（GitHub 会去校验 DNS）
- 等一会儿出现 **Enforce HTTPS** 勾上（证书签发可能要几分钟到几小时）

**3. 推代码**

```bash
git push
```

之后每次 push 到 `main` 都会自动：`npm ci` → 类型检查 → 单测 → 构建 → 产物自检 → 部署。

### 排查：`actions/configure-pages` 这一步失败

前面的类型检查、单测、构建都过了，却卡在 `Run actions/configure-pages@v5`，
报类似 `Get Pages site failed. Please verify that the repository has Pages enabled
and configured to build using GitHub Actions` —— **问题不在代码**，而是仓库设置。

这个 action 只做一件事：跟 GitHub 确认该仓库的 Pages 已启用、且 `build_type = workflow`。
仓库里 `has_pages` 已经是 `true` 但 Source 选的是 **Deploy from a branch** 时，
`build_type` 是 `legacy`，它就会失败。

去 **Settings → Pages → Build and deployment → Source** 改选 **GitHub Actions** 即可，
然后 Actions 页 → `Deploy to GitHub Pages` → **Run workflow** 重跑，不用改代码。

> 如果 Source 停在 `main / (root)`，`https://<user>.github.io/<repo>/` 会把**整个仓库源码**
> 当静态站发布出去（源码、package.json 全都能下载）。Cloudflare 那次就是这个症状。

### ⚠️ `app/public/CNAME` 不能删

内容是 `dbd.howerlin.top`，构建后成为 `dist/CNAME` 一起上传。

**Actions 部署必须这么做**：否则每次部署都会把 Settings 里的 Custom domain 清空，
域名反复掉（这是 Actions + 自定义域名最常见的坑）。

### 上线后核查

```bash
npm run verify:deploy https://dbd.howerlin.top/
```

检查**线上行为**：入口 JS/CSS 是否存在（能第一时间抓到「部署了源码而不是产物」）、
manifest 能否解析、不存在的 JSON 返回什么、抽样图片能否取到。
GitHub Pages 没有 `_headers`，所以缓存那几项会显示「缺少响应头」——那是预期内的。

### 上线前自检

```bash
npm run check   # typecheck + 单测 + 构建 + 产物自检
```

`verify-assets.mjs` 检查：每个 `/icons/` 引用都能在 dist 里找到真实文件、
CSS 里的 `url()` 都存在、没有 PNG 残留、配件索引条数与分包一致、
每个角色正好 3 个技能、入口资源与 manifest 都在产物里，并打印各页面的首次加载体积。
带 base 构建时也能跑（脚本会自动剥掉 `VITE_BASE` 前缀再比对文件）。

### 两个脚本别混用

| 脚本 | 用在哪 |
|---|---|
| `npm test` | CI。不带隔离 flag —— `--test-isolation` 在 Node 22 上叫 `--experimental-test-isolation`，写旧名会直接 `bad option` |
| `npm run test:one-process` | 受限环境（禁止 spawn 子进程）里用；默认隔离要 fork 子进程，那里会 `EPERM` |

### 顺带记一笔：`vite.config.ts` 需要 `@types/node`

`base` 从 `process.env.VITE_BASE` 读，没装 `@types/node` 就会
`TS2591: Cannot find name 'process'`，CI 的 typecheck 直接挂。
`tsconfig.json` 的 `types` 也要包含 `"node"`（那里只列了 `vite/client` 时会挡掉自动引入）。

---

## 附：之前用 Cloudflare 时踩的坑

（保留作参考。若哪天换回 Cloudflare，这些结论仍然有效。）

### 部署成 Worker 时的大坑

Cloudflare 的域名形如 `xxx.workers.dev` 说明项目是 **Worker** 而不是 Pages。
`wrangler.toml` 里必须用 **`[assets] directory`**：

```toml
[assets]
directory = "./dist"
```

如果误写成 Pages 专用的 `pages_build_output_dir = "dist"`，Worker 的 `wrangler deploy`
不认这个键、又没有 `main`，就会**把项目目录整个当静态资源传上去**。后果：

- 线上可以下载到 `/src/main.tsx`、`/package.json`、`/wrangler.toml`
- 首页返回**未构建的源码 `index.html`**（引用 `/src/main.tsx`），浏览器白屏
- 所有 `/assets/*`、`/data/*`、`/icons/*` 全部 404

`verify-deploy.mjs` 的第 [3] 项（入口 JS/CSS 是否存在）就是为了第一时间抓到这个。

### Cloudflare 专用的两个元文件

`public/_redirects`（SPA 回退 `/* → /index.html 200`）与 `public/_headers`（四档缓存）。
注意 `_redirects` 会把**不存在的 JSON 也回退成 index.html 并返回 200**，
所以 `api.ts` 不能只看 `res.ok`，必须校验 `content-type` 含 `json` —— 这个兜底在
GitHub Pages 下同样保留（那里是干净的 404，但 Vite dev server 仍会回退成 HTML）。

改用 GitHub Pages 后这两个文件已删除：Pages 不识别它们，而且会被当普通文件公开下载。


### 真机打磨清单（W4，需要在手机上逐条过）

| # | 检查项 | 期望 |
|---|---|---|
| 1 | 首次冷启动（清缓存）开杀手总览 | ≈1.1MB，4G 下 2 秒内出图 |
| 2 | 从列表点进某个杀手 | 抽屉不闪、图标全部加载 |
| 3 | 搜索里连打 3~4 个字 | 无卡顿（重点验「气场」这种大词） |
| 4 | 多选 2 个筛选词（如 图腾 + 无法侦测） | 结果收敛到 2 条，点进去能自动打开抽屉 |
| 5 | 打开搜索 / 关闭搜索 | 主区先回顶部，关掉后回到原来的滚动位置 |
| 6 | 角色卡长按 | **没有红框**、不弹「存储图像」动作单 |
| 7 | 抽屉下滑 90px | 关闭；上滑不关 |
| 8 | 切到人类 Tab 再切回 | 回到顶部，已选的 `无法侦测` 被自动剔除 |
| 9 | iPhone 刘海屏 / 灵动岛 | 顶栏不压状态栏，底部 Tab 不压 Home 指示条 |
| 10 | 搜索框聚焦 | 页面**不放大**（`font-size: 16px` 保证的） |
| 11 | 系统开「减弱动态效果」 | 所有过渡基本消失 |
| 12 | 断网后重开 | 有 HTTP 缓存的页面仍能显示（`/icons` 7 天、`/data` 10 分钟） |

窄屏（≤375px）下 6 列卡片约 54px 宽。如果真机上觉得挤，
把 `tokens.css` 的 `--cols-char` 降到 5 即可（一改全站跟着变）。

**合规**：底部信息区（`src/components/Footer.tsx`）必须保留 ——
它承担 CC BY-NC-SA 的 **BY 署名**（含指向协议文本的链接）和「非官方、非商业」声明，
不挂广告、不接第三方统计。落款行右侧另有「联系作者」入口指向作者 B 站主页。
为控制行数，说明已合并成一段（约 2~3 行）+ 一行落款；
落款行是 `更新于 2026-11-24 · [icon] 联系作者`，**与说明段一样靠左**，别再拆成多组小节。
建议再开 Cloudflare Access（免费版）给整站加邮箱验证 —— 站点私有能显著降低素材版权风险。
