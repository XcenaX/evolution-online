// One tooltip for the whole table: any element with `data-tip` shows its text on hover (long press on touch).
import { useEffect, useState } from 'react';

export function Tip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null);
  useEffect(() => {
    let cur: Element | null = null;
    let press: ReturnType<typeof setTimeout> | undefined;
    const show = (el: Element) => {
      const text = el.getAttribute('data-tip');
      // the selected animal shows its action buttons instead
      if (!text || el.closest('.animal.selected')) return setTip(null);
      const r = el.getBoundingClientRect();
      const below = r.top < 90;
      setTip({ text, x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below });
    };
    const over = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
      if (el === cur) return;
      cur = el;
      if (el) show(el);
      else setTip(null);
    };
    const down = (e: PointerEvent) => {
      // a click changes what is under the pointer (selection, buttons): drop the tip
      setTip(null);
      if (e.pointerType !== 'touch') return;
      const el = (e.target as Element | null)?.closest?.('[data-tip]');
      clearTimeout(press);
      if (el) press = setTimeout(() => show(el), 450);
    };
    const up = () => {
      clearTimeout(press);
      setTimeout(() => setTip(null), 1400);
    };
    const hide = () => {
      cur = null;
      setTip(null);
    };
    document.addEventListener('mouseover', over);
    document.addEventListener('pointerdown', down);
    document.addEventListener('pointerup', up);
    document.addEventListener('scroll', hide, true);
    return () => {
      document.removeEventListener('mouseover', over);
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('scroll', hide, true);
    };
  }, []);
  if (!tip) return null;
  const x = Math.max(130, Math.min(innerWidth - 130, tip.x));
  return (
    <div className={`tip ${tip.below ? 'below' : 'above'}`} style={{ left: x, top: tip.y }}>
      {tip.text}
    </div>
  );
}
