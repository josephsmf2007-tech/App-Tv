import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadYouTubeIframeAPI,
  translateYouTubeError,
  YTPlayerInstance,
} from '../services/youtubeApi';
import { PlayerSnapshot, YouTubePlaybackStatus } from '../types/music';

export type PlayerDeck = 'audio' | 'video';

interface LoadVideoOptions {
  startSeconds?: number;
  fallbackIds?: string[];
  deck?: PlayerDeck;
  keepOtherDeckLoaded?: boolean;
}

interface PreloadDeckOptions {
  startSeconds?: number;
  fallbackIds?: string[];
}

interface TransitionOptions {
  videoId?: string;
  startSeconds?: number;
  fallbackIds?: string[];
  onComplete?: (deck: PlayerDeck) => void;
  onFailed?: (message: string) => void;
}

interface DeckState {
  status: YouTubePlaybackStatus;
  currentTime: number;
  duration: number;
  errorMessage: string | null;
  videoId: string | null;
  startSeconds: number;
  fallbackQueue: string[];
  isApiReady: boolean;
  pendingLoad: { videoId: string; startSeconds: number; autoplay: boolean } | null;
}

interface PendingTransition {
  fromDeck: PlayerDeck;
  toDeck: PlayerDeck;
  requestId: number;
  timeoutId: number | null;
  onComplete?: (deck: PlayerDeck) => void;
  onFailed?: (message: string) => void;
}

interface UseYouTubePlayerOptions {
  initialVolume: number;
  onEnded?: (deck: PlayerDeck) => void;
  onVideoMetadata?: (meta: {
    videoId: string;
    title?: string;
    author?: string;
    deck: PlayerDeck;
  }) => void;
  onFallbackSwitch?: (newVideoId: string, deck: PlayerDeck) => void;
}

const CROSSFADE_DURATION_MS = 300;
const CROSSFADE_STEP_MS = 30;
const TRANSITION_TIMEOUT_MS = 5000;

function createInitialDeckState(): DeckState {
  return {
    status: 'idle',
    currentTime: 0,
    duration: 0,
    errorMessage: null,
    videoId: null,
    startSeconds: 0,
    fallbackQueue: [],
    isApiReady: false,
    pendingLoad: null,
  };
}

