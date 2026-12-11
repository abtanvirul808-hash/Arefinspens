import React, { useEffect, useRef, useState } from 'react';

interface FadeUpProps {
  children: React.ReactNode;
  delay?: number;
  yOffset?: number;
  className?: string;
}

type VisibilityPhase = 'visible' | 'hidden-below' | 'hidden-above';

function shouldDisableMotion(): boolean {
  if (typeof window === 'undefined') return true;
  const reducedAttr = document.documentElement.getAttribute('data-reduced-motion') === 'true';
  const reducedMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  return reducedAttr || Boolean(reducedMedia) || typeof IntersectionObserver === 'undefined';
}

export const FadeUp: React.FC<FadeUpProps> = ({
  children,
  delay = 0,
  yOffset = 22,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [motionDisabled, setMotionDisabled] = useState<boolean>(() => shouldDisableMotion());
  const [phase, setPhase] = useState<VisibilityPhase>(() =>
    shouldDisableMotion() ? 'visible' : 'hidden-below'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncMotionPreference = () => {
      const disabled = shouldDisableMotion();
      setMotionDisabled(disabled);
      if (disabled) {
        setPhase('visible');
      }
    };

    const mediaQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    mediaQuery?.addEventListener?.('change', syncMotionPreference);

    const attrObserver = new MutationObserver(syncMotionPreference);
    attrObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-reduced-motion'],
    });

    return () => {
      mediaQuery?.removeEventListener?.('change', syncMotionPreference);
      attrObserver.disconnect();
    };
  }, []);

  useEffect(() => {
    if (motionDisabled) {
      setPhase('visible');
      return;
    }

    const el = ref.current;
    if (!el) {
      setPhase('visible');
      return;
    }

    const initialRect = el.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const isTall = initialRect.height > 360;
    const topInset = isTall ? 72 : 84;
    const bottomInset = isTall ? 16 : 44;

    if (initialRect.top < vh - bottomInset && initialRect.bottom > topInset) {
      setPhase('visible');
    } else if (initialRect.bottom <= topInset) {
      setPhase('hidden-above');
    } else {
      setPhase('hidden-below');
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setPhase('visible');
          } else {
            const rootTop = entry.rootBounds ? entry.rootBounds.top : topInset;
            setPhase(entry.boundingClientRect.top <= rootTop ? 'hidden-above' : 'hidden-below');
          }
        }
      },
      {
        threshold: isTall ? 0.01 : 0.05,
        rootMargin: `-${topInset}px 0px -${bottomInset}px 0px`,
      }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [motionDisabled]);

  const isVisible = motionDisabled || phase === 'visible';
  const hiddenY = phase === 'hidden-above' ? -Math.round(yOffset * 0.9) : yOffset;

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: isVisible ? 1 : 0,
        transform: isVisible
          ? 'translate3d(0, 0, 0) scale(1)'
          : `translate3d(0, ${hiddenY}px, 0) scale(0.98)`,
        transitionProperty: motionDisabled ? 'none' : 'opacity, transform',
        transitionDuration: isVisible ? '420ms' : '280ms',
        transitionTimingFunction: isVisible
          ? 'cubic-bezier(0.16, 1, 0.3, 1)'
          : 'cubic-bezier(0.4, 0, 0.2, 1)',
        transitionDelay:
          !motionDisabled && isVisible && delay > 0
            ? `${Math.min(Math.round(delay * 1000), 180)}ms`
            : '0ms',
        willChange: motionDisabled ? 'auto' : 'opacity, transform',
      }}
    >
      {children}
    </div>
  );
};
