import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadYouTubeIframeAPI,
  translateYouTubeError,
  YTPlayerInstance,
} from '../services/youtubeApi';
import { PlayerSnapshot, YouTubePlaybackStatus } from '../types/music';

interface UseYouTubePlayerOptions {
  initialVolume: number;
  onEnded?: () => void;
  onVideoMetadata?: (meta: { videoId: string; title?: string; author?: string }) => void;
}

export function useYouTubePlayer({
  initialVolume,
  onEnded,
  onVideoMetadata,
}: UseYouTubePlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const pendingVideoIdRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const onEndedRef = useRef(onEnded);
  const onVideoMetadataRef = useRef(onVideoMetadata);
  const currentVideoIdRef = useRef<string | null>(null);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    onVideoMetadataRef.current = onVideoMetadata;
  }, [onVideoMetadata]);

  const [snapshot, setSnapshot] = useState<PlayerSnapshot>({
    status: 'idle',
    currentTime: 0,
    duration: 0,
    volume: initialVolume,
    isMuted: false,
    errorMessage: null,
    isApiReady: false,
  });

  const ensurePlayer = useCallback(async (videoIdToLoad?: string) => {
    if (playerRef.current) {
      return playerRef.current;
    }
    const hostEl = containerRef.current;
    if (!hostEl) return null;

    setSnapshot((prev) => ({
      ...prev,
      status: 'loading',
      errorMessage: null,
    }));

    const YT = await loadYouTubeIframeAPI();
    if (!isMountedRef.current || !containerRef.current) return null;

    const mountNode = document.createElement('div');
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(mountNode);

    return new Promise<YTPlayerInstance>((resolve) => {
      const player = new YT.Player(mountNode, {
        width: '100%',
        height: '100%',
        videoId: videoIdToLoad,
        playerVars: {
          autoplay: videoIdToLoad ? 1 : 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          iv_load_policy: 3,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (!isMountedRef.current) return;
            playerRef.current = event.target;
            event.target.setVolume(initialVolume);
            setSnapshot((prev) => ({
              ...prev,
              isApiReady: true,
              status: videoIdToLoad ? 'loading' : 'idle',
              errorMessage: null,
            }));

            const queuedId = pendingVideoIdRef.current;
            pendingVideoIdRef.current = null;
            if (queuedId && queuedId !== videoIdToLoad) {
              currentVideoIdRef.current = queuedId;
              event.target.loadVideoById(queuedId);
            }
            resolve(event.target);
          },
          onStateChange: (event) => {
            if (!isMountedRef.current) return;
            const state = event.data;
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
              });
            }

            setSnapshot((prev) => ({
              ...prev,
              status: nextStatus,
              currentTime: Number.isFinite(cur) ? cur : prev.currentTime,
              duration: Number.isFinite(dur) && dur > 0 ? dur : prev.duration,
              errorMessage: nextStatus === 'playing' ? null : prev.errorMessage,
            }));

            if (nextStatus === 'ended' && onEndedRef.current) {
              onEndedRef.current();
            }
          },
          onError: (event) => {
            if (!isMountedRef.current) return;
            setSnapshot((prev) => ({
              ...prev,
              status: 'error',
              errorMessage: translateYouTubeError(event.data),
            }));
          },
        },
      });

      playerRef.current = player;
    });
  }, [initialVolume]);

  // Poll genuine YouTube playback time while active
  useEffect(() => {
    if (snapshot.status !== 'playing' && snapshot.status !== 'buffering') {
      return;
    }
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || typeof player.getCurrentTime !== 'function') return;
      try {
        const cur = Number(player.getCurrentTime() || 0);
        const dur = Number(player.getDuration() || 0);
        setSnapshot((prev) => ({
          ...prev,
          currentTime: Number.isFinite(cur) ? cur : prev.currentTime,
          duration: Number.isFinite(dur) && dur > 0 ? dur : prev.duration,
        }));
      } catch {
        // Player temporarily unavailable during video switch
      }
    }, 400);

    return () => window.clearInterval(timer);
  }, [snapshot.status]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown issues
      }
      playerRef.current = null;
    };
  }, []);

  const loadVideo = useCallback(
    async (videoId: string) => {
      currentVideoIdRef.current = videoId;
      setSnapshot((prev) => ({
        ...prev,
        status: 'loading',
        currentTime: 0,
        duration: 0,
        errorMessage: null,
      }));

      try {
        if (!playerRef.current) {
          pendingVideoIdRef.current = videoId;
          await ensurePlayer(videoId);
          return;
        }
        playerRef.current.loadVideoById(videoId);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo inicializar YouTube IFrame Player API.';
        setSnapshot((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: msg,
        }));
      }
    },
    [ensurePlayer]
  );

  const play = useCallback(() => {
    if (!playerRef.current) return;
    try {
      playerRef.current.playVideo();
    } catch {
      // Ignore if not ready
    }
  }, []);

  const pause = useCallback(() => {
    if (!playerRef.current) return;
    try {
      playerRef.current.pauseVideo();
    } catch {
      // Ignore if not ready
    }
  }, []);

  const togglePlayPause = useCallback(() => {
    if (!playerRef.current) return;
    if (snapshot.status === 'playing' || snapshot.status === 'buffering') {
      pause();
    } else {
      play();
    }
  }, [pause, play, snapshot.status]);

  const seekTo = useCallback((seconds: number) => {
    if (!playerRef.current) return;
    try {
      const clamped = Math.max(0, seconds);
      playerRef.current.seekTo(clamped, true);
      setSnapshot((prev) => ({ ...prev, currentTime: clamped }));
    } catch {
      // Ignore if not ready
    }
  }, []);

  const setVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    setSnapshot((prev) => ({
      ...prev,
      volume: clamped,
      isMuted: clamped === 0,
    }));
    if (!playerRef.current) return;
    try {
      playerRef.current.setVolume(clamped);
      if (clamped === 0) {
        playerRef.current.mute();
      } else if (playerRef.current.isMuted()) {
        playerRef.current.unMute();
      }
    } catch {
      // Ignore if not ready
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (!playerRef.current) {
      setSnapshot((prev) => ({ ...prev, isMuted: !prev.isMuted }));
      return;
    }
    try {
      if (playerRef.current.isMuted()) {
        playerRef.current.unMute();
        setSnapshot((prev) => ({ ...prev, isMuted: false }));
      } else {
        playerRef.current.mute();
        setSnapshot((prev) => ({ ...prev, isMuted: true }));
      }
    } catch {
      // Ignore
    }
  }, []);

  return {
    containerRef,
    snapshot,
    loadVideo,
    play,
    pause,
    togglePlayPause,
    seekTo,
    setVolume,
    toggleMute,
    currentVideoId: currentVideoIdRef.current,
  };
}