export function useYouTubePlayer({
  initialVolume,
  onEnded,
  onVideoMetadata,
  onFallbackSwitch,
}: UseYouTubePlayerOptions) {
  const audioContainerRef = useRef<HTMLDivElement | null>(null);
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const playersRef = useRef<Record<PlayerDeck, YTPlayerInstance | null>>({
    audio: null,
    video: null,
  });
  const decksRef = useRef<Record<PlayerDeck, DeckState>>({
    audio: createInitialDeckState(),
    video: createInitialDeckState(),
  });
  const activeDeckRef = useRef<PlayerDeck>('audio');
  const pendingTransitionRef = useRef<PendingTransition | null>(null);
  const crossfadeTimerRef = useRef<number | null>(null);
  const transitionReqIdRef = useRef(0);
  const volumeRef = useRef<number>(initialVolume);
  const isMutedRef = useRef<boolean>(initialVolume === 0);
  const isMountedRef = useRef(true);

  const onEndedRef = useRef(onEnded);
  const onVideoMetadataRef = useRef(onVideoMetadata);
  const onFallbackSwitchRef = useRef(onFallbackSwitch);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    onVideoMetadataRef.current = onVideoMetadata;
  }, [onVideoMetadata]);

  useEffect(() => {
    onFallbackSwitchRef.current = onFallbackSwitch;
  }, [onFallbackSwitch]);

  const [activeDeck, setActiveDeck] = useState<PlayerDeck>('audio');
  const [visualDeck, setVisualDeck] = useState<PlayerDeck>('audio');
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [snapshot, setSnapshot] = useState<PlayerSnapshot>({
    status: 'idle',
    currentTime: 0,
    duration: 0,
    volume: initialVolume,
    isMuted: initialVolume === 0,
    errorMessage: null,
    isApiReady: false,
  });

  const syncSnapshotFromDeck = useCallback((deck: PlayerDeck) => {
    if (!isMountedRef.current || activeDeckRef.current !== deck) return;
    const state = decksRef.current[deck];
    setSnapshot({
      status: state.status,
      currentTime: state.currentTime,
      duration: state.duration,
      volume: volumeRef.current,
      isMuted: isMutedRef.current,
      errorMessage: state.errorMessage,
      isApiReady: state.isApiReady,
    });
  }, []);

  const clearTransitionTimers = useCallback(() => {
    if (crossfadeTimerRef.current !== null) {
      window.clearInterval(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }
    const pending = pendingTransitionRef.current;
    if (pending && pending.timeoutId !== null) {
      window.clearTimeout(pending.timeoutId);
      pending.timeoutId = null;
    }
  }, []);

  const cancelPendingTransition = useCallback(() => {
    clearTransitionTimers();
    pendingTransitionRef.current = null;
    if (isMountedRef.current) {
      setIsTransitioning(false);
    }
  }, [clearTransitionTimers]);

  const pausePlayerSafely = useCallback((deck: PlayerDeck) => {
    const p = playersRef.current[deck];
    if (!p) return;
    try {
      p.pauseVideo();
    } catch {
      // Ignore if player isn't fully initialized yet
    }
    if (
      decksRef.current[deck].status === 'playing' ||
      decksRef.current[deck].status === 'buffering'
    ) {
      decksRef.current[deck].status = 'paused';
    }
  }, []);

  const applyVolumeToPlayer = useCallback(
    (p: YTPlayerInstance | null, overrideVolume?: number) => {
      if (!p) return;
      const targetVol =
        overrideVolume !== undefined ? Math.max(0, Math.min(100, Math.round(overrideVolume))) : volumeRef.current;
      try {
        p.setVolume(targetVol);
        if (isMutedRef.current || targetVol === 0) {
          p.mute();
        } else if (p.isMuted()) {
          p.unMute();
        }
      } catch {
        // Ignore if player not ready
      }
    },
    []
  );

  // Smooth YouTube Music-style volume + visual crossfade once incoming deck is confirmed PLAYING
  const executeCrossfade = useCallback(
    (transition: PendingTransition) => {
      if (
        !isMountedRef.current ||
        pendingTransitionRef.current?.requestId !== transition.requestId
      ) {
        return;
      }

      clearTransitionTimers();

      const { fromDeck, toDeck, onComplete } = transition;
      const fromPlayer = playersRef.current[fromDeck];
      const toPlayer = playersRef.current[toDeck];
      const targetVol = volumeRef.current;
      const muted = isMutedRef.current || targetVol === 0;

      // Immediately flip visual layer so the video fades in right as its audio ramps up
      activeDeckRef.current = toDeck;
      setActiveDeck(toDeck);
      setVisualDeck(toDeck);
      syncSnapshotFromDeck(toDeck);

      if (muted || !fromPlayer || !toPlayer) {
        applyVolumeToPlayer(toPlayer, targetVol);
        pausePlayerSafely(fromDeck);
        pendingTransitionRef.current = null;
        setIsTransitioning(false);
        onComplete?.(toDeck);
        return;
      }

      const steps = Math.max(1, Math.round(CROSSFADE_DURATION_MS / CROSSFADE_STEP_MS));
      let step = 0;

      // Unmute target at 0 before ramping up
      try {
        if (toPlayer.isMuted()) toPlayer.unMute();
        toPlayer.setVolume(0);
      } catch {
        // Ignore
      }

      crossfadeTimerRef.current = window.setInterval(() => {
        if (!isMountedRef.current || pendingTransitionRef.current?.requestId !== transition.requestId) {
          clearTransitionTimers();
          return;
        }
        step += 1;
        const progress = Math.min(1, step / steps);
        const easedOut = 1 - Math.pow(1 - progress, 2);
        const nextToVol = Math.round(targetVol * easedOut);
        const nextFromVol = Math.round(targetVol * (1 - easedOut));

        try {
          toPlayer.setVolume(nextToVol);
          fromPlayer.setVolume(nextFromVol);
        } catch {
          // Ignore transient player state issues
        }

        if (progress >= 1) {
          clearTransitionTimers();
          pausePlayerSafely(fromDeck);
          applyVolumeToPlayer(fromPlayer, targetVol);
          applyVolumeToPlayer(toPlayer, targetVol);
          pendingTransitionRef.current = null;
          setIsTransitioning(false);
          syncSnapshotFromDeck(toDeck);
          onComplete?.(toDeck);
        }
      }, CROSSFADE_STEP_MS);
    },
    [applyVolumeToPlayer, clearTransitionTimers, pausePlayerSafely, syncSnapshotFromDeck]
  );

  const ensureDeckPlayer = useCallback(
    async (deck: PlayerDeck, videoIdToLoad?: string, startSeconds = 0, autoplay = true) => {
      if (playersRef.current[deck]) {
        return playersRef.current[deck];
      }
      const hostEl = deck === 'audio' ? audioContainerRef.current : videoContainerRef.current;
      if (!hostEl) return null;

      if (autoplay) {
        decksRef.current[deck].status = 'loading';
      }
      decksRef.current[deck].errorMessage = null;
      syncSnapshotFromDeck(deck);

      const YT = await loadYouTubeIframeAPI();
      const targetEl = deck === 'audio' ? audioContainerRef.current : videoContainerRef.current;
      if (!isMountedRef.current || !targetEl) return null;

      const mountNode = document.createElement('div');
      targetEl.innerHTML = '';
      targetEl.appendChild(mountNode);

      return new Promise<YTPlayerInstance>((resolve) => {
        const player = new YT.Player(mountNode, {
          width: '100%',
          height: '100%',
          host: 'https://www.youtube-nocookie.com',
          videoId: videoIdToLoad,
          playerVars: {
            autoplay: videoIdToLoad && autoplay ? 1 : 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            cc_load_policy: 0,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            iv_load_policy: 3,
            start: startSeconds > 0 ? Math.floor(startSeconds) : 0,
            origin: window.location.origin,
            widget_referrer: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (!isMountedRef.current) return;
              playersRef.current[deck] = event.target;
              decksRef.current[deck].isApiReady = true;
              decksRef.current[deck].errorMessage = null;

              const pendingTrans = pendingTransitionRef.current;
              const isIncoming = pendingTrans?.toDeck === deck;

              applyVolumeToPlayer(event.target, isIncoming ? 0 : volumeRef.current);

              const queued = decksRef.current[deck].pendingLoad;
              decksRef.current[deck].pendingLoad = null;

              if (queued) {
                decksRef.current[deck].videoId = queued.videoId;
                decksRef.current[deck].startSeconds = queued.startSeconds;
                if (queued.autoplay && (activeDeckRef.current === deck || isIncoming)) {
                  event.target.loadVideoById({
                    videoId: queued.videoId,
                    startSeconds: queued.startSeconds,
                  });
                } else {
                  event.target.cueVideoById({
                    videoId: queued.videoId,
                    startSeconds: queued.startSeconds,
                  });
                }
              } else if (!autoplay && !isIncoming && activeDeckRef.current !== deck) {
                try {
                  event.target.pauseVideo();
                } catch {
                  // Ignore
                }
              }

              syncSnapshotFromDeck(deck);
              resolve(event.target);
            },
            onStateChange: (event) => {
              if (!isMountedRef.current) return;
              const state = event.data;
              const pendingTrans = pendingTransitionRef.current;
              const isIncomingTransition = pendingTrans?.toDeck === deck;

              // Guarantee only the active deck (or a silent incoming handoff deck) can play
              if (
                activeDeckRef.current !== deck &&
                !isIncomingTransition &&
                (state === YT.PlayerState.PLAYING || state === YT.PlayerState.BUFFERING)
              ) {
                try {
                  event.target.pauseVideo();
                } catch {
                  // Ignore
                }
                decksRef.current[deck].status = 'paused';
                return;
              }

              let nextStatus: YouTubePlaybackStatus = 'idle';
              if (state === YT.PlayerState.PLAYING) nextStatus = 'playing';
              else if (state === YT.PlayerState.PAUSED) nextStatus = 'paused';
              else if (state === YT.PlayerState.BUFFERING) nextStatus = 'buffering';
              else if (state === YT.PlayerState.ENDED) nextStatus = 'ended';
              else if (state === YT.PlayerState.CUED) nextStatus = 'cued';
              else if (state === YT.PlayerState.UNSTARTED) nextStatus = 'unstarted';

              const dur = Number(event.target.getDuration() || 0);
              const cur = Number(event.target.getCurrentTime() || 0);

              const videoData = event.target.getVideoData?.();
              if (videoData?.video_id && onVideoMetadataRef.current) {
                onVideoMetadataRef.current({
                  videoId: videoData.video_id,
                  title: videoData.title || undefined,
                  author: videoData.author || undefined,
                  deck,
                });
              }

              const ds = decksRef.current[deck];
              ds.status = nextStatus;
              if (Number.isFinite(cur)) ds.currentTime = cur;
              if (Number.isFinite(dur) && dur > 0) ds.duration = dur;
              if (nextStatus === 'playing') ds.errorMessage = null;

              // Trigger seamless crossfade the exact moment the incoming deck starts playing real frames!
              if (isIncomingTransition && nextStatus === 'playing' && pendingTrans) {
                executeCrossfade(pendingTrans);
                return;
              }

              syncSnapshotFromDeck(deck);

              if (
                nextStatus === 'ended' &&
                activeDeckRef.current === deck &&
                onEndedRef.current
              ) {
                onEndedRef.current(deck);
              }
            },
            onError: (event) => {
              if (!isMountedRef.current) return;
              const code = event.data;
              const ds = decksRef.current[deck];
              const pendingTrans = pendingTransitionRef.current;
              const isIncoming = pendingTrans?.toDeck === deck;

              if (
                (code === 100 || code === 101 || code === 150 || code === 5) &&
                ds.fallbackQueue.length > 0 &&
                playersRef.current[deck]
              ) {
                const nextId = ds.fallbackQueue.shift()!;
                ds.videoId = nextId;
                ds.status = 'loading';
                ds.errorMessage = null;
                onFallbackSwitchRef.current?.(nextId, deck);
                syncSnapshotFromDeck(deck);
                try {
                  if (activeDeckRef.current === deck || isIncoming) {
                    if (isIncoming) applyVolumeToPlayer(playersRef.current[deck], 0);
                    playersRef.current[deck]!.loadVideoById({
                      videoId: nextId,
                      startSeconds: ds.startSeconds,
                    });
                  } else {
                    playersRef.current[deck]!.cueVideoById({
                      videoId: nextId,
                      startSeconds: ds.startSeconds,
                    });
                  }
                  return;
                } catch {
                  // Fall through
                }
              }

              const message = translateYouTubeError(code);
              ds.status = 'error';
              ds.errorMessage = message;

              // If the incoming deck fails during handoff, abort seamlessly so current audio keeps playing!
              if (isIncoming && pendingTrans) {
                const onFailed = pendingTrans.onFailed;
                cancelPendingTransition();
                onFailed?.(message);
                return;
              }

              syncSnapshotFromDeck(deck);
            },
          },
        });

        playersRef.current[deck] = player;
      });
    },
    [applyVolumeToPlayer, cancelPendingTransition, executeCrossfade, syncSnapshotFromDeck]
  );

  // Poll playback position only for the active deck
  useEffect(() => {
    if (snapshot.status !== 'playing' && snapshot.status !== 'buffering') {
      return;
    }
    const timer = window.setInterval(() => {
      const deck = activeDeckRef.current;
      const p = playersRef.current[deck];
      if (!p || typeof p.getCurrentTime !== 'function') return;
      try {
        const cur = Number(p.getCurrentTime() || 0);
        const dur = Number(p.getDuration() || 0);
        const ds = decksRef.current[deck];
        if (Number.isFinite(cur)) ds.currentTime = cur;
        if (Number.isFinite(dur) && dur > 0) ds.duration = dur;
        syncSnapshotFromDeck(deck);
      } catch {
        // Player temporarily busy
      }
    }, 300);

    return () => window.clearInterval(timer);
  }, [snapshot.status, syncSnapshotFromDeck]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTransitionTimers();
      for (const deck of ['audio', 'video'] as PlayerDeck[]) {
        try {
          playersRef.current[deck]?.destroy();
        } catch {
          // Ignore teardown issues
        }
        playersRef.current[deck] = null;
      }
    };
  }, [clearTransitionTimers]);

  const resetDeck = useCallback(
    (deck: PlayerDeck) => {
      pausePlayerSafely(deck);
      const ds = decksRef.current[deck];
      ds.videoId = null;
      ds.currentTime = 0;
      ds.duration = 0;
      ds.startSeconds = 0;
      ds.fallbackQueue = [];
      ds.status = 'idle';
      ds.errorMessage = null;
      ds.pendingLoad = null;
    },
    [pausePlayerSafely]
  );

  // Quietly cue/buffer the opposite deck in the background so switching feels instant
  const preloadDeck = useCallback(
    async (deck: PlayerDeck, videoId: string, options?: PreloadDeckOptions) => {
      if (activeDeckRef.current === deck || pendingTransitionRef.current?.toDeck === deck) {
        return;
      }
      const ds = decksRef.current[deck];
      if (ds.videoId === videoId && playersRef.current[deck]) {
        return;
      }

      const startSeconds = Math.max(0, Math.floor(options?.startSeconds || 0));
      ds.videoId = videoId;
      ds.startSeconds = startSeconds;
      ds.fallbackQueue = (options?.fallbackIds || []).filter((id) => id !== videoId);
      ds.status = 'cued';
      ds.errorMessage = null;

      try {
        const existing = playersRef.current[deck];
        if (!existing) {
          ds.pendingLoad = { videoId, startSeconds, autoplay: false };
          await ensureDeckPlayer(deck, videoId, startSeconds, false);
          return;
        }
        applyVolumeToPlayer(existing, 0);
        existing.cueVideoById({ videoId, startSeconds });
      } catch {
        // Preload is best-effort; never interrupt active audio
      }
    },
    [applyVolumeToPlayer, ensureDeckPlayer]
  );

  const loadVideo = useCallback(
    async (videoId: string, options?: LoadVideoOptions) => {
      cancelPendingTransition();

      const targetDeck: PlayerDeck = options?.deck || 'audio';
      const otherDeck: PlayerDeck = targetDeck === 'audio' ? 'video' : 'audio';
      const startSeconds = Math.max(0, Math.floor(options?.startSeconds || 0));

      if (options?.keepOtherDeckLoaded) {
        pausePlayerSafely(otherDeck);
      } else {
        resetDeck(otherDeck);
      }

      activeDeckRef.current = targetDeck;
      setActiveDeck(targetDeck);
      setVisualDeck(targetDeck);

      const ds = decksRef.current[targetDeck];
      ds.videoId = videoId;
      ds.startSeconds = startSeconds;
      ds.fallbackQueue = (options?.fallbackIds || []).filter((id) => id !== videoId);
      ds.status = 'loading';
      ds.currentTime = startSeconds;
      ds.duration = 0;
      ds.errorMessage = null;
      syncSnapshotFromDeck(targetDeck);

      try {
        const existing = playersRef.current[targetDeck];
        if (!existing) {
          ds.pendingLoad = { videoId, startSeconds, autoplay: true };
          await ensureDeckPlayer(targetDeck, videoId, startSeconds, true);
          return;
        }
        applyVolumeToPlayer(existing, volumeRef.current);
        existing.loadVideoById({ videoId, startSeconds });
      } catch (err) {
        ds.status = 'error';
        ds.errorMessage =
          err instanceof Error
            ? err.message
            : 'No se pudo inicializar YouTube IFrame Player API.';
        syncSnapshotFromDeck(targetDeck);
      }
    },
    [
      applyVolumeToPlayer,
      cancelPendingTransition,
      ensureDeckPlayer,
      pausePlayerSafely,
      resetDeck,
      syncSnapshotFromDeck,
    ]
  );

  /**
   * Transición estilo YouTube Music:
   * Mantiene el reproductor actual sonando sin silencio mientras el destino
   * se sincroniza y bufferiza en silencio; en cuanto confirma fotogramas reales
   * (PLAYING), realiza un crossfade suave de audio + video (300ms).
   */
  const transitionToDeck = useCallback(
    async (targetDeck: PlayerDeck, options?: TransitionOptions) => {
      const fromDeck = activeDeckRef.current;
      const ds = decksRef.current[targetDeck];
      const videoId = options?.videoId || ds.videoId;
      if (!videoId) {
        options?.onFailed?.('No hay una fuente disponible para este modo.');
        return;
      }

      // Same deck requested — nothing to transition
      if (fromDeck === targetDeck && ds.videoId === videoId) {
        options?.onComplete?.(targetDeck);
        return;
      }

      cancelPendingTransition();

      const fromStatus = decksRef.current[fromDeck].status;
      const fromWasPlaying = fromStatus === 'playing' || fromStatus === 'buffering';
      const targetStart = Math.max(
        0,
        Math.floor(options?.startSeconds !== undefined ? options.startSeconds : ds.currentTime)
      );

      // If current deck is paused, switch cleanly without waiting for crossfade
      if (!fromWasPlaying) {
        await loadVideo(videoId, {
          deck: targetDeck,
          startSeconds: targetStart,
          keepOtherDeckLoaded: true,
          fallbackIds: options?.fallbackIds ?? ds.fallbackQueue,
        });
        options?.onComplete?.(targetDeck);
        return;
      }

      const requestId = ++transitionReqIdRef.current;
      const timeoutId = window.setTimeout(() => {
        if (pendingTransitionRef.current?.requestId !== requestId) return;
        const onFailed = pendingTransitionRef.current.onFailed;
        pausePlayerSafely(targetDeck);
        applyVolumeToPlayer(playersRef.current[fromDeck], volumeRef.current);
        cancelPendingTransition();
        onFailed?.('El cambio tardó demasiado; continuando con la reproducción actual.');
      }, TRANSITION_TIMEOUT_MS);

      pendingTransitionRef.current = {
        fromDeck,
        toDeck: targetDeck,
        requestId,
        timeoutId,
        onComplete: options?.onComplete,
        onFailed: options?.onFailed,
      };
      setIsTransitioning(true);

      const isAlreadySameVideo = ds.videoId === videoId;
      ds.videoId = videoId;
      ds.startSeconds = targetStart;
      if (options?.fallbackIds) {
        ds.fallbackQueue = options.fallbackIds.filter((id) => id !== videoId);
      }
      ds.errorMessage = null;

      try {
        const existing = playersRef.current[targetDeck];
        if (!existing) {
          ds.pendingLoad = { videoId, startSeconds: targetStart, autoplay: true };
          await ensureDeckPlayer(targetDeck, videoId, targetStart, true);
          return;
        }

        // Start incoming deck muted so there is zero double-audio glitch while buffering
        applyVolumeToPlayer(existing, 0);

        if (isAlreadySameVideo && ds.status !== 'idle' && ds.status !== 'error') {
          if (Math.abs(ds.currentTime - targetStart) > 2) {
            existing.seekTo(targetStart, true);
            ds.currentTime = targetStart;
          }
          existing.playVideo();
        } else {
          existing.loadVideoById({ videoId, startSeconds: targetStart });
        }
      } catch {
        const onFailed = pendingTransitionRef.current?.onFailed;
        applyVolumeToPlayer(playersRef.current[fromDeck], volumeRef.current);
        cancelPendingTransition();
        onFailed?.('No se pudo preparar el reproductor destino.');
      }
    },
    [
      applyVolumeToPlayer,
      cancelPendingTransition,
      ensureDeckPlayer,
      loadVideo,
      pausePlayerSafely,
    ]
  );

  const switchToDeck = useCallback(
    (targetDeck: PlayerDeck) => {
      const ds = decksRef.current[targetDeck];
      if (!ds.videoId) return false;
      void transitionToDeck(targetDeck, { videoId: ds.videoId, startSeconds: ds.currentTime });
      return true;
    },
    [transitionToDeck]
  );

  const play = useCallback(() => {
    const p = playersRef.current[activeDeckRef.current];
    if (!p) return;
    try {
      p.playVideo();
    } catch {
      // Ignore if not ready
    }
  }, []);

  const pause = useCallback(() => {
    cancelPendingTransition();
    const p = playersRef.current[activeDeckRef.current];
    if (!p) return;
    try {
      p.pauseVideo();
    } catch {
      // Ignore if not ready
    }
  }, [cancelPendingTransition]);

  const togglePlayPause = useCallback(() => {
    const status = decksRef.current[activeDeckRef.current].status;
    if (status === 'playing' || status === 'buffering') {
      pause();
    } else {
      play();
    }
  }, [pause, play]);

  const seekTo = useCallback(
    (seconds: number) => {
      const deck = activeDeckRef.current;
      const p = playersRef.current[deck];
      if (!p) return;
      try {
        const clamped = Math.max(0, seconds);
        p.seekTo(clamped, true);
        decksRef.current[deck].currentTime = clamped;
        syncSnapshotFromDeck(deck);
      } catch {
        // Ignore if not ready
      }
    },
    [syncSnapshotFromDeck]
  );

  const setVolume = useCallback(
    (volume: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(volume)));
      volumeRef.current = clamped;
      isMutedRef.current = clamped === 0;
      setSnapshot((prev) => ({
        ...prev,
        volume: clamped,
        isMuted: clamped === 0,
      }));
      // During active crossfade, let crossfade drive per-deck gains cleanly
      if (!pendingTransitionRef.current) {
        applyVolumeToPlayer(playersRef.current.audio, clamped);
        applyVolumeToPlayer(playersRef.current.video, clamped);
      }
    },
    [applyVolumeToPlayer]
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setSnapshot((prev) => ({ ...prev, isMuted: nextMuted }));
    for (const deck of ['audio', 'video'] as PlayerDeck[]) {
      const p = playersRef.current[deck];
      if (!p) continue;
      try {
        if (nextMuted) p.mute();
        else p.unMute();
      } catch {
        // Ignore
      }
    }
  }, []);

  return {
    audioContainerRef,
    videoContainerRef,
    activeDeck,
    visualDeck,
    isTransitioning,
    snapshot,
    loadVideo,
    preloadDeck,
    transitionToDeck,
    switchToDeck,
    resetDeck,
    play,
    pause,
    togglePlayPause,
    seekTo,
    setVolume,
    toggleMute,
    getDeckVideoId: (deck: PlayerDeck) => decksRef.current[deck].videoId,
    getDeckCurrentTime: (deck: PlayerDeck) => decksRef.current[deck].currentTime,
    getDeckDuration: (deck: PlayerDeck) => decksRef.current[deck].duration,
    currentVideoId: decksRef.current[activeDeck].videoId,
  };
}
