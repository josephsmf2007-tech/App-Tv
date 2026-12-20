import { RefObject } from 'react';
import { AlertCircle } from 'lucide-react';
import { PlayerDeck } from '../../hooks/useYouTubePlayer';
import { PlayerSnapshot, Track } from '../../types/music';

interface YouTubeEngineProps {
  audioContainerRef: RefObject<HTMLDivElement | null>;
  videoContainerRef: RefObject<HTMLDivElement | null>;
  visualDeck: PlayerDeck;
  currentTrack: Track | null;
  snapshot: PlayerSnapshot;
  isFullscreenStage: boolean;
}

/**
 * Motor dual persistente para YouTube IFrame Player API:
 * - Deck de Audio: siempre oculto, dedicado a la pista original de estudio.
 * - Deck de Video: permanece preparado en segundo plano y hace crossfade suave
 *   de opacidad justo cuando el video confirma fotogramas reales (PLAYING).
 */
export function YouTubeEngine({
  audioContainerRef,
  videoContainerRef,
  visualDeck,
  currentTrack,
  snapshot,
  isFullscreenStage,
}: YouTubeEngineProps) {
  const hasVideo = Boolean(
    currentTrack?.officialVideoId || currentTrack?.audioVideoId || currentTrack?.youtubeVideoId
  );
  const showFullVideo = isFullscreenStage && visualDeck === 'video' && hasVideo;
  const isError = snapshot.status === 'error' && Boolean(snapshot.errorMessage);

  return (
    <>
      {/* Persistent Audio Deck (always off-screen, zero visual bleed) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed right-0 bottom-0 h-[135px] w-[240px] opacity-0"
      >
        <div
          ref={audioContainerRef}
          className="h-full w-full [&_iframe]:h-full [&_iframe]:w-full"
        />
      </div>

      {/* Persistent Official Video Deck (crossfades smoothly only once PLAYING) */}
      <div
        aria-hidden={!showFullVideo}
        className={`fixed inset-0 z-40 h-screen w-screen overflow-hidden bg-black transition-opacity duration-300 ease-out ${
          showFullVideo ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div
          ref={videoContainerRef}
          className="pointer-events-none h-full w-full [&_iframe]:pointer-events-none [&_iframe]:h-full [&_iframe]:w-full"
        />

        {showFullVideo && isError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[#0c0c10]/95 p-6 text-center">
            <AlertCircle className="h-7 w-7 text-red-400" />
            <p className="font-display text-sm font-semibold text-white">
              No se pudo reproducir el video oficial
            </p>
            <p className="text-xs leading-relaxed text-zinc-400">
              {snapshot.errorMessage}
            </p>
          </div>
        )}
      </div>
    </>
  );
}
