/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import { PlayerBar } from './components/player/PlayerBar';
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

  const [queue, setQueue] = useState<Track[]>([]);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isVideoVisible, setIsVideoVisible] = useState(false);
  const [youtubeModalTrack, setYoutubeModalTrack] = useState<Track | null | undefined>(
    undefined
  );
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

  // Hydrate catalog with any YouTube links saved by the user
  const hydratedCatalog = useMemo<Track[]>(() => {
    return RECOMMENDED_TRACKS.map((track) => {
      const linkedId = linkedVideoMap[track.id];
      if (!linkedId) return track;
      return {
        ...track,
        youtubeVideoId: linkedId,
        youtubeUrl: `https://www.youtube.com/watch?v=${linkedId}`,
        durationLabel: 'Según reproductor',
      };
    });
  }, [linkedVideoMap]);

  const allKnownTracks = useMemo<Track[]>(() => {
    const map = new Map<string, Track>();
    for (const t of hydratedCatalog) map.set(t.id, t);
    for (const t of recentTracks) map.set(t.id, t);
    for (const t of favorites) map.set(t.id, t);
    return Array.from(map.values());
  }, [hydratedCatalog, recentTracks, favorites]);

  const favoriteIds = useMemo(
    () => new Set(favorites.map((t) => t.id)),
    [favorites]
  );

  // Refs for queue callbacks without stale closures
  const queueRef = useRef(queue);
  const currentTrackRef = useRef(currentTrack);
  const autoPlayRef = useRef(settings.autoPlayQueue);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    autoPlayRef.current = settings.autoPlayQueue;
  }, [settings.autoPlayQueue]);

  const playTrackNowRef = useRef<(track: Track) => void>(() => {});

  const handleVideoEnded = useCallback(() => {
    if (!autoPlayRef.current) return;
    const list = queueRef.current.filter((t) => Boolean(t.youtubeVideoId));
    const current = currentTrackRef.current;
    if (!current || list.length < 2) return;
    const idx = list.findIndex((t) => t.id === current.id);
    if (idx >= 0 && idx + 1 < list.length) {
      playTrackNowRef.current(list[idx + 1]);
    }
  }, []);

  const handleVideoMetadata = useCallback(
    (meta: { videoId: string; title?: string; author?: string }) => {
      setCurrentTrack((prev) => {
        if (!prev || prev.youtubeVideoId !== meta.videoId) return prev;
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

  const player = useYouTubePlayer({
    initialVolume: settings.volume,
    onEnded: handleVideoEnded,
    onVideoMetadata: handleVideoMetadata,
  });

  const playTrackNow = useCallback(
    (track: Track) => {
      if (!track.youtubeVideoId) {
        setYoutubeModalTrack(track);
        return;
      }

      const enriched: Track = { ...track, addedAt: Date.now() };
      setCurrentTrack(enriched);
      setRecentTracks((prev) => {
        const filtered = prev.filter((item) => item.id !== enriched.id);
        return [enriched, ...filtered].slice(0, 24);
      });
      setQueue((prev) => {
        if (prev.some((item) => item.id === enriched.id)) return prev;
        return [...prev, enriched];
      });
      if (settings.showVideoOverlay) {
        setIsVideoVisible(true);
      }
      void player.loadVideo(track.youtubeVideoId);
    },
    [player, settings.showVideoOverlay]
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
      setIsVideoVisible(true);
      showNotice(`Cargando "${track.title}" desde YouTube`);
    },
    [playTrackNow, showNotice]
  );

  const handleToggleFavorite = useCallback(
    (track: Track) => {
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
    [showNotice]
  );

  const handleVolumeChange = useCallback(
    (volume: number) => {
      player.setVolume(volume);
      setSettings((prev) => ({ ...prev, volume }));
    },
    [player]
  );

  const playableQueue = useMemo(
    () => queue.filter((t) => Boolean(t.youtubeVideoId)),
    [queue]
  );

  const currentQueueIdx = currentTrack
    ? playableQueue.findIndex((t) => t.id === currentTrack.id)
    : -1;

  const canPrevious = currentQueueIdx > 0;
  const canNext = currentQueueIdx >= 0 && currentQueueIdx + 1 < playableQueue.length;

  const handlePrevious = useCallback(() => {
    if (canPrevious) {
      playTrackNow(playableQueue[currentQueueIdx - 1]);
    }
  }, [canPrevious, currentQueueIdx, playTrackNow, playableQueue]);

  const handleNext = useCallback(() => {
    if (canNext) {
      playTrackNow(playableQueue[currentQueueIdx + 1]);
    }
  }, [canNext, currentQueueIdx, playTrackNow, playableQueue]);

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
        trackIds: currentTrack ? [currentTrack.id] : [],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => [next, ...prev]);
      showNotice(`Lista "${name}" creada`);
    },
    [currentTrack, showNotice]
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
    if (youtubeModalTrack !== undefined) {
      setYoutubeModalTrack(undefined);
      return;
    }
    if (isVideoVisible) {
      setIsVideoVisible(false);
      return;
    }
    if (activeSection !== 'inicio') {
      handleNavigate('inicio');
    }
  }, [activeSection, handleNavigate, isVideoVisible, youtubeModalTrack]);

  // Android TV remote-control navigation (arrows, OK, Back, media keys)
  useTVNavigation({
    enabled: settings.androidTvMode,
    hasActiveModal: youtubeModalTrack !== undefined,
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
              onSelectTrack={playTrackNow}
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
              onSelectTrack={playTrackNow}
              onToggleFavorite={handleToggleFavorite}
              onLoadDirectYouTube={(ytTrack) => {
                playTrackNow(ytTrack);
                setIsVideoVisible(true);
              }}
            />
          )}

          {activeSection === 'biblioteca' && (
            <LibraryView
              playlists={playlists}
              allTracks={allKnownTracks}
              onCreatePlaylist={handleCreatePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onSelectTrack={playTrackNow}
            />
          )}

          {activeSection === 'favoritos' && (
            <FavoritesView
              favorites={favorites}
              currentTrackId={currentTrack?.id}
              onSelectTrack={playTrackNow}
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

      {/* Persistent YouTube IFrame Player API engine */}
      <YouTubeEngine
        containerRef={player.containerRef}
        currentTrack={currentTrack}
        snapshot={player.snapshot}
        isVisible={isVideoVisible}
        onHide={() => setIsVideoVisible(false)}
      />

      {/* Persistent Bottom Player Bar */}
      <PlayerBar
        currentTrack={currentTrack}
        snapshot={player.snapshot}
        isFavorite={currentTrack ? favoriteIds.has(currentTrack.id) : false}
        canPrevious={canPrevious}
        canNext={canNext}
        isVideoVisible={isVideoVisible}
        onTogglePlayPause={player.togglePlayPause}
        onPrevious={handlePrevious}
        onNext={handleNext}
        onSeek={player.seekTo}
        onToggleMute={player.toggleMute}
        onVolumeChange={handleVolumeChange}
        onToggleFavorite={() => {
          if (currentTrack) handleToggleFavorite(currentTrack);
        }}
        onToggleVideo={() => setIsVideoVisible((v) => !v)}
        onOpenLinkPrompt={() => setYoutubeModalTrack(currentTrack)}
      />

      {/* Modal to link or load a real YouTube video */}
      {youtubeModalTrack !== undefined && (
        <YouTubeModal
          targetTrack={youtubeModalTrack}
          onClose={() => setYoutubeModalTrack(undefined)}
          onLoadYouTubeTrack={handleLoadFromModal}
        />
      )}

      {/* Subtle Toast Feedback */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-6 right-8 z-50 rounded-xl border border-white/[0.12] bg-[#16161c]/95 px-5 py-3 text-sm font-medium text-white shadow-xl backdrop-blur-md"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
