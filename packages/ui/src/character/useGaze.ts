import { useEffect, type RefObject } from 'react';

const REACH = 3;

/** Points --gaze-x and --gaze-y of an element at the cursor, in SVG units */
export function useGaze(ref: RefObject<SVGSVGElement>, active: boolean): void {
  useEffect(() => {
    const element = ref.current;
    if (!active || !element) return;

    const look = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      const x = event.clientX - (box.left + box.width / 2);
      const y = event.clientY - (box.top + box.height * 0.6);
      const distance = Math.hypot(x, y) || 1;
      const reach = Math.min(REACH, distance / 40);
      element.style.setProperty('--gaze-x', `${(x / distance) * reach}px`);
      element.style.setProperty('--gaze-y', `${(y / distance) * reach}px`);
    };

    window.addEventListener('pointermove', look);
    return () => {
      window.removeEventListener('pointermove', look);
      element.style.removeProperty('--gaze-x');
      element.style.removeProperty('--gaze-y');
    };
  }, [ref, active]);
}
