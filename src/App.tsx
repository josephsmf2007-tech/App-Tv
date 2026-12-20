/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import {
  NowPlayingMode,
  NowPlayingView,
  RepeatMode,
  VideoAvailability,
} from './components/player/NowPlayingView';
import { PlaylistPickerModal } from './components/player/PlaylistPickerModal';
import { YouTubeEngine } from './components/player/YouTubeEngine';
import { YouTubeModal } from './components/player/YouTubeModal';
import { FavoritesView } from './components/views/FavoritesView';
import { HomeView } from './components/views/HomeView';
import { LibraryView } from './components/views/LibraryView';
import { SearchView } from './components/views/SearchView';
import { SettingsView } from './components/views/SettingsView';
import {
  FEATURED_ALBUMS,
  FEATURED_ARTISTS,
  RECOMMENDED_TRACKS,
} from './data/catalog';
import { useTVNavigation } from './hooks/useTVNavigation';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import { resolveYouTubeVideoForTrack } from './services/searchService';
import { storageService } from './services/storageService';
import { getYouTubeThumbnailUrl } from './services/youtubeApi';
import {
  Album,
  Artist,
  NavSection,
  Playlist,
  TVSettings,
  Track,
} from './types/music';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('inicio');
  const [searchSeed, setSearchSeed] = useState('');
  const [favorites, setFavorites] = useState<Track[]>(() =>
    storageService.getFavorites()
  );
  const [recentTracks, setRecentTracks] = useState<Track[]>(() =>
    storageService.getRecent()
  );
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    storageService.getPlaylists()
  );
  const [settings, setSettings] = useState<TVSettings>(() =>
    storageService.getSettings()
  );
  const [linkedVideoMap, setLinkedVideoMap] = useState<Record<string, string>>(
    () => storageService.getLinkedVideoMap()
  );
  const [linkedOfficialVideoMap, setLinkedOfficialVideoMap] = useState<
    Record<string, string | null>
  >(() => storageService.getLinkedOfficialVideoMap());
  const [savedTracks, setSavedTracks] = useState<Record<string, Track>>(
    () => storageService.getSavedTracks()
  );

  const [queue, setQueue] = useState<Track[]>([]);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isVideoVisible, setIsVideoVisible] = useState(false);
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [nowPlayingMode, setNowPlayingMode] = useState<NowPlayingMode>('audio');
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [youtubeModalTrack, setYoutubeModalTrack] = useState<Track | null | undefined>(
    undefined
  );
  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<Track | null>(null);
  const [resolvingTrackId, setResolvingTrackId] = useState<string | null>(null);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [noVideoMessage, setNoVideoMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!noVideoMessage) return;
    const t = window.setTimeout(() => setNoVideoMessage(null), 4200);
    return () => window.clearTimeout(t);
  }, [noVideoMessage]);

  // Persist local state
  useEffect(() => {
    storageService.saveFavorites(favorites);
  }, [favorites]);

  useEffect(() => {
    storageService.saveRecent(recentTracks);
  }, [recentTracks]);

  useEffect(() => {
    storageService.savePlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    storageService.saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    storageService.saveLinkedVideoMap(linkedVideoMap);
  }, [linkedVideoMap]);

  useEffect(() => {
    storageService.saveLinkedOfficialVideoMap(linkedOfficialVideoMap);
  }, [linkedOfficialVideoMap]);

  useEffect(() => {
    storageService.saveSavedTracks(savedTracks);
  }, [savedTracks]);

  // Hydrate catalog with any YouTube links saved by the user
  const hydratedCatalog = useMemo<Track[]>(() => {
    return RECOMMENDED_TRACKS.map((track) => {
      const linkedId = linkedVideoMap[track.id];
      if (!linkedId) return track;
      return {
        ...track,
        youtubeVideoId: linkedId,
        youtubeUrl: `https://www.youtube.com/watch?v=${linkedId}`,
        durationLabel: track.durationLabel || 'Según reproductor',
      };
    });
  }, [linkedVideoMap]);

  const allKnownTracks = useMemo<Track[]>(() => {
    const map = new Map<string, Track>();
    for (const t of hydratedCatalog) map.set(t.id, t);
    for (const t of Object.values(savedTracks)) map.set(t.id, t);
    for (const t of recentTracks) map.set(t.id, t);
    for (const t of favorites) map.set(t.id, t);
    return Array.from(map.values());
  }, [hydratedCatalog, savedTracks, recentTracks, favorites]);

  const favoriteIds = useMemo(
    () => new Set(favorites.map((t) => t.id)),
    [favorites]
  );

  // Refs for queue callbacks without stale closures
  const queueRef = useRef(queue);
  const currentTrackRef = useRef(currentTrack);
  const nowPlayingModeRef = useRef(nowPlayingMode);
  const linkedOfficialVideoMapRef = useRef(linkedOfficialVideoMap);
  const playRequestIdRef = useRef(0);
  const modeRequestIdRef = useRef(0);
  const videoDurationMapRef = useRef<Record<string, number>>({});
  const preloadStartedForRef = useRef<string | null>(null);
  const autoPlayRef = useRef(settings.autoPlayQueue);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeatMode);

  useEffect(() => {
    linkedOfficialVideoMapRef.current = linkedOfficialVideoMap;
  }, [linkedOfficialVideoMap]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    nowPlayingModeRef.current = nowPlayingMode;
  }, [nowPlayingMode]);

  useEffect(() => {
    autoPlayRef.current = settings.autoPlayQueue;
  }, [settings.autoPlayQueue]);

  useEffect(() => {
    shuffleRef.current = shuffle;
  }, [shuffle]);

  useEffect(() => {
    repeatRef.current = repeatMode;
  }, [repeatMode]);

  const playTrackNowRef = useRef<(track: Track, queueContext?: Track[]) => void>(() => {});

  const handleVideoEnded = useCallback(() => {
    const current = currentTrackRef.current;
    if (!current) return;

    if (repeatRef.current === 'one') {
      playTrackNowRef.current(current);
      return;
    }

    if (!autoPlayRef.current && repeatRef.current === 'off') return;
    const list = queueRef.current;
    if (list.length === 0) return;

    if (shuffleRef.current && list.length > 1) {
      const others = list.filter((t) => t.id !== current.id);
      const randomNext = others[Math.floor(Math.random() * others.length)];
      if (randomNext) {
        playTrackNowRef.current(randomNext);
        return;
      }
    }

    const idx = list.findIndex((t) => t.id === current.id);
    if (idx >= 0 && idx + 1 < list.length) {
      playTrackNowRef.current(list[idx + 1]);
    } else if (repeatRef.current === 'all' && list.length > 0) {
      playTrackNowRef.current(list[0]);
    }
  }, []);

  const handleVideoMetadata = useCallback(
    (meta: { videoId: string; title?: string; author?: string; deck: 'audio' | 'video' }) => {
      setCurrentTrack((prev) => {
        if (!prev) return prev;
        const deckId = meta.deck === 'video' ? prev.officialVideoId || prev.youtubeVideoId : prev.audioVideoId || prev.youtubeVideoId;
        if (deckId !== meta.videoId) return prev;
        if (prev.title && !prev.title.startsWith('Video de YouTube (')) return prev;
        return {
          ...prev,
          title: meta.title || prev.title,
          artist: meta.author || prev.artist,
          coverUrl: prev.coverUrl || getYouTubeThumbnailUrl(meta.videoId),
        };
      });
    },
    []
  );

  const handleFallbackSwitch = useCallback((newVideoId: string, deck: 'audio' | 'video') => {
    setCurrentTrack((prev) => {
      if (!prev) return prev;
      if (deck === 'video') {
        setLinkedOfficialVideoMap((prevMap) => ({
          ...prevMap,
          [prev.id]: newVideoId,
        }));
        return {
          ...prev,
          officialVideoId: newVideoId,
          youtubeVideoId: prev.audioVideoId ? prev.youtubeVideoId : newVideoId,
          youtubeUrl: `https://www.youtube.com/watch?v=${newVideoId}`,
        };
      }
      setLinkedVideoMap((prevMap) => ({
        ...prevMap,
        [prev.id]: newVideoId,
      }));
      return {
        ...prev,
        youtubeVideoId: newVideoId,
        audioVideoId: newVideoId,
        youtubeUrl: `https://www.youtube.com/watch?v=${newVideoId}`,
      };
    });
  }, []);

  const player = useYouTubePlayer({
    initialVolume: settings.volume,
    onEnded: handleVideoEnded,
    onVideoMetadata: handleVideoMetadata,
    onFallbackSwitch: handleFallbackSwitch,
  });

  const rememberTrack = useCallback((track: Track) => {
    setSavedTracks((prev) => ({
      ...prev,
      [track.id]: track,
    }));
  }, []);

  const playTrackNow = useCallback(
    (track: Track, queueContext?: Track[]) => {
      const requestId = ++playRequestIdRef.current;
      modeRequestIdRef.current += 1;
      preloadStartedForRef.current = null;
      setSwitchingMode(false);
      setNoVideoMessage(null);

      const isDirectYouTubeVideo =
        track.source === 'youtube' && track.releaseType === 'Video' && Boolean(track.youtubeVideoId);

      // Direct YouTube search results / pasted URLs play directly on the Video deck
      if (isDirectYouTubeVideo) {
        const videoId = track.youtubeVideoId!;
        setResolvingTrackId(null);
        const enrichedVideo: Track = {
          ...track,
          youtubeVideoId: videoId,
          officialVideoId: videoId,
          audioVideoId: undefined,
          addedAt: Date.now(),
        };
        rememberTrack(enrichedVideo);
        setCurrentTrack(enrichedVideo);
        setRecentTracks((prev) => [enrichedVideo, ...prev.filter((i) => i.id !== enrichedVideo.id)].slice(0, 24));
        if (queueContext && queueContext.length > 0) {
          setQueue(queueContext);
        } else {
          setQueue((prev) => (prev.some((i) => i.id === enrichedVideo.id) ? prev : [...prev, enrichedVideo]));
        }
        setNowPlayingMode('video');
        setIsNowPlayingOpen(true);
        void player.loadVideo(videoId, { deck: 'video', startSeconds: 0 });
        return;
      }

      const isDirectYouTubeAudio =
        track.source === 'youtube' && track.releaseType !== 'Video' && Boolean(track.audioVideoId || track.youtubeVideoId);

      // YouTube Music Topic / Official Audio tracks play immediately on the Audio deck (with background Video preload!)
      if (isDirectYouTubeAudio) {
        const audioId = (track.audioVideoId || track.youtubeVideoId)!;
        const savedOfficialVideoId = linkedOfficialVideoMap[track.id];
        setResolvingTrackId(null);
        const enrichedAudio: Track = {
          ...track,
          youtubeVideoId: audioId,
          audioVideoId: audioId,
          audioSourceType: 'audio',
          officialVideoId: savedOfficialVideoId,
          addedAt: Date.now(),
        };
        rememberTrack(enrichedAudio);
        setCurrentTrack(enrichedAudio);
        setRecentTracks((prev) => [enrichedAudio, ...prev.filter((i) => i.id !== enrichedAudio.id)].slice(0, 24));
        if (queueContext && queueContext.length > 0) {
          setQueue(queueContext);
        } else {
          setQueue((prev) => (prev.some((i) => i.id === enrichedAudio.id) ? prev : [...prev, enrichedAudio]));
        }
        setNowPlayingMode('audio');
        setIsNowPlayingOpen(true);
        void player.loadVideo(audioId, { deck: 'audio', startSeconds: 0 });
        return;
      }

      const savedAudioId = linkedVideoMap[track.id];
      const savedOfficialVideoId = linkedOfficialVideoMap[track.id];

      if (!savedAudioId) {
        // Resolve clean studio audio (Topic / Official Audio / Lyric) strictly separated from music video
        setResolvingTrackId(track.id);
        void resolveYouTubeVideoForTrack(
          track.title,
          track.artist,
          'audio',
          track.durationSec,
          track.album
        ).then((resolved) => {
          if (playRequestIdRef.current !== requestId) return;
          setResolvingTrackId(null);
          if (resolved.videoId) {
            setLinkedVideoMap((prev) => ({
              ...prev,
              [track.id]: resolved.videoId!,
            }));
            const matched: Track = {
              ...track,
              youtubeVideoId: resolved.videoId,
              audioVideoId: resolved.videoId,
              audioSourceType: resolved.sourceType,
              officialVideoId: savedOfficialVideoId,
              fallbackVideoIds: resolved.candidates,
              youtubeUrl: resolved.youtubeUrl || `https://www.youtube.com/watch?v=${resolved.videoId}`,
              addedAt: Date.now(),
            };
            rememberTrack(matched);
            setCurrentTrack(matched);
            setRecentTracks((prev) => [matched, ...prev.filter((item) => item.id !== matched.id)].slice(0, 24));
            if (queueContext && queueContext.length > 0) {
              setQueue(queueContext.map((q) => (q.id === matched.id ? matched : q)));
            } else {
              setQueue((prev) => (prev.some((item) => item.id === matched.id) ? prev : [...prev, matched]));
            }
            setNowPlayingMode('audio');
            setIsNowPlayingOpen(true);
            void player.loadVideo(resolved.videoId, {
              deck: 'audio',
              startSeconds: 0,
              fallbackIds: resolved.candidates,
            });
          } else {
            setYoutubeModalTrack(track);
            if (!resolved.configured) {
              showNotice('Pega un enlace de YouTube o configura YOUTUBE_API_KEY para reproducción directa');
            } else if (resolved.error) {
              showNotice(resolved.error);
            }
          }
        });
        return;
      }

      setResolvingTrackId(null);
      const isSameCurrent = currentTrackRef.current?.id === track.id;
      const savedEntry = savedTracks[track.id];
      const enriched: Track = {
        ...track,
        youtubeVideoId: savedAudioId,
        audioVideoId: savedAudioId,
        fallbackVideoIds: track.fallbackVideoIds || savedEntry?.fallbackVideoIds,
        officialVideoFallbackIds:
          track.officialVideoFallbackIds || savedEntry?.officialVideoFallbackIds,
        officialVideoId:
          savedOfficialVideoId !== undefined
            ? savedOfficialVideoId
            : isSameCurrent
              ? currentTrackRef.current?.officialVideoId
              : savedEntry?.officialVideoId,
        youtubeUrl: `https://www.youtube.com/watch?v=${savedAudioId}`,
        addedAt: Date.now(),
      };
      rememberTrack(enriched);
      setCurrentTrack(enriched);
      setRecentTracks((prev) => [enriched, ...prev.filter((item) => item.id !== enriched.id)].slice(0, 24));

      if (queueContext && queueContext.length > 0) {
        const hydratedQueue = queueContext.map((item) => {
          const id = item.source === 'youtube' ? item.youtubeVideoId : linkedVideoMap[item.id];
          return id ? { ...item, youtubeVideoId: id, audioVideoId: item.source === 'youtube' ? item.audioVideoId : id } : item;
        });
        setQueue(hydratedQueue);
      } else {
        setQueue((prev) => (prev.some((item) => item.id === enriched.id) ? prev : [...prev, enriched]));
      }

      setNowPlayingMode('audio');
      setIsNowPlayingOpen(true);
      void player.loadVideo(savedAudioId, {
        deck: 'audio',
        startSeconds: 0,
        fallbackIds: enriched.fallbackVideoIds,
      });
    },
    [linkedOfficialVideoMap, linkedVideoMap, player, rememberTrack, savedTracks, showNotice]
  );

  // Estimate aligned timestamp between studio audio and official music video (accounting for typical intro delta)
  const computeSyncedStartTime = useCallback(
    (track: Track, targetDeck: 'audio' | 'video'): number => {
      const audioTime = player.getDeckCurrentTime('audio');
      const videoTime = player.getDeckCurrentTime('video');
      const audioDur = player.getDeckDuration('audio') || track.durationSec || 0;
      const videoDur =
        player.getDeckDuration('video') || videoDurationMapRef.current[track.id] || 0;

      const delta = audioDur > 0 && videoDur > 0 ? videoDur - audioDur : 0;
      // Small diff => 1:1 sync; moderate extra length => split intro/outro estimate
      const introOffset =
        delta > 8 && delta <= 60 ? Math.round(delta * 0.55) : 0;

      if (targetDeck === 'video') {
        if (audioTime < 4) return 0;
        const estimated = Math.max(0, audioTime + introOffset);
        return videoDur > 2 ? Math.min(estimated, Math.max(0, videoDur - 2)) : estimated;
      }

      // Switching back from Video -> Audio
      const estimated = Math.max(0, videoTime - introOffset);
      return audioDur > 2 ? Math.min(estimated, Math.max(0, audioDur - 2)) : estimated;
    },
    [player]
  );

  const preloadDeckFn = player.preloadDeck;

  // Silent background preload of Official Video while Audio plays (makes switching feel instant like YouTube Music)
  useEffect(() => {
    const track = currentTrackRef.current;
    if (
      !track ||
      (track.source === 'youtube' && track.releaseType === 'Video') ||
      !track.audioVideoId ||
      player.activeDeck !== 'audio' ||
      player.snapshot.status !== 'playing'
    ) {
      return;
    }

    const preloadKey = `${track.id}:${track.audioVideoId}`;
    if (preloadStartedForRef.current === preloadKey) {
      return;
    }

    const timer = window.setTimeout(() => {
      const liveTrack = currentTrackRef.current;
      if (!liveTrack || liveTrack.id !== track.id) return;
      preloadStartedForRef.current = preloadKey;

      const cachedOfficialId =
        liveTrack.officialVideoId !== undefined
          ? liveTrack.officialVideoId
          : linkedOfficialVideoMapRef.current[liveTrack.id];

      if (cachedOfficialId) {
        void preloadDeckFn('video', cachedOfficialId, {
          startSeconds: 0,
          fallbackIds: liveTrack.officialVideoFallbackIds,
        });
        return;
      }

      if (cachedOfficialId === null) {
        return;
      }

      // Quietly resolve official music video metadata & cue it in the hidden Video deck
      void resolveYouTubeVideoForTrack(
        liveTrack.title,
        liveTrack.artist,
        'video',
        liveTrack.durationSec,
        liveTrack.album,
        liveTrack.audioVideoId
      ).then((resolved) => {
        if (!resolved.configured) return;
        if (resolved.videoId && resolved.hasOfficialVideo) {
          if (typeof resolved.durationSec === 'number' && resolved.durationSec > 0) {
            videoDurationMapRef.current[liveTrack.id] = resolved.durationSec;
          }
          setLinkedOfficialVideoMap((prev) => ({
            ...prev,
            [liveTrack.id]: resolved.videoId!,
          }));
          setCurrentTrack((prev) => {
            if (!prev || prev.id !== liveTrack.id) return prev;
            return {
              ...prev,
              officialVideoId: resolved.videoId,
              officialVideoFallbackIds: resolved.candidates,
            };
          });
          if (currentTrackRef.current?.id === liveTrack.id) {
            void preloadDeckFn('video', resolved.videoId, {
              startSeconds: 0,
              fallbackIds: resolved.candidates,
            });
          }
        } else {
          setLinkedOfficialVideoMap((prev) => ({
            ...prev,
            [liveTrack.id]: null,
          }));
          setCurrentTrack((prev) => {
            if (!prev || prev.id !== liveTrack.id) return prev;
            return { ...prev, officialVideoId: null };
          });
        }
      });
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [
    currentTrack?.id,
    currentTrack?.audioVideoId,
    player.activeDeck,
    player.snapshot.status,
    preloadDeckFn,
  ]);

  const handleChangeNowPlayingMode = useCallback(
    (targetMode: NowPlayingMode) => {
      const targetTrack = currentTrackRef.current;
      if (!targetTrack) return;

      if (targetMode === 'audio') {
        modeRequestIdRef.current += 1;
        setSwitchingMode(false);
        setNoVideoMessage(null);
        const audioId = targetTrack.audioVideoId;
        if (!audioId) {
          showNotice('Esta pista es un video directo de YouTube sin audio de estudio separado');
          return;
        }
        const startSeconds = computeSyncedStartTime(targetTrack, 'audio');
        void player.transitionToDeck('audio', {
          videoId: audioId,
          startSeconds,
          fallbackIds: targetTrack.fallbackVideoIds,
          onComplete: () => {
            setNowPlayingMode('audio');
          },
          onFailed: (msg) => {
            showNotice(msg);
          },
        });
        return;
      }

      // Direct YouTube music video already loaded
      if (targetTrack.source === 'youtube' && targetTrack.releaseType === 'Video') {
        setNowPlayingMode('video');
        return;
      }

      const cachedVideoId =
        targetTrack.officialVideoId !== undefined
          ? targetTrack.officialVideoId
          : linkedOfficialVideoMap[targetTrack.id];

      if (cachedVideoId) {
        const startSeconds = computeSyncedStartTime(targetTrack, 'video');
        void player.transitionToDeck('video', {
          videoId: cachedVideoId,
          startSeconds,
          fallbackIds: targetTrack.officialVideoFallbackIds,
          onComplete: () => {
            setNowPlayingMode('video');
          },
          onFailed: (msg) => {
            showNotice(msg);
          },
        });
        return;
      }

      if (cachedVideoId === null) {
        setNoVideoMessage('Esta canción no cuenta con video oficial');
        return;
      }

      const reqId = ++modeRequestIdRef.current;
      setSwitchingMode(true);
      void resolveYouTubeVideoForTrack(
        targetTrack.title,
        targetTrack.artist,
        'video',
        targetTrack.durationSec,
        targetTrack.album,
        targetTrack.audioVideoId
      )
        .then((resolved) => {
          if (
            modeRequestIdRef.current !== reqId ||
            currentTrackRef.current?.id !== targetTrack.id
          ) {
            return;
          }

          if (!resolved.configured) {
            showNotice('Configura YOUTUBE_API_KEY para buscar el video oficial de esta canción');
            return;
          }

          if (resolved.videoId && resolved.hasOfficialVideo) {
            if (typeof resolved.durationSec === 'number' && resolved.durationSec > 0) {
              videoDurationMapRef.current[targetTrack.id] = resolved.durationSec;
            }
            setLinkedOfficialVideoMap((prev) => ({
              ...prev,
              [targetTrack.id]: resolved.videoId!,
            }));
            const updated: Track = {
              ...targetTrack,
              officialVideoId: resolved.videoId,
              officialVideoFallbackIds: resolved.candidates,
            };
            setCurrentTrack(updated);
            rememberTrack(updated);

            const startSeconds = computeSyncedStartTime(updated, 'video');
            void player.transitionToDeck('video', {
              videoId: resolved.videoId,
              startSeconds,
              fallbackIds: resolved.candidates,
              onComplete: () => {
                setNowPlayingMode('video');
                if (resolved.sameAsAudio) {
                  showNotice('Esta canción usa su video oficial como única versión disponible');
                }
              },
              onFailed: (msg) => {
                showNotice(msg);
              },
            });
          } else {
            setLinkedOfficialVideoMap((prev) => ({
              ...prev,
              [targetTrack.id]: null,
            }));
            const updated: Track = {
              ...targetTrack,
              officialVideoId: null,
            };
            setCurrentTrack(updated);
            rememberTrack(updated);
            setNoVideoMessage('Esta canción no cuenta con video oficial');
          }
        })
        .finally(() => {
          if (modeRequestIdRef.current === reqId) {
            setSwitchingMode(false);
          }
        });
    },
    [computeSyncedStartTime, linkedOfficialVideoMap, player, rememberTrack, showNotice]
  );

  useEffect(() => {
    playTrackNowRef.current = playTrackNow;
  }, [playTrackNow]);

  const handleLoadFromModal = useCallback(
    (track: Track, linkToCatalogId?: string) => {
      if (linkToCatalogId && track.youtubeVideoId) {
        setLinkedVideoMap((prev) => ({
          ...prev,
          [linkToCatalogId]: track.youtubeVideoId!,
        }));
      }
      playTrackNow(track);
      showNotice(`Cargando "${track.title}" desde YouTube`);
    },
    [playTrackNow, showNotice]
  );

  const handleToggleFavorite = useCallback(
    (track: Track) => {
      rememberTrack(track);
      setFavorites((prev) => {
        const exists = prev.some((t) => t.id === track.id);
        if (exists) {
          showNotice(`Quitado de favoritos: ${track.title}`);
          return prev.filter((t) => t.id !== track.id);
        }
        showNotice(`Guardado en favoritos: ${track.title}`);
        return [{ ...track, addedAt: Date.now() }, ...prev];
      });
    },
    [rememberTrack, showNotice]
  );

  const handleVolumeChange = useCallback(
    (volume: number) => {
      player.setVolume(volume);
      setSettings((prev) => ({ ...prev, volume }));
    },
    [player]
  );

  const playableQueue = useMemo(() => queue, [queue]);

  const currentVideoAvailability = useMemo<VideoAvailability>(() => {
    if (!currentTrack) return 'checking';
    if (
      currentTrack.source === 'youtube' &&
      currentTrack.releaseType === 'Video' &&
      !currentTrack.audioVideoId
    ) {
      return 'video-only';
    }
    const officialId =
      currentTrack.officialVideoId !== undefined
        ? currentTrack.officialVideoId
        : linkedOfficialVideoMap[currentTrack.id];
    if (officialId === null) return 'unavailable';
    if (typeof officialId === 'string' && officialId.length > 0) return 'available';
    return 'checking';
  }, [currentTrack, linkedOfficialVideoMap]);

  const currentQueueIdx = currentTrack
    ? playableQueue.findIndex((t) => t.id === currentTrack.id)
    : -1;

  const canPrevious = currentQueueIdx > 0 || (repeatMode === 'all' && playableQueue.length > 1);
  const canNext =
    (currentQueueIdx >= 0 && currentQueueIdx + 1 < playableQueue.length) ||
    ((shuffle || repeatMode === 'all') && playableQueue.length > 1);

  const handlePrevious = useCallback(() => {
    if (playableQueue.length === 0) return;
    if (currentQueueIdx > 0) {
      playTrackNow(playableQueue[currentQueueIdx - 1]);
    } else if (repeatMode === 'all' && playableQueue.length > 1) {
      playTrackNow(playableQueue[playableQueue.length - 1]);
    }
  }, [currentQueueIdx, playTrackNow, playableQueue, repeatMode]);

  const handleNext = useCallback(() => {
    if (playableQueue.length === 0) return;
    if (shuffle && playableQueue.length > 1 && currentTrack) {
      const others = playableQueue.filter((t) => t.id !== currentTrack.id);
      playTrackNow(others[Math.floor(Math.random() * others.length)]);
      return;
    }
    if (currentQueueIdx >= 0 && currentQueueIdx + 1 < playableQueue.length) {
      playTrackNow(playableQueue[currentQueueIdx + 1]);
    } else if (repeatMode === 'all' && playableQueue.length > 0) {
      playTrackNow(playableQueue[0]);
    }
  }, [currentQueueIdx, currentTrack, playTrackNow, playableQueue, repeatMode, shuffle]);

  const handleCycleRepeat = useCallback(() => {
    setRepeatMode((prev) => {
      if (prev === 'off') return 'all';
      if (prev === 'all') return 'one';
      return 'off';
    });
  }, []);

  const handleNavigate = useCallback((section: NavSection) => {
    setActiveSection(section);
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectArtist = useCallback(
    (artist: Artist) => {
      setSearchSeed(artist.name);
      handleNavigate('buscar');
    },
    [handleNavigate]
  );

  const handleSelectAlbum = useCallback(
    (album: Album) => {
      setSearchSeed(album.title);
      handleNavigate('buscar');
    },
    [handleNavigate]
  );

  const handleCreatePlaylist = useCallback(
    (name: string, description: string) => {
      const next: Playlist = {
        id: `pl-${Date.now()}`,
        name,
        description,
        trackIds: [],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => [next, ...prev]);
      showNotice(`Lista "${name}" creada`);
    },
    [showNotice]
  );

  const handleCreatePlaylistWithTrack = useCallback(
    (name: string, track: Track) => {
      rememberTrack(track);
      const next: Playlist = {
        id: `pl-${Date.now()}`,
        name,
        description: 'Lista creada en SONORA TV.',
        trackIds: [track.id],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => [next, ...prev]);
      showNotice(`Añadido a "${name}"`);
    },
    [rememberTrack, showNotice]
  );

  const handleToggleTrackInPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      rememberTrack(track);
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const exists = pl.trackIds.includes(track.id);
          const trackIds = exists
            ? pl.trackIds.filter((id) => id !== track.id)
            : [...pl.trackIds, track.id];
          showNotice(
            exists
              ? `Quitado de "${pl.name}"`
              : `Añadido a "${pl.name}"`
          );
          return { ...pl, trackIds };
        })
      );
    },
    [rememberTrack, showNotice]
  );

  const handleRemoveTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }
            : pl
        )
      );
      showNotice('Pista quitada de la lista');
    },
    [showNotice]
  );

  const handlePlayPlaylist = useCallback(
    (tracks: Track[]) => {
      if (tracks.length === 0) {
        showNotice('Esta lista todavía no tiene canciones');
        return;
      }
      playTrackNow(tracks[0], tracks);
      showNotice(`Reproduciendo cola (${tracks.length} ${tracks.length === 1 ? 'pista' : 'pistas'})`);
    },
    [playTrackNow, showNotice]
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      showNotice('Lista eliminada');
    },
    [showNotice]
  );

  const handleUpdateSettings = useCallback((patch: Partial<TVSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleClearRecent = useCallback(() => {
    setRecentTracks([]);
    showNotice('Historial reciente limpiado');
  }, [showNotice]);

  const handleBackAction = useCallback(() => {
    if (playlistPickerTrack !== null) {
      setPlaylistPickerTrack(null);
      return;
    }
    if (youtubeModalTrack !== undefined) {
      setYoutubeModalTrack(undefined);
      return;
    }
    if (isNowPlayingOpen) {
      if (isQueueOpen) {
        setIsQueueOpen(false);
      } else {
        setIsNowPlayingOpen(false);
      }
      return;
    }
    if (isVideoVisible) {
      setIsVideoVisible(false);
      return;
    }
    if (activeSection !== 'inicio') {
      handleNavigate('inicio');
    }
  }, [activeSection, handleNavigate, isNowPlayingOpen, isQueueOpen, isVideoVisible, playlistPickerTrack, youtubeModalTrack]);

  // Android TV remote-control navigation (arrows, OK, Back, media keys)
  useTVNavigation({
    enabled: settings.androidTvMode,
    hasActiveModal:
      youtubeModalTrack !== undefined ||
      playlistPickerTrack !== null ||
      isNowPlayingOpen,
    onBack: handleBackAction,
    onPlayPause: player.togglePlayPause,
    onNext: handleNext,
    onPrevious: handlePrevious,
  });

  return (
    <div
      data-overscan={settings.overscanSafeArea ? 'true' : 'false'}
      className="tv-safe-frame flex h-screen w-screen flex-col overflow-hidden bg-[#070709] text-zinc-100"
    >
      {/* Main TV Layout */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          activeSection={activeSection}
          onNavigate={handleNavigate}
          favoritesCount={favorites.length}
          currentTrack={currentTrack}
          isPlaying={player.snapshot.status === 'playing'}
          onOpenNowPlaying={() => {
            if (!currentTrack) return;
            setIsNowPlayingOpen(true);
          }}
        />

        <main
          ref={mainScrollRef}
          className="tv-scroll min-w-0 flex-1 overflow-y-auto px-7 pt-7 lg:px-10 lg:pt-8"
        >
          {activeSection === 'inicio' && (
            <HomeView
              recommendedTracks={hydratedCatalog}
              artists={FEATURED_ARTISTS}
              albums={FEATURED_ALBUMS}
              recentTracks={recentTracks}
              currentTrackId={currentTrack?.id}
              favoriteIds={favoriteIds}
              onSelectTrack={(track) => playTrackNow(track)}
              onToggleFavorite={handleToggleFavorite}
              onSelectArtist={handleSelectArtist}
              onSelectAlbum={handleSelectAlbum}
              onOpenSearch={() => {
                setSearchSeed('');
                handleNavigate('buscar');
              }}
              onOpenYouTubeLoader={() => setYoutubeModalTrack(null)}
            />
          )}

          {activeSection === 'buscar' && (
            <SearchView
              initialQuery={searchSeed}
              catalog={hydratedCatalog}
              favoriteIds={favoriteIds}
              currentTrackId={currentTrack?.id}
              resolvingTrackId={resolvingTrackId}
              onSelectTrack={playTrackNow}
              onToggleFavorite={handleToggleFavorite}
              onAddToPlaylist={(track) => setPlaylistPickerTrack(track)}
              onLoadDirectYouTube={(ytTrack) => {
                playTrackNow(ytTrack);
              }}
            />
          )}

          {activeSection === 'biblioteca' && (
            <LibraryView
              playlists={playlists}
              allTracks={allKnownTracks}
              onCreatePlaylist={handleCreatePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
              onSelectTrack={playTrackNow}
              onPlayPlaylist={handlePlayPlaylist}
            />
          )}

          {activeSection === 'favoritos' && (
            <FavoritesView
              favorites={favorites}
              currentTrackId={currentTrack?.id}
              onSelectTrack={(track) => playTrackNow(track, favorites)}
              onToggleFavorite={handleToggleFavorite}
              onGoToHome={() => handleNavigate('inicio')}
            />
          )}

          {activeSection === 'ajustes' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onClearRecent={handleClearRecent}
            />
          )}
        </main>
      </div>

      {/* Dual persistent YouTube IFrame Player API engine (Audio deck + Official Video deck) */}
      <YouTubeEngine
        audioContainerRef={player.audioContainerRef}
        videoContainerRef={player.videoContainerRef}
        visualDeck={player.visualDeck}
        currentTrack={currentTrack}
        snapshot={player.snapshot}
        isFullscreenStage={isNowPlayingOpen && player.visualDeck === 'video'}
      />

      {/* Full-Screen Cinematic Now Playing View (TV Style) */}
      {isNowPlayingOpen && currentTrack && (
        <NowPlayingView
          currentTrack={currentTrack}
          queue={playableQueue.length > 0 ? playableQueue : queue}
          snapshot={player.snapshot}
          isFavorite={favoriteIds.has(currentTrack.id)}
          canPrevious={canPrevious}
          canNext={canNext}
          mode={player.visualDeck}
          shuffle={shuffle}
          repeatMode={repeatMode}
          isQueueOpen={isQueueOpen}
          switchingMode={switchingMode || player.isTransitioning}
          videoAvailability={currentVideoAvailability}
          noVideoMessage={noVideoMessage}
          onClose={() => setIsNowPlayingOpen(false)}
          onTogglePlayPause={player.togglePlayPause}
          onPrevious={handlePrevious}
          onNext={handleNext}
          onSeek={player.seekTo}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleRepeat={handleCycleRepeat}
          onToggleMute={player.toggleMute}
          onVolumeChange={handleVolumeChange}
          onToggleFavorite={() => handleToggleFavorite(currentTrack)}
          onAddToPlaylist={() => setPlaylistPickerTrack(currentTrack)}
          onChangeMode={handleChangeNowPlayingMode}
          onToggleQueue={() => setIsQueueOpen((q) => !q)}
          onSelectQueueTrack={(track) => playTrackNow(track, queue)}
        />
      )}

      {/* Modal to link or load a real YouTube video */}
      {youtubeModalTrack !== undefined && (
        <YouTubeModal
          targetTrack={youtubeModalTrack}
          onClose={() => setYoutubeModalTrack(undefined)}
          onLoadYouTubeTrack={handleLoadFromModal}
        />
      )}

      {/* Modal to save any track to playlists */}
      {playlistPickerTrack !== null && (
        <PlaylistPickerModal
          track={playlistPickerTrack}
          playlists={playlists}
          onClose={() => setPlaylistPickerTrack(null)}
          onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
          onCreatePlaylistWithTrack={handleCreatePlaylistWithTrack}
        />
      )}

      {/* Subtle Toast Feedback */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-6 right-8 z-[70] rounded-xl border border-white/[0.12] bg-[#16161c]/95 px-5 py-3 text-sm font-medium text-white shadow-xl backdrop-blur-md"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
