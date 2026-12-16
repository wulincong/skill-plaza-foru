import { useEffect, useRef, useState } from 'react';

/**
 * Reports once whether an element has come near the viewport.
 *
 * The gallery has 100+ charts; mounting them all on load would make first paint slow,
 * so each card waits until it scrolls close. Once visible it stays mounted, which keeps
 * a chart's own state (animations, selections) intact while the user scrolls around.
 */
export function useInView<T extends Element>(rootMargin = '800px 0px') {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || inView) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [inView, rootMargin]);

  return [ref, inView] as const;
}
