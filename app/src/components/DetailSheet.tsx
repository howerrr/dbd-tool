import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Entry } from '../types';
import { KIND_LABEL, RARITY_LABEL } from '../types';
import { highlightNumbers } from '../lib/highlight';
import { rarityStyle } from '../lib/rarity';
import { Glyph } from './Icons';

const DRAG_CLOSE_PX = 90;

interface Props {
  entry: Entry | null;
  ownerName: string;
  /** 桌面端的「悬停预览」态：不显示遮罩、不吃指针事件、读屏当作提示而不是对话框 */
  preview?: boolean;
  onClose: () => void;
}

/**
 * 底部抽屉。
 * 关键实现点：
 * - 手势只挂在顶部把手上（touch-action:none），内容区保持原生滚动
 * - 下滑超过 90px 关闭
 * - 打开时把正文滚回顶部
 * - 描述里的「数值 + 单位」会被高亮（见 lib/highlight）
 * - **预览态**（桌面端鼠标划过图标格）：同样的内容，但不铺遮罩、`pointer-events: none`。
 *   后者是关键 —— 抽屉盖住底下的图标格时，如果它还能吃指针事件，
 *   鼠标就「离开」了图标格，抽屉立刻收起来，格子里又出现鼠标，于是无限闪烁。
 */
export function DetailSheet({ entry, ownerName, preview = false, onClose }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ on: false, startY: 0, dy: 0 });
  const open = entry !== null;

  /**
   * 关掉的那 0.3s 里继续显示**上一条**内容。
   * 如果 entry 一变 null 就把正文卸掉，抽屉会瞬间塌成一条只有内边距的空壳，
   * 再往下滑出 —— 桌面端会明显看到底部先出现一块空白圆角方框。
   * 所以这里留一份「最后一条非空条目」，让收起动画是一整张卡片滑下去。
   */
  const lastEntry = useRef<Entry | null>(null);
  if (entry) lastEntry.current = entry;
  const shown = entry ?? lastEntry.current;

  // 每次打开新的条目，正文滚回顶部
  useEffect(() => {
    if (!open) return;
    const body = sheetRef.current?.querySelector('.sheet__body');
    if (body) body.scrollTop = 0;
  }, [entry?.id, open]);

  const handleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { on: true, startY: e.clientY, dy: 0 };
    if (sheetRef.current) sheetRef.current.style.transition = 'none';
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.on) return;
    const dy = Math.max(0, e.clientY - drag.current.startY);
    drag.current.dy = dy;
    if (sheetRef.current) sheetRef.current.style.transform = `translateY(${dy}px)`;
  };

  const handleUp = () => {
    if (!drag.current.on) return;
    drag.current.on = false;
    const el = sheetRef.current;
    if (el) {
      el.style.transition = '';
      el.style.transform = '';
    }
    if (drag.current.dy > DRAG_CLOSE_PX) onClose();
  };

  // 详情里的文字与描边用 base 变体（更沉稳）；图标格的色条用 glow（见 Section）
  const rarityVars = rarityStyle(shown?.rarity, 'base');

  return (
    <>
      {/* 预览态不铺遮罩：那是「点住」的标志，悬停时铺一层会把整页压暗、还会拦住鼠标 */}
      <div className="backdrop" data-open={open && !preview} onClick={onClose} />
      <div
        ref={sheetRef}
        className="sheet"
        data-open={open}
        data-preview={preview && open ? 'true' : undefined}
        role={preview ? 'tooltip' : 'dialog'}
        aria-modal={preview ? undefined : 'true'}
        aria-label="条目详情"
      >
        <div
          className="sheet__handle"
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
        >
          <i />
        </div>

        <div className="sheet__body">
          {shown && (
            <>
              <div className="detail-head">
                <div className="detail-head__frame" data-kind={shown.kind} style={rarityVars}>
                  {shown.icon ? (
                    <img src={shown.icon} alt="" decoding="async" />
                  ) : (
                    <Glyph index={shown.glyph} />
                  )}
                </div>
                <div className="detail-head__txt">
                  <h2>{shown.title}</h2>
                  {shown.titleEn && <div className="detail-head__en">{shown.titleEn}</div>}
                  <div className="meta">
                    {shown.kind === 'addon' && shown.rarity ? (
                      <span className="chip chip--rarity" style={rarityVars}>
                        {RARITY_LABEL[shown.rarity]}
                      </span>
                    ) : (
                      <span className="chip">{KIND_LABEL[shown.kind]}</span>
                    )}
                    <span className="chip">{ownerName}</span>
                  </div>
                </div>
              </div>

              <div className="desc">
                {shown.description.length ? (
                  /* 项目符号：数据里用的是 ·（U+00B7），这里同时认 •（U+2022）和 ‧。
                     之前只判 '•'，导致所有条目其实都没走 .bullet 样式（退化成行内小点），
                     改成统一的判据。 */
                  shown.description.map((p, i) =>
                    /^[·•‧]\s*/.test(p) ? (
                      <p className="bullet" key={i}>
                        {highlightNumbers(p.replace(/^[·•‧]\s*/, ''))}
                      </p>
                    ) : (
                      <p key={i}>{highlightNumbers(p)}</p>
                    ),
                  )
                ) : (
                  <p className="desc__empty">描述待补录。</p>
                )}
              </div>

              {/* 能力的「补充数值」：从 wiki 抽出来的标签+数值行。
                  标签保留英文原文（官方中文要从游戏里抄，不自己翻），数值带中文单位。 */}
              {shown.numbers && shown.numbers.length > 0 && (
                <div className="numbers">
                  <div className="numbers__t">数值</div>
                  <ul className="numbers__list">
                    {shown.numbers.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}

              {shown.flavor && <div className="flavor">{shown.flavor}</div>}
            </>
          )}
        </div>
      </div>
    </>
  );
}
