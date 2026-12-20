import {
  AlertCircle,
  Heart,
  ListPlus,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTime } from '../../services/youtubeApi';
import { PlayerSnapshot, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface PlayerBarProps {
  currentTrack: Track | null;
  snapshot: PlayerSnapshot;
  isFavorite: boolean;
  canPrevious: boolean;
  canNext: boolean;
  isVideoVisible: boolean;
  onTogglePlayPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleMute: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleFavorite: () => void;
  onAddToPlaylist: () => void;
  onToggleVideo: () => void;
  onOpenNowPlaying: () => void;
  onOpenLinkPrompt: () => void;
}

function getStatusLabel(snapshot: PlayerSnapshot, track: Track | null): string {
  if (!track) return 'Selecciona una pista o carga un video de YouTube';
  if (!track.youtubeVideoId) return 'Sin video de YouTube vinculado';
  switch (snapshot.status) {
    case 'loading':
      return 'Conectando con YouTube';
    case 'buffering':
      return 'Cargando audio';
    case 'playing':
      return 'Reproduciendo desde YouTube';
    case 'paused':
      return 'En pausa';
    case 'ended':
      return 'Finalizado';
    case 'error':
      return snapshot.errorMessage || 'Error de reproducción';
    default:
      return 'Listo para reproducir';
  }
}

export function PlayerBar({
  currentTrack,
  snapshot,
  isFavorite,
  canPrevious,
  canNext,
  isVideoVisible,
  onTogglePlayPause,
  onPrevious,
  onNext,
  onSeek,
  onToggleMute,
  onVolumeChange,
  onToggleFavorite,
  onAddToPlaylist,
  onToggleVideo,
  onOpenNowPlaying,
  onOpenLinkPrompt,
}: PlayerBarProps) {
  const hasRealVideo = Boolean(currentTrack?.youtubeVideoId);
  const isPlaying = snapshot.status === 'playing';
  const isBusy = snapshot.status === 'loading' || snapshot.status === 'buffering';
  const hasDuration = hasRealVideo && snapshot.duration > 0;
  const progressPct = hasDuration
    ? Math.min(100, (snapshot.currentTime / snapshot.duration) * 100)
    : 0;
  const statusLabel = getStatusLabel(snapshot, currentTrack);

  return (
    <footer
      aria-label="Reproductor musical"
      className="relative z-30 shrink-0 border-t border-white/[0.08] bg-[#0e0e12]/95 px-6 py-4 backdrop-blur-md lg:px-8"
    >
      {/* Top hairline progress track */}
      <div className="mb-3.5 flex items-center gap-3">
        <span className="font-mono-time w-12 text-right text-xs text-zinc-400">
          {hasRealVideo ? formatTime(snapshot.currentTime) : '--:--'}
        </span>
        <div className="relative flex flex-1 items-center">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.12]">
            <div
              className="h-full bg-[#e50914] transition-[width] duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {hasDuration && (
            <input
              type="range"
              min={0}
              max={Math.floor(snapshot.duration)}
              step={1}
              value={Math.min(Math.floor(snapshot.currentTime), Math.floor(snapshot.duration))}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Posición de reproducción"
              className="absolute inset-0 h-5 w-full cursor-pointer opacity-0"
            />
          )}
        </div>
        <span className="font-mono-time w-12 text-xs text-zinc-400">
          {hasDuration ? formatTime(snapshot.duration) : '--:--'}
        </span>
      </div>

      <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-[minmax(0,1.2fr)_auto_minmax(0,1fr)]">
        {/* Track metadata (clickable to open full-screen Now Playing) */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            data-tv-item="true"
            disabled={!currentTrack}
            onClick={onOpenNowPlaying}
            aria-label="Abrir reproductor a pantalla completa"
            className="tv-focusable flex min-w-0 flex-1 items-center gap-4 rounded-xl p-1 text-left transition-colors hover:bg-white/[0.05] disabled:pointer-events-none"
          >
            <CoverArt
              src={currentTrack?.coverUrl}
              alt={currentTrack?.title || 'Sin pista activa'}
              monogram={currentTrack?.coverMonogram || 'ST'}
              accent={currentTrack?.coverAccent || '#27272a'}
              className="h-14 w-14 shrink-0"
              showFallbackIcon={!currentTrack}
            />
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold text-white">
                {currentTrack ? currentTrack.title : 'Sin reproducción activa'}
              </p>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400">
                <span className="truncate">
                  {currentTrack ? currentTrack.artist : 'SONORA TV'}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`truncate ${
                    snapshot.status === 'error' ? 'text-red-400' : 'text-zinc-400'
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
            </div>
          </button>
          {currentTrack && (
            <div className="ml-1 flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-tv-item="true"
                onClick={onAddToPlaylist}
                aria-label="Añadir a una lista"
                className="tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
              >
                <ListPlus className="h-5 w-5" />
              </button>
              <button
                type="button"
                data-tv-item="true"
                onClick={onToggleFavorite}
                aria-label={isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                className="tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
              >
                <Heart
                  className={`h-5 w-5 ${isFavorite ? 'fill-[#e50914] text-[#e50914]' : ''}`}
                />
              </button>
            </div>
          )}
        </div>

        {/* Center transport controls */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            data-tv-item="true"
            disabled={!canPrevious}
            onClick={onPrevious}
            aria-label="Anterior"
            className="tv-focusable tv-focusable-btn flex h-11 w-11 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <SkipBack className="h-5 w-5" />
          </button>

          {hasRealVideo ? (
            <button
              type="button"
              data-tv-item="true"
              onClick={onTogglePlayPause}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="tv-focusable tv-focusable-btn flex h-13 w-13 items-center justify-center rounded-full bg-white text-black hover:bg-zinc-200"
            >
              {isBusy ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-6 w-6 fill-current" />
              ) : (
                <Play className="ml-0.5 h-6 w-6 fill-current" />
              )}
            </button>
          ) : (
            <button
              type="button"
              data-tv-item="true"
              onClick={onOpenLinkPrompt}
              aria-label="Cargar video de YouTube"
              className="tv-focusable tv-focusable-btn flex h-12 items-center gap-2 rounded-full bg-[#e50914] px-5 text-sm font-semibold text-white hover:bg-[#f01722] whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Cargar YouTube</span>
            </button>
          )}

          <button
            type="button"
            data-tv-item="true"
            disabled={!canNext}
            onClick={onNext}
            aria-label="Siguiente"
            className="tv-focusable tv-focusable-btn flex h-11 w-11 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <SkipForward className="h-5 w-5" />
          </button>
        </div>

        {/* Volume & Video toggle */}
        <div className="flex items-center justify-end gap-3">
          {snapshot.status === 'error' && snapshot.errorMessage && (
            <span
              className="hidden items-center gap-1.5 text-xs text-red-400 xl:flex"
              title={snapshot.errorMessage}
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="max-w-[180px] truncate">Revisar video</span>
            </span>
          )}

          <button
            type="button"
            data-tv-item="true"
            onClick={onToggleVideo}
            disabled={!hasRealVideo}
            aria-label={isVideoVisible ? 'Ocultar video de YouTube' : 'Mostrar video de YouTube'}
            className="tv-focusable tv-focusable-btn hidden h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap shrink-0 sm:flex"
          >
            {isVideoVisible ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
            <span>{isVideoVisible ? 'Ocultar' : 'Mini video'}</span>
          </button>

          <button
            type="button"
            data-tv-item="true"
            onClick={onOpenNowPlaying}
            disabled={!currentTrack}
            aria-label="Pantalla completa"
            className="tv-focusable tv-focusable-btn flex h-10 items-center gap-2 rounded-lg bg-white/[0.08] px-3 text-xs font-medium text-white hover:bg-white/[0.16] disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap shrink-0"
          >
            <Maximize2 className="h-4 w-4" />
            <span>Reproductor</span>
          </button>

          <button
            type="button"
            data-tv-item="true"
            onClick={onToggleMute}
            aria-label={snapshot.isMuted ? 'Activar sonido' : 'Silenciar'}
            className="tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.08] hover:text-white"
          >
            {snapshot.isMuted || snapshot.volume === 0 ? (
              <VolumeX className="h-5 w-5" />
            ) : (
              <Volume2 className="h-5 w-5" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={100}
            value={snapshot.isMuted ? 0 : snapshot.volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Volumen"
            className="h-1.5 w-24 cursor-pointer accent-[#e50914]"
          />
        </div>
      </div>
    </footer>
  );
}
