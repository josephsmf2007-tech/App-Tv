import { RefObject } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { PlayerSnapshot, Track } from '../../types/music';

interface YouTubeEngineProps {
  containerRef: RefObject<HTMLDivElement | null>;
  currentTrack: Track | null;
  snapshot: PlayerSnapshot;
  isVisible: boolean;
  onHide: () => void;
}

/**
 * Contenedor persistente para YouTube IFrame Player API.
 * Permanece montado al cambiar de vista para no interrumpir la reproducción real.
 */
export function YouTubeEngine({
  containerRef,
  currentTrack,
  snapshot,
  isVisible,
  onHide,
}: YouTubeEngineProps) {
  const showFrame = isVisible && Boolean(currentTrack?.youtubeVideoId);

  return (
    <div
      className={
        showFrame
          ? 'fixed right-6 bottom-[122px] z-40 w-[380px] max-w-[calc(100vw-3rem)] overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0c0c10] shadow-[0_24px_60px_rgba(0,0,0,0.85)] lg:right-8 lg:w-[440px]'
          : 'pointer-events-none fixed right-0 bottom-0 h-[135px] w-[240px] opacity-0'
      }
      aria-hidden={!showFrame}
    >
      {showFrame && (
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#111116] px-4 py-2.5">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold text-white">
              {currentTrack?.title}
            </p>
            <p className="truncate text-xs text-zinc-400">
              {currentTrack?.artist} · YouTube IFrame
            </p>
          </div>
          <button
            type="button"
            data-tv-item="true"
            onClick={onHide}
            aria-label="Minimizar reproductor de video"
            className="tv-focusable tv-focusable-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.10] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className={showFrame ? 'relative aspect-video w-full bg-black' : 'h-full w-full'}>
        <div ref={containerRef} className="h-full w-full" />
        {showFrame && snapshot.status === 'error' && snapshot.errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0c0c10]/95 p-6 text-center">
            <AlertCircle className="h-7 w-7 text-red-400" />
            <p className="font-display text-sm font-semibold text-white">
              No se pudo reproducir el video
            </p>
            <p className="text-xs leading-relaxed text-zinc-400">
              {snapshot.errorMessage}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
