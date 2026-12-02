/**
 * 设备能力判定。
 *
 * `mouseenter` / `mouseleave` 在触摸设备上也会被触发（点一下就 enter），
 * 所以「悬停预览」这类交互必须先确认：**有精确指针、而且真的能悬停**。
 * 用 `(hover: hover) and (pointer: fine)` —— 手机 / 平板（含接鼠标的 iPad 的触摸态）
 * 都会判定为 false，触屏上仍然只有「点击」这一种打开方式。
 */
export function canHover(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}
