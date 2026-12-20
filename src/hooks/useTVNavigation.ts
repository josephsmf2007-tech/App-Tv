import { useEffect } from 'react';

interface UseTVNavigationOptions {
  enabled: boolean;
  hasActiveModal: boolean;
  onBack: () => void;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

type Direction = 'up' | 'down' | 'left' | 'right';

function isVisibleFocusable(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findNextElement(current: HTMLElement, dir: Direction): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('[data-tv-item="true"]')
  ).filter((el) => el !== current && isVisibleFocusable(el));

  if (candidates.length === 0) return null;

  const origin = current.getBoundingClientRect();
  const ox = origin.left + origin.width / 2;
  const oy = origin.top + origin.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = cx - ox;
    const dy = cy - oy;

    let isInDirection = false;
    let primaryDist = 0;
    let crossDist = 0;

    if (dir === 'right') {
      isInDirection = dx > 12;
      primaryDist = dx;
      crossDist = Math.abs(dy);
    } else if (dir === 'left') {
      isInDirection = dx < -12;
      primaryDist = -dx;
      crossDist = Math.abs(dy);
    } else if (dir === 'down') {
      isInDirection = dy > 12;
      primaryDist = dy;
      crossDist = Math.abs(dx);
    } else if (dir === 'up') {
      isInDirection = dy < -12;
      primaryDist = -dy;
      crossDist = Math.abs(dx);
    }

    if (!isInDirection) continue;

    // Heavily weight orthogonal alignment so D-pad rows/columns feel crisp
    const score = primaryDist + crossDist * 2.15;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

function markFocused(target: HTMLElement | null) {
  document.querySelectorAll('[data-tv-focused="true"]').forEach((node) => {
    node.removeAttribute('data-tv-focused');
  });
  if (target) {
    target.setAttribute('data-tv-focused', 'true');
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: 'smooth',
    });
  }
}

export function useTVNavigation({
  enabled,
  hasActiveModal,
  onBack,
  onPlayPause,
  onNext,
  onPrevious,
}: UseTVNavigationOptions) {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      // Media remote keys work globally even when browsing
      if (event.key === 'MediaPlayPause' || event.key === 'MediaPlay' || event.key === 'MediaPause') {
        event.preventDefault();
        onPlayPause();
        return;
      }
      if (event.key === 'MediaTrackNext') {
        event.preventDefault();
        onNext();
        return;
      }
      if (event.key === 'MediaTrackPrevious') {
        event.preventDefault();
        onPrevious();
        return;
      }

      if (event.key === ' ' && !isTyping && target?.tagName !== 'BUTTON') {
        event.preventDefault();
        onPlayPause();
        return;
      }

      // Back button on Android TV / Escape on desktop
      if (event.key === 'Escape' || event.key === 'GoBack' || event.key === 'BrowserBack') {
        event.preventDefault();
        onBack();
        return;
      }

      if (isTyping) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          // Allow exiting input with D-pad up/down
          const dir: Direction = event.key === 'ArrowDown' ? 'down' : 'up';
          const next = target ? findNextElement(target, dir) : null;
          if (next) {
            event.preventDefault();
            markFocused(next);
          }
        }
        return;
      }

      const directionMap: Record<string, Direction | undefined> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
      };

      const direction = directionMap[event.key];
      if (!direction) return;

      event.preventDefault();

      const activeEl = document.activeElement as HTMLElement | null;
      const current =
        activeEl && activeEl.getAttribute('data-tv-item') === 'true'
          ? activeEl
          : (document.querySelector('[data-tv-focused="true"]') as HTMLElement | null);

      if (!current || !document.body.contains(current)) {
        const firstScope = hasActiveModal ? '[data-tv-modal="true"] [data-tv-item="true"]' : '[data-tv-item="true"]';
        const first = document.querySelector<HTMLElement>(firstScope);
        markFocused(first);
        return;
      }

      const next = findNextElement(current, direction);
      if (next) {
        // Keep focus inside active modal when one is open
        if (hasActiveModal && !next.closest('[data-tv-modal="true"]')) {
          return;
        }
        markFocused(next);
      }
    };

    const onPointerDown = () => {
      document.querySelectorAll('[data-tv-focused="true"]').forEach((node) => {
        node.removeAttribute('data-tv-focused');
      });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [enabled, hasActiveModal, onBack, onNext, onPlayPause, onPrevious]);
}
