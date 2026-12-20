import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  Moon,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTime } from '../../services/youtubeApi';
import { PlayerSnapshot, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

export type RepeatMode = 'off' | 'all' | 'one';
export type NowPlayingMode = 'video' | 'audio';
export type VideoAvailability = 'available' | 'unavailable' | 'checking' | 'video-only';

interface NowPlayingViewProps {
  currentTrack: Track;
  queue: Track[];
  snapshot: PlayerSnapshot;
  isFavorite: boolean;
  canPrevious: boolean;
  canNext: boolean;
  mode: NowPlayingMode;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isQueueOpen: boolean;
  switchingMode?: boolean;
  videoAvailability?: VideoAvailability;
  noVideoMessage?: string | null;
  onClose: () => void;
  onTogglePlayPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleMute: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleFavorite: () => void;
  onAddToPlaylist: () => void;
  onChangeMode: (mode: NowPlayingMode) => void;
  onToggleQueue: () => void;
  onSelectQueueTrack: (track: Track) => void;
}

const AUTO_HIDE_DELAY_MS = 3500;

export function NowPlayingView({
  currentTrack,
  queue,
  snapshot,
  isFavorite,
  canPrevious,
  canNext,
  mode,
  shuffle,
  repeatMode,
  isQueueOpen,
  switchingMode = false,
  videoAvailability = 'checking',
  noVideoMessage = null,
  onClose,
  onTogglePlayPause,
  onPrevious,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleMute,
  onVolumeChange,
  onToggleFavorite,
  onAddToPlaylist,
  onChangeMode,
  onToggleQueue,
  onSelectQueueTrack,
}: NowPlayingViewProps) {
  const [darkCinema, setDarkCinema] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  const hasVideo = Boolean(
    currentTrack.audioVideoId || currentTrack.officialVideoId || currentTrack.youtubeVideoId
  );
  const showFullVideo = mode === 'video' && hasVideo;
  const isPlaying = snapshot.status === 'playing';
  const isBusy = snapshot.status === 'loading' || snapshot.status === 'buffering';
  const hasDuration = hasVideo && snapshot.duration > 0;
  const progressPct = hasDuration
    ? Math.min(100, (snapshot.currentTime / snapshot.duration) * 100)
    : 0;
  const remainingSec = hasDuration
    ? Math.max(0, snapshot.duration - snapshot.currentTime)
    : null;

  const scheduleHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (!isPlaying || isQueueOpen) {
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, AUTO_HIDE_DELAY_MS);
  }, [isPlaying, isQueueOpen]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  // Keep controls visible when paused or when queue drawer is open; auto-hide while playing
  useEffect(() => {
    if (!isPlaying || isQueueOpen) {
      setControlsVisible(true);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      return;
    }
    scheduleHide();
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [isPlaying, isQueueOpen, scheduleHide]);

  // Reveal controls on any remote/keyboard/pointer interaction
  useEffect(() => {
    const onActivity = () => revealControls();
    window.addEventListener('keydown', onActivity);
    window.addEventListener('mousemove', onActivity, { passive: true });
    window.addEventListener('touchstart', onActivity, { passive: true });
    return () => {
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('mousemove', onActivity);
      window.removeEventListener('touchstart', onActivity);
    };
  }, [revealControls]);

  const handleStageClick = () => {
    if (!controlsVisible) {
      revealControls();
      return;
    }
    onTogglePlayPause();
    revealControls();
  };

  const currentIdx = queue.findIndex((t) => t.id === currentTrack.id);
  const upcomingTracks =
    currentIdx >= 0 ? queue.slice(currentIdx + 1) : queue.filter((t) => t.id !== currentTrack.id);

  return (
    <div
      data-tv-modal="true"
      className={`fixed inset-0 z-50 flex overflow-hidden text-white ${
        showFullVideo ? 'bg-transparent' : 'bg-[#070709]'
      } ${!controlsVisible ? 'cursor-none' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Reproductor a pantalla completa"
    >
      {/* Full-bleed blurred album artwork backdrop when in Audio mode */}
      {!showFullVideo && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {currentTrack.coverUrl ? (
            <img
              src={currentTrack.coverUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full scale-110 object-cover opacity-55 blur-3xl saturate-125"
            />
          ) : (
            <div
              className="h-full w-full opacity-50"
              style={{
                background: `radial-gradient(circle at 60% 35%, ${currentTrack.coverAccent}66 0%, #070709 70%)`,
              }}
            />
          )}
        </div>
      )}

      {/* Atmospheric gradient scrims fade gently with controls */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          darkCinema ? 'bg-black/60 opacity-100' : 'bg-black/20 opacity-100'
        }`}
      />
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/92 transition-opacity duration-500 ${
          controlsVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent transition-opacity duration-500 ${
          controlsVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Main Stage Column */}
      <div className="relative z-10 flex h-full min-w-0 flex-1 flex-col justify-between gap-4 overflow-hidden px-8 py-5 lg:px-14 lg:py-7">
        {/* Minimal Floating Top Bar (context left, minimize right) */}
        <header
          className={`relative z-20 flex shrink-0 items-center justify-between gap-6 transition-all duration-500 ${
            controlsVisible
              ? 'translate-y-0 opacity-100'
              : 'pointer-events-none -translate-y-4 opacity-0'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <CoverArt
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              monogram={currentTrack.coverMonogram}
              accent={currentTrack.coverAccent}
              className="h-10 w-10 shrink-0 rounded-lg shadow-md"
            />
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-white/95">
                {currentTrack.album || 'SONORA TV'}
              </p>
              <p className="truncate text-xs text-white/65">
                {currentTrack.releaseType || 'Reproduciendo ahora'}
                {hasVideo
                  ? showFullVideo
                    ? ' · Video oficial'
                    : videoAvailability === 'unavailable'
                      ? ' · Audio · Sin video oficial'
                      : ' · Audio'
                  : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-tv-item="true"
            onClick={onClose}
            aria-label="Volver a explorar"
            className="tv-focusable tv-focusable-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.10] text-white/85 backdrop-blur-md hover:bg-white/[0.18] hover:text-white"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
        </header>

        {/* Center Visual Focus (Click reveals controls if hidden, or toggles play/pause) */}
        <button
          type="button"
          onClick={handleStageClick}
          aria-label={
            !controlsVisible
              ? 'Mostrar controles'
              : isPlaying
                ? 'Pausar reproducción'
                : 'Iniciar reproducción'
          }
          className="relative flex min-h-0 flex-1 cursor-pointer items-center justify-center overflow-hidden py-2 focus:outline-none"
        >
          {!showFullVideo && controlsVisible && (
            <CoverArt
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              monogram={currentTrack.coverMonogram}
              accent={currentTrack.coverAccent}
              className="aspect-square h-full max-h-[340px] w-auto max-w-[min(340px,80vw)] rounded-2xl shadow-[0_28px_80px_rgba(0,0,0,0.75)] transition-all duration-500"
            />
          )}
        </button>

        {/* True Full-Screen Centered Showcase when controls are hidden in Audio mode */}
        {!showFullVideo && (
          <div
            className={`pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center px-8 text-center transition-all duration-500 ${
              !controlsVisible
                ? 'scale-100 opacity-100'
                : 'scale-95 opacity-0'
            }`}
          >
            <CoverArt
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              monogram={currentTrack.coverMonogram}
              accent={currentTrack.coverAccent}
              className="aspect-square w-[min(380px,46vh,80vw)] rounded-2xl shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
            />
            <h2 className="mt-8 max-w-4xl line-clamp-2 font-display text-3xl font-bold tracking-tight text-white lg:text-5xl">
              {currentTrack.title}
            </h2>
            <p className="mt-2.5 max-w-3xl line-clamp-2 text-lg text-white/75 lg:text-xl">
              {currentTrack.artist}
            </p>
          </div>
        )}

        {/* Clear in-player feedback when a song has no official video */}
        {noVideoMessage && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 top-20 z-30 flex justify-center px-6"
          >
            <div className="flex max-w-lg items-center gap-3.5 rounded-2xl border border-white/[0.14] bg-[#141419]/95 px-5 py-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-red-400">
                <VideoOff className="h-5 w-5" />
              </span>
              <div className="min-w-0 text-left">
                <p className="font-display text-sm font-semibold text-white lg:text-base">
                  {noVideoMessage}
                </p>
                <p className="text-xs text-zinc-400">
                  Se mantiene la reproducción en modo audio.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Lower Third Controls (auto-hide smoothly while playing) */}
        <section
          className={`relative z-20 shrink-0 space-y-4 transition-all duration-500 ${
            controlsVisible
              ? 'translate-y-0 opacity-100'
              : 'pointer-events-none translate-y-6 opacity-0'
          }`}
        >
          {/* Cover + Title + Artist + Heart */}
          <div className="flex items-end justify-between gap-6">
            <div className="flex min-w-0 items-center gap-5">
              {showFullVideo && (
                <CoverArt
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  monogram={currentTrack.coverMonogram}
                  accent={currentTrack.coverAccent}
                  className="h-20 w-20 shrink-0 rounded-xl shadow-[0_18px_48px_rgba(0,0,0,0.65)] lg:h-24 lg:w-24"
                />
              )}
              <div className="min-w-0">
                <h1 className="truncate font-display text-3xl font-bold tracking-tight text-white lg:text-5xl">
                  {currentTrack.title}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-base text-white/80 lg:text-lg">
                  <span className="truncate font-medium">{currentTrack.artist}</span>
                  {currentTrack.album && (
                    <>
                      <span aria-hidden="true" className="text-white/45">
                        ·
                      </span>
                      <span className="truncate text-white/65">{currentTrack.album}</span>
                    </>
                  )}
                  {currentTrack.year && (
                    <>
                      <span aria-hidden="true" className="text-white/45">
                        ·
                      </span>
                      <span className="font-mono-time text-sm text-white/65">
                        {currentTrack.year}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              data-tv-item="true"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
              className={`tv-focusable tv-focusable-btn flex h-12 w-12 shrink-0 items-center justify-center rounded-full backdrop-blur-md transition-colors ${
                isFavorite
                  ? 'bg-[#e50914] text-white'
                  : 'bg-white/[0.12] text-white hover:bg-white/[0.22]'
              }`}
            >
              <Heart className={`h-5 w-5 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Inline Play/Pause Circle + Edge-to-Edge Progress Timeline */}
          <div className="flex items-center gap-5">
            <button
              type="button"
              data-tv-item="true"
              onClick={onTogglePlayPause}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="tv-focusable tv-focusable-btn flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-black shadow-xl hover:bg-zinc-200"
            >
              {isBusy ? (
                <Loader2 className="h-6 w-6 animate-spin text-[#e50914]" />
              ) : isPlaying ? (
                <Pause className="h-6 w-6 fill-current" />
              ) : (
                <Play className="ml-0.5 h-6 w-6 fill-current" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <div className="relative flex h-6 items-center">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                  <div
                    className="h-full rounded-full bg-white transition-[width] duration-200"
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
                    className="absolute inset-0 h-6 w-full cursor-pointer opacity-0"
                  />
                )}
              </div>
              <div className="mt-1 flex items-center justify-between font-mono-time text-xs text-white/75">
                <span>{hasVideo ? formatTime(snapshot.currentTime) : '--:--'}</span>
                <span>
                  {remainingSec !== null ? `-${formatTime(remainingSec)}` : '--:--'}
                </span>
              </div>
            </div>
          </div>

          {/* Single Horizontal Controls Row: Transport Left + Actions Right */}
          <div className="flex flex-nowrap items-center justify-between gap-3 overflow-x-auto tv-scroll-none py-0.5">
            <div className="flex shrink-0 items-center gap-1 lg:gap-2">
              <button
                type="button"
                data-tv-item="true"
                disabled={!canPrevious}
                onClick={onPrevious}
                aria-label="Anterior"
                className="tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full text-white/90 hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-35 lg:h-11 lg:w-11"
              >
                <SkipBack className="h-5 w-5 fill-current" />
              </button>
              <button
                type="button"
                data-tv-item="true"
                disabled={!canNext}
                onClick={onNext}
                aria-label="Siguiente"
                className="tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full text-white/90 hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-35 lg:h-11 lg:w-11"
              >
                <SkipForward className="h-5 w-5 fill-current" />
              </button>
              <button
                type="button"
                data-tv-item="true"
                onClick={onToggleShuffle}
                aria-label={shuffle ? 'Desactivar aleatorio' : 'Activar aleatorio'}
                className={`tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/[0.12] lg:h-11 lg:w-11 ${
                  shuffle ? 'text-[#e50914]' : 'text-white/75'
                }`}
              >
                <Shuffle className="h-5 w-5" />
              </button>
              <button
                type="button"
                data-tv-item="true"
                onClick={onCycleRepeat}
                aria-label={`Repetir: ${repeatMode === 'off' ? 'desactivado' : repeatMode === 'all' ? 'cola' : 'una pista'}`}
                className={`tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/[0.12] lg:h-11 lg:w-11 ${
                  repeatMode !== 'off' ? 'text-[#e50914]' : 'text-white/75'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="h-5 w-5" />
                ) : (
                  <Repeat className="h-5 w-5" />
                )}
              </button>
              <button
                type="button"
                data-tv-item="true"
                onClick={onAddToPlaylist}
                aria-label="Añadir a lista"
                className="tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.12] hover:text-white lg:h-11 lg:w-11"
              >
                <ListPlus className="h-5 w-5" />
              </button>

              <div className="ml-1 flex items-center gap-2">
                <button
                  type="button"
                  data-tv-item="true"
                  onClick={onToggleMute}
                  aria-label={snapshot.isMuted ? 'Activar sonido' : 'Silenciar'}
                  className="tv-focusable tv-focusable-btn flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.12] hover:text-white lg:h-11 lg:w-11"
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
                  className="hidden h-1.5 w-20 cursor-pointer accent-[#e50914] sm:block lg:w-24"
                />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {hasVideo && (
                <button
                  type="button"
                  data-tv-item="true"
                  disabled={switchingMode}
                  onClick={() => onChangeMode(mode === 'video' ? 'audio' : 'video')}
                  className={`tv-focusable tv-focusable-btn flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium backdrop-blur-md transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 lg:px-4 lg:py-2.5 lg:text-sm ${
                    mode === 'audio' && videoAvailability === 'unavailable'
                      ? 'border border-white/[0.10] bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                      : mode === 'video' && videoAvailability === 'video-only'
                        ? 'border border-white/[0.10] bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                        : 'bg-white/[0.12] text-white hover:bg-white/[0.20]'
                  }`}
                >
                  {switchingMode ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-[#e50914]" />
                      <span>Sincronizando...</span>
                    </>
                  ) : mode === 'video' ? (
                    videoAvailability === 'video-only' ? (
                      <>
                        <Video className="h-4 w-4 text-zinc-400" />
                        <span>Solo video</span>
                      </>
                    ) : (
                      <>
                        <Music className="h-4 w-4" />
                        <span>Cambiar a audio</span>
                      </>
                    )
                  ) : videoAvailability === 'unavailable' ? (
                    <>
                      <VideoOff className="h-4 w-4 text-zinc-400" />
                      <span>Sin video oficial</span>
                    </>
                  ) : (
                    <>
                      <Video className="h-4 w-4" />
                      <span>Cambiar a video</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                data-tv-item="true"
                onClick={onToggleQueue}
                className={`tv-focusable tv-focusable-btn flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium backdrop-blur-md transition-colors whitespace-nowrap shrink-0 lg:px-4 lg:py-2.5 lg:text-sm ${
                  isQueueOpen
                    ? 'bg-white text-black'
                    : 'bg-white/[0.12] text-white hover:bg-white/[0.20]'
                }`}
              >
                <ListMusic className="h-4 w-4" />
                <span>Cola</span>
              </button>

              <button
                type="button"
                data-tv-item="true"
                onClick={() => setDarkCinema((d) => !d)}
                className={`tv-focusable tv-focusable-btn flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium backdrop-blur-md transition-colors whitespace-nowrap shrink-0 lg:px-4 lg:py-2.5 lg:text-sm ${
                  darkCinema
                    ? 'bg-[#e50914] text-white'
                    : 'bg-white/[0.12] text-white hover:bg-white/[0.20]'
                }`}
              >
                <Moon className="h-4 w-4" />
                <span>Modo oscuro</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Right Queue Drawer */}
      {isQueueOpen && (
        <aside
          aria-label="Cola de reproducción"
          className="relative z-20 flex h-full w-80 shrink-0 flex-col border-l border-white/[0.10] bg-black/75 p-6 backdrop-blur-xl lg:w-96"
        >
          <div>
            <h2 className="font-display text-sm font-semibold text-white/75">
              Reproduciendo ahora
            </h2>
            <div className="mt-3 flex items-center gap-3.5 rounded-xl bg-white/[0.08] p-2.5">
              <CoverArt
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                monogram={currentTrack.coverMonogram}
                accent={currentTrack.coverAccent}
                className="h-12 w-12 shrink-0 rounded-lg"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-semibold text-white">
                  {currentTrack.title}
                </p>
                <p className="truncate text-xs text-zinc-400">
                  {currentTrack.artist}
                </p>
              </div>
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#e50914]"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="mt-7 flex min-h-0 flex-1 flex-col">
            <h2 className="font-display text-sm font-semibold text-white/75">
              Siguiente en la cola
            </h2>

            {upcomingTracks.length === 0 ? (
              <p className="mt-4 text-sm leading-relaxed text-zinc-500">
                No hay más canciones en espera. Añade pistas desde Buscar o abre una lista de tu Biblioteca.
              </p>
            ) : (
              <div className="tv-scroll mt-3 flex-1 space-y-1.5 overflow-y-auto pr-1">
                {upcomingTracks.map((track) => (
                  <button
                    key={`q-${track.id}`}
                    type="button"
                    data-tv-item="true"
                    onClick={() => onSelectQueueTrack(track)}
                    className="tv-focusable flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/[0.08]"
                  >
                    <CoverArt
                      src={track.coverUrl}
                      alt={track.title}
                      monogram={track.coverMonogram}
                      accent={track.coverAccent}
                      className="h-11 w-11 shrink-0 rounded-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-sm font-medium text-white">
                        {track.title}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {track.artist}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
