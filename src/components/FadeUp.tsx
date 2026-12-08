import React, { useEffect, useRef, useState } from 'react';

interface FadeUpProps {
  children: React.ReactNode;
  delay?: number;
  yOffset?: number;
  className?: string;
}

export const FadeUp: React.FC<FadeUpProps> = ({
  children,
  delay = 0,
  yOffset = 18,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const reducedAttr = document.documentElement.getAttribute('data-reduced-motion') === 'true';
    const reducedMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    return reducedAttr || Boolean(reducedMedia) || typeof IntersectionObserver === 'undefined';
  });

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el) {
      setVisible(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 60) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.04, rootMargin: '80px 0px' }
    );

    observer.observe(el);

    const safetyTimer = window.setTimeout(() => {
      setVisible(true);
    }, 900);

    return () => {
      observer.disconnect();
      window.clearTimeout(safetyTimer);
    };
  }, [visible]);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate3d(0, 0, 0)' : `translate3d(0, ${yOffset}px, 0)`,
        transitionProperty: 'opacity, transform',
        transitionDuration: '420ms',
        transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
        transitionDelay: visible && delay > 0 ? `${Math.round(delay * 1000)}ms` : '0ms',
      }}
    >
      {children}
    </div>
  );
};
