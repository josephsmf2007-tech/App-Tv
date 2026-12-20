import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Heart,
  ListPlus,
  Loader2,
  Play,
  Search,
  X,
} from 'lucide-react';
import {
  checkYouTubeApiStatus,
  fetchAlbumDetail,
  fetchArtistDetail,
  searchMusic,
  searchOfficialMusic,
  searchYouTubeArtists,
  searchYouTubeVideos,
  SearchResultPayload,
} from '../../services/searchService';
import { Album, AlbumDetail, Artist, ArtistDetail, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';
import { AlbumDetailView } from './AlbumDetailView';
import { ArtistDetailView } from './ArtistDetailView';

type SearchTab = 'todo' | 'canciones' | 'albumes' | 'singles' | 'artistas' | 'videos';

interface SearchViewProps {
  initialQuery?: string;
  catalog: Track[];
  favoriteIds: Set<string>;
  currentTrackId?: string;
  resolvingTrackId?: string | null;
  onSelectTrack: (track: Track, queueContext?: Track[]) => void;
  onToggleFavorite: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onLoadDirectYouTube: (track: Track) => void;
}

const QUICK_QUERIES = [
  'Bad Bunny',
  'Trueno',
  'Soda Stereo',
  'Daft Punk',
  'Rosalía',
  'The Weeknd',
];

const TABS: { id: SearchTab; label: string }[] = [
  { id: 'todo', label: 'Todo' },
  { id: 'canciones', label: 'Canciones' },
  { id: 'albumes', label: 'Álbumes y EP' },
  { id: 'singles', label: 'Singles' },
  { id: 'artistas', label: 'Artistas' },
  { id: 'videos', label: 'Videos' },
];

export function SearchView({
  initialQuery = '',
  catalog,
  favoriteIds,
  currentTrackId,
  resolvingTrackId,
  onSelectTrack,
  onToggleFavorite,
  onAddToPlaylist,
  onLoadDirectYouTube,
}: SearchViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<SearchTab>('todo');
  const [loading, setLoading] = useState(false);
  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [loadingMoreSongs, setLoadingMoreSongs] = useState(false);
  const [catalogExpanded, setCatalogExpanded] = useState(false);
  const [loadingMoreYouTube, setLoadingMoreYouTube] = useState(false);
  const [loadingMoreYouTubeArtists, setLoadingMoreYouTubeArtists] = useState(false);
  const [artistFilter, setArtistFilter] = useState('');
  const [results, setResults] = useState<SearchResultPayload>({
    catalogMatches: catalog,
    musicSongs: [],
    musicAlbums: [],
    musicArtists: [],
    musicError: null,
    directYouTubeTrack: null,
    youtubeResults: [],
    youtubeNextPageToken: null,
    youtubeArtists: [],
    youtubeArtistsNextPageToken: null,
    youtubeConfigured: null,
    youtubeError: null,
  });

  // Drill-down views: Album & Official Artist Discography
  const [viewingAlbum, setViewingAlbum] = useState(false);
  const [albumReturnToArtist, setAlbumReturnToArtist] = useState(false);
  const [selectedAlbumDetail, setSelectedAlbumDetail] = useState<AlbumDetail | null>(null);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [albumError, setAlbumError] = useState<string | null>(null);

  const [viewingArtist, setViewingArtist] = useState(false);
  const [selectedArtistDetail, setSelectedArtistDetail] = useState<ArtistDetail | null>(null);
  const [artistLoading, setArtistLoading] = useState(false);
  const [artistError, setArtistError] = useState<string | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
    setViewingAlbum(false);
    setViewingArtist(false);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    void checkYouTubeApiStatus().then((configured) => {
      if (active) setApiConfigured(configured);
    });
    return () => {
      active = false;
    };
  }, []);

  const catalogRef = useRef(catalog);
  const apiConfiguredRef = useRef(apiConfigured);

  useEffect(() => {
    catalogRef.current = catalog;
    if (!query.trim()) {
      setResults((prev) => ({ ...prev, catalogMatches: catalog }));
    }
  }, [catalog, query]);

  useEffect(() => {
    apiConfiguredRef.current = apiConfigured;
  }, [apiConfigured]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const timer = window.setTimeout(async () => {
      setArtistFilter('');
      if (!query.trim()) {
        setCatalogExpanded(false);
        setResults({
          catalogMatches: catalogRef.current,
          musicSongs: [],
          musicAlbums: [],
          musicArtists: [],
          musicError: null,
          directYouTubeTrack: null,
          youtubeResults: [],
          youtubeNextPageToken: null,
          youtubeArtists: [],
          youtubeArtistsNextPageToken: null,
          youtubeConfigured: apiConfiguredRef.current,
          youtubeError: null,
        });
        setLoading(false);
        return;
      }

      setCatalogExpanded(false);
      setLoading(true);
      try {
        const payload = await searchMusic(query, catalogRef.current, controller.signal);
        if (!active) return;
        setResults(payload);
        if (payload.youtubeConfigured !== null) {
          setApiConfigured(payload.youtubeConfigured);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      } finally {
        if (active) setLoading(false);
      }
    }, 450);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setViewingAlbum(false);
    setViewingArtist(false);
    setCatalogExpanded(false);
    setLoading(true);
    try {
      const payload = await searchMusic(query, catalog);
      setResults(payload);
      if (payload.youtubeConfigured !== null) {
        setApiConfigured(payload.youtubeConfigured);
      }
      if (payload.directYouTubeTrack) {
        onLoadDirectYouTube(payload.directYouTubeTrack);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMoreCatalog = async () => {
    const trimmed = query.trim();
    if (!trimmed || loadingMoreSongs || catalogExpanded) return;
    setLoadingMoreSongs(true);
    try {
      const expanded = await searchOfficialMusic(trimmed, undefined, 200, 200, 200);
      setResults((prev) => {
        const songMap = new Map<string, Track>();
        for (const s of [...prev.musicSongs, ...expanded.songs]) {
          if (!songMap.has(s.id)) songMap.set(s.id, s);
        }
        const albumMap = new Map<string, Album>();
        for (const a of [...prev.musicAlbums, ...expanded.albums]) {
          if (!albumMap.has(a.id)) albumMap.set(a.id, a);
        }
        const artistMap = new Map<string, Artist>();
        for (const ar of [...prev.musicArtists, ...expanded.artists]) {
          if (!artistMap.has(ar.id)) artistMap.set(ar.id, ar);
        }
        return {
          ...prev,
          musicSongs: Array.from(songMap.values()),
          musicAlbums: Array.from(albumMap.values()),
          musicArtists: Array.from(artistMap.values()),
          musicError: expanded.error ?? prev.musicError,
        };
      });
      setCatalogExpanded(true);
    } finally {
      setLoadingMoreSongs(false);
    }
  };

  const handleLoadMoreYouTube = async () => {
    const trimmed = query.trim();
    const token = results.youtubeNextPageToken;
    if (!trimmed || !token || loadingMoreYouTube) return;
    setLoadingMoreYouTube(true);
    try {
      const page = await searchYouTubeVideos(trimmed, undefined, 40, token);
      setResults((prev) => {
        const trackMap = new Map<string, Track>();
        for (const t of [...prev.youtubeResults, ...page.results]) {
          if (!trackMap.has(t.id)) trackMap.set(t.id, t);
        }
        return {
          ...prev,
          youtubeResults: Array.from(trackMap.values()),
          youtubeNextPageToken: page.nextPageToken,
          youtubeConfigured: page.configured || prev.youtubeConfigured,
          youtubeError: page.error,
        };
      });
    } finally {
      setLoadingMoreYouTube(false);
    }
  };

  const handleLoadMoreYouTubeArtists = async () => {
    const trimmed = query.trim();
    const token = results.youtubeArtistsNextPageToken;
    if (!trimmed || !token || loadingMoreYouTubeArtists) return;
    setLoadingMoreYouTubeArtists(true);
    try {
      const page = await searchYouTubeArtists(trimmed, undefined, 50, token);
      setResults((prev) => {
        const artistMap = new Map<string, Artist>();
        for (const a of [...prev.youtubeArtists, ...page.artists]) {
          if (!artistMap.has(a.id)) artistMap.set(a.id, a);
        }
        return {
          ...prev,
          youtubeArtists: Array.from(artistMap.values()),
          youtubeArtistsNextPageToken: page.nextPageToken,
          youtubeConfigured: page.configured || prev.youtubeConfigured,
          youtubeError: page.error ?? prev.youtubeError,
        };
      });
    } finally {
      setLoadingMoreYouTubeArtists(false);
    }
  };

  const handleOpenAlbum = async (album: Album, fromArtist = false) => {
    if (!album.collectionId) {
      setQuery(album.title);
      return;
    }
    setAlbumReturnToArtist(fromArtist);
    setViewingAlbum(true);
    setAlbumLoading(true);
    setAlbumError(null);
    setSelectedAlbumDetail(null);
    try {
      const detail = await fetchAlbumDetail(album.collectionId);
      setSelectedAlbumDetail(detail);
    } catch {
      setAlbumError('No se pudo cargar la lista de canciones de este lanzamiento.');
    } finally {
      setAlbumLoading(false);
    }
  };

  const handleOpenArtist = async (artist: Artist) => {
    setViewingArtist(true);
    setViewingAlbum(false);
    setArtistError(null);
    setSelectedArtistDetail(null);

    // YouTube Music-only artists open directly from their channel without risking a wrong catalog match
    if (!artist.artistId) {
      setArtistLoading(false);
      setSelectedArtistDetail({
        artist: {
          ...artist,
          source: artist.source || 'youtube',
        },
        topSongs: [],
        albums: [],
        eps: [],
        singles: [],
      });
      return;
    }

    setArtistLoading(true);
    try {
      const detail = await fetchArtistDetail({
        artistId: artist.artistId,
        name: artist.name,
      });
      setSelectedArtistDetail({
        ...detail,
        artist: {
          ...detail.artist,
          channelId: detail.artist.channelId || artist.channelId,
          source: 'catalog',
        },
      });
    } catch {
      if (artist.channelId) {
        setSelectedArtistDetail({
          artist: { ...artist, source: 'youtube' },
          topSongs: [],
          albums: [],
          eps: [],
          singles: [],
        });
      } else {
        setArtistError('No se pudo cargar la discografía oficial de este artista.');
      }
    } finally {
      setArtistLoading(false);
    }
  };

  const albumsAndEps = useMemo(
    () => results.musicAlbums.filter((a) => a.releaseType !== 'Single'),
    [results.musicAlbums]
  );

  const singles = useMemo(
    () => results.musicAlbums.filter((a) => a.releaseType === 'Single'),
    [results.musicAlbums]
  );

  const youtubeAudioExtras = useMemo(
    () => results.youtubeResults.filter((t) => t.releaseType !== 'Video'),
    [results.youtubeResults]
  );

  const youtubeVideos = useMemo(
    () => results.youtubeResults.filter((t) => t.releaseType === 'Video'),
    [results.youtubeResults]
  );

  // Merge official catalog artists, YouTube Music channels, and unique Topic/audio artists without dropping homonyms or variants
  const { allArtists, exactNameArtists, variantAndSimilarArtists, relatedArtists } = useMemo(() => {
    const normalizeKey = (value: string) =>
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const compactVariant = (value: string) =>
      normalizeKey(value)
        .replace(/\$/g, 's')
        .replace(/0/g, 'o')
        .replace(/1/g, 'i')
        .replace(/3/g, 'e')
        .replace(/4/g, 'a')
        .replace(/\s+/g, '');

    const editDistance = (a: string, b: string): number => {
      if (a === b) return 0;
      if (!a.length) return b.length;
      if (!b.length) return a.length;
      if (Math.abs(a.length - b.length) > 3) return 99;
      const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        let prev = dp[0];
        dp[0] = i;
        for (let j = 1; j <= b.length; j++) {
          const temp = dp[j];
          dp[j] = Math.min(
            dp[j] + 1,
            dp[j - 1] + 1,
            prev + (a[i - 1] === b[j - 1] ? 0 : 1)
          );
          prev = temp;
        }
      }
      return dp[b.length];
    };

    const queryNorm = normalizeKey(query);
    const queryCompact = compactVariant(query);

    const merged: Artist[] = [];
    const seenIds = new Set<string>();
    const knownRealArtistNames = new Set<string>();

    // 1. Keep every unique official catalog artist (keyed strictly by artistId/id so homonyms are NEVER dropped)
    for (const ar of results.musicArtists) {
      if (seenIds.has(ar.id)) continue;
      seenIds.add(ar.id);
      const key = compactVariant(ar.name);
      if (key) knownRealArtistNames.add(key);
      merged.push({ ...ar });
    }

    // 2. Keep every unique YouTube Music channel (keyed strictly by channelId/id so homonyms are NEVER merged into the wrong artist)
    for (const ytAr of results.youtubeArtists) {
      if (seenIds.has(ytAr.id)) continue;
      seenIds.add(ytAr.id);
      const key = compactVariant(ytAr.name);
      if (key) knownRealArtistNames.add(key);
      merged.push({ ...ytAr });
    }

    // 3. Include unique artists surfaced inside YouTube Music audio/video results if no real artist/channel shares that name
    for (const track of results.youtubeResults) {
      const cleanName = track.artist.replace(/\s*-\s*topic$/i, '').trim();
      if (!cleanName || cleanName.toLowerCase() === 'canal de youtube') continue;
      const key = compactVariant(cleanName);
      if (!key || knownRealArtistNames.has(key)) continue;
      const syntheticId = `yt-track-artist-${encodeURIComponent(key)}`;
      if (seenIds.has(syntheticId)) continue;
      seenIds.add(syntheticId);
      knownRealArtistNames.add(key);
      merged.push({
        id: syntheticId,
        name: cleanName,
        role: track.releaseType === 'Video' ? 'YouTube · Canal' : 'YouTube Music',
        coverUrl: track.coverUrl,
        coverAccent: '#e50914',
        initials:
          cleanName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0])
            .join('')
            .toUpperCase() || 'YT',
        trackCountLabel: 'En YouTube Music',
        source: 'youtube',
      });
    }

    const isSimilarOrVariant = (name: string): boolean => {
      if (!queryNorm) return false;
      const nameNorm = normalizeKey(name);
      const nameCompact = compactVariant(name);
      if (!nameCompact) return false;
      if (nameCompact === queryCompact) return true;
      if (queryCompact.length >= 3 && (nameCompact.includes(queryCompact) || queryCompact.includes(nameCompact))) {
        return true;
      }
      if (nameNorm.includes(queryNorm)) return true;
      // Close spelling variants like "Migshot" vs "Mugshot"
      const maxDist = queryCompact.length >= 6 ? 2 : 1;
      if (editDistance(nameCompact, queryCompact) <= maxDist) return true;
      // Check individual words inside multi-word artist names (e.g. "Migshot Music")
      const words = nameNorm.split(' ').filter(Boolean);
      return words.some((w) => w.length >= 4 && editDistance(compactVariant(w), queryCompact) <= maxDist);
    };

    const scoreArtist = (a: Artist): number => {
      const nameNorm = normalizeKey(a.name);
      const nameCompact = compactVariant(a.name);
      let s = 0;
      if (queryNorm && nameNorm === queryNorm) s += 1000;
      else if (queryCompact && nameCompact === queryCompact) s += 850;
      else if (queryNorm && nameNorm.startsWith(queryNorm)) s += 550;
      else if (queryCompact && nameCompact.startsWith(queryCompact)) s += 480;
      else if (queryNorm && nameNorm.includes(queryNorm)) s += 380;
      else if (queryCompact && nameCompact.includes(queryCompact)) s += 320;
      else if (isSimilarOrVariant(a.name)) s += 220;
      if (a.artistId) s += 70;
      if (a.source === 'youtube' && a.role.includes('Oficial')) s += 60;
      if (a.coverUrl) s += 35;
      if (a.trackCountLabel && a.trackCountLabel !== 'Discografía oficial') s += 15;
      return s;
    };

    const sorted = [...merged].sort((a, b) => scoreArtist(b) - scoreArtist(a));
    const exact: Artist[] = [];
    const variants: Artist[] = [];
    const related: Artist[] = [];

    for (const artist of sorted) {
      if (queryNorm && normalizeKey(artist.name) === queryNorm) {
        exact.push(artist);
      } else if (queryNorm && isSimilarOrVariant(artist.name)) {
        variants.push(artist);
      } else {
        related.push(artist);
      }
    }

    return {
      allArtists: sorted,
      exactNameArtists: exact,
      variantAndSimilarArtists: variants,
      relatedArtists: related,
    };
  }, [query, results.musicArtists, results.youtubeArtists, results.youtubeResults]);

  const filterArtistList = useMemo(() => {
    const f = artistFilter
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (!f) return (list: Artist[]) => list;
    return (list: Artist[]) =>
      list.filter((a) => {
        const hay = `${a.name} ${a.role} ${a.trackCountLabel || ''} ${a.source || ''}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return hay.includes(f);
      });
  }, [artistFilter]);

  // Detect if the user typed an artist's name with a single clear exact match
  const featuredArtistMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || allArtists.length === 0) return null;
    if (exactNameArtists.length === 1) return exactNameArtists[0];
    if (exactNameArtists.length > 1) return null;
    return (
      allArtists.find((a) => a.artistId && a.name.toLowerCase().includes(q) && q.length >= 3) ||
      allArtists.find((a) => a.name.toLowerCase().includes(q) && q.length >= 3) ||
      null
    );
  }, [query, allArtists, exactNameArtists]);

  const renderSongRow = (track: Track, listContext: Track[]) => {
    const isCurrent = currentTrackId === track.id;
    const isResolving = resolvingTrackId === track.id;
    const isFav = favoriteIds.has(track.id);
    const isVideo = track.releaseType === 'Video';

    return (
      <div
        key={track.id}
        className={`flex items-center gap-3 px-4 py-3 transition-colors ${
          isCurrent ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
        }`}
      >
        <button
          type="button"
          data-tv-item="true"
          onClick={() => onSelectTrack(track, listContext)}
          className="tv-focusable flex min-w-0 flex-1 items-center gap-4 rounded-xl p-1 text-left"
        >
          <div className="relative shrink-0">
            <CoverArt
              src={track.coverUrl}
              alt={track.title}
              monogram={track.coverMonogram}
              accent={track.coverAccent}
              className={isVideo ? 'h-16 w-28 rounded-lg' : 'h-16 w-16 rounded-xl'}
            />
            {isResolving && (
              <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/65">
                <Loader2 className="h-5 w-5 animate-spin text-[#e50914]" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base font-semibold text-white lg:text-lg">
              {track.title}
            </p>
            <p className="mt-0.5 truncate text-sm text-zinc-400">
              <span>{track.artist}</span>
              {track.album && !isVideo ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{track.album}</span>
                </>
              ) : null}
            </p>
          </div>

          <div className="hidden shrink-0 items-center gap-5 pr-2 text-sm md:flex">
            <span className="text-zinc-400">
              {track.releaseType || (isVideo ? 'Video' : 'Canción')}
              {track.year ? ` · ${track.year}` : ''}
            </span>
            <span className="font-mono-time w-16 text-right text-zinc-300">
              {track.durationLabel || '--:--'}
            </span>
          </div>
        </button>

        <button
          type="button"
          data-tv-item="true"
          onClick={() => onAddToPlaylist(track)}
          aria-label={`Añadir ${track.title} a una lista`}
          className="tv-focusable tv-focusable-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
        >
          <ListPlus className="h-5 w-5" />
        </button>

        <button
          type="button"
          data-tv-item="true"
          onClick={() => onToggleFavorite(track)}
          aria-label={
            isFav
              ? `Quitar ${track.title} de favoritos`
              : `Guardar ${track.title} en favoritos`
          }
          className="tv-focusable tv-focusable-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
        >
          <Heart
            className={`h-5 w-5 ${isFav ? 'fill-[#e50914] text-[#e50914]' : ''}`}
          />
        </button>
      </div>
    );
  };

  const renderReleaseGrid = (items: Album[]) => (
    <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-6">
      {items.map((album) => (
        <button
          key={album.id}
          type="button"
          data-tv-item="true"
          onClick={() => void handleOpenAlbum(album, false)}
          className="tv-focusable tv-focusable-card flex flex-col rounded-2xl bg-[#111115] p-3 text-left hover:bg-[#18181f]"
        >
          <CoverArt
            src={album.coverUrl}
            alt={album.title}
            monogram={album.coverMonogram}
            accent={album.coverAccent}
            className="aspect-square w-full rounded-xl"
          />
          <h3 className="mt-3.5 truncate font-display text-base font-semibold text-white">
            {album.title}
          </h3>
          <p className="mt-0.5 truncate text-sm text-zinc-400">{album.artist}</p>
          <p className="mt-1 text-xs text-zinc-500">
            <span>{album.releaseType || 'Álbum'}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono-time">{album.year}</span>
          </p>
        </button>
      ))}
    </div>
  );

  const renderArtistGrid = (items: Artist[]) => (
    <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-6">
      {items.map((artist) => (
        <button
          key={artist.id}
          type="button"
          data-tv-item="true"
          onClick={() => void handleOpenArtist(artist)}
          className="tv-focusable tv-focusable-card flex flex-col items-center rounded-2xl bg-[#111115] p-5 text-center hover:bg-[#18181f]"
        >
          <CoverArt
            src={artist.coverUrl}
            alt={artist.name}
            monogram={artist.initials}
            accent={artist.coverAccent}
            rounded="circle"
            className="aspect-square w-full max-w-[136px]"
          />
          <h3 className="mt-4 w-full truncate font-display text-base font-semibold text-white">
            {artist.name}
          </h3>
          <p className="mt-0.5 w-full truncate text-xs text-zinc-400">
            {artist.role}
          </p>
          {artist.trackCountLabel && artist.trackCountLabel !== 'Discografía oficial' && (
            <p className="mt-0.5 w-full truncate text-[11px] text-zinc-500">
              {artist.trackCountLabel}
            </p>
          )}
        </button>
      ))}
    </div>
  );

  if (viewingAlbum) {
    return (
      <AlbumDetailView
        detail={selectedAlbumDetail}
        loading={albumLoading}
        error={albumError}
        currentTrackId={currentTrackId}
        resolvingTrackId={resolvingTrackId}
        favoriteIds={favoriteIds}
        onBack={() => {
          setViewingAlbum(false);
          if (!albumReturnToArtist) {
            setViewingArtist(false);
          }
        }}
        onSelectTrack={onSelectTrack}
        onToggleFavorite={onToggleFavorite}
        onAddToPlaylist={onAddToPlaylist}
      />
    );
  }

  if (viewingArtist) {
    return (
      <ArtistDetailView
        detail={selectedArtistDetail}
        loading={artistLoading}
        error={artistError}
        currentTrackId={currentTrackId}
        resolvingTrackId={resolvingTrackId}
        favoriteIds={favoriteIds}
        onBack={() => setViewingArtist(false)}
        onSelectTrack={onSelectTrack}
        onSelectAlbum={(album) => void handleOpenAlbum(album, true)}
        onToggleFavorite={onToggleFavorite}
        onAddToPlaylist={onAddToPlaylist}
      />
    );
  }

  const hasQuery = Boolean(query.trim());

  return (
    <div className="space-y-8 pb-10">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-white lg:text-4xl">
          Buscar música
        </h1>
        <p className="mt-2 max-w-2xl text-base text-zinc-400">
          Busca canciones, artistas con su discografía oficial, álbumes, EPs y singles con portada original.
        </p>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSubmit} className="relative max-w-3xl">
        <Search className="pointer-events-none absolute top-1/2 left-5 h-5 w-5 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          data-tv-item="true"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar canción, artista, álbum, EP o single..."
          aria-label="Buscar canción, artista, álbum, EP o enlace de YouTube"
          className="tv-focusable w-full rounded-2xl border border-white/[0.12] bg-[#121216] py-4 pr-14 pl-14 text-lg text-white placeholder-zinc-500 focus:border-white"
        />
        {loading ? (
          <Loader2 className="absolute top-1/2 right-5 h-5 w-5 -translate-y-1/2 animate-spin text-[#e50914]" />
        ) : query ? (
          <button
            type="button"
            data-tv-item="true"
            onClick={() => setQuery('')}
            aria-label="Limpiar búsqueda"
            className="tv-focusable tv-focusable-btn absolute top-1/2 right-4 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </form>

      {/* Quick Artist Queries */}
      <div className="flex flex-wrap items-center gap-2.5">
        {QUICK_QUERIES.map((term) => (
          <button
            key={term}
            type="button"
            data-tv-item="true"
            onClick={() => {
              setQuery(term);
              setActiveTab('todo');
            }}
            className={`tv-focusable tv-focusable-btn rounded-xl px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              query.toLowerCase() === term.toLowerCase()
                ? 'bg-white text-black'
                : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14] hover:text-white'
            }`}
          >
            {term}
          </button>
        ))}
      </div>

      {/* Category Filter Tabs when searching */}
      {hasQuery && !results.directYouTubeTrack && (
        <div
          role="tablist"
          aria-label="Categorías de resultados"
          className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-white/[0.05] p-1.5"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                data-tv-item="true"
                onClick={() => setActiveTab(tab.id)}
                className={`tv-focusable tv-focusable-btn rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#e50914] text-white'
                    : 'text-zinc-300 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {apiConfigured === false && (
        <div className="flex max-w-3xl items-start gap-3 rounded-xl border border-white/[0.08] bg-[#111115] px-5 py-3.5 text-sm text-zinc-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#e50914]" />
          <p>
            Portadas y discografías oficiales activas. Para reproducir audio y cambiar a su video oficial automáticamente, configura <span className="font-mono-time text-zinc-200">YOUTUBE_API_KEY</span> en secretos.
          </p>
        </div>
      )}

      {/* Direct YouTube URL/ID Detected */}
      {results.directYouTubeTrack && (
        <section aria-label="Video de YouTube detectado" className="max-w-4xl">
          <h2 className="mb-3 font-display text-lg font-semibold text-white">
            Video real de YouTube detectado
          </h2>
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#e50914]/45 bg-[#141419] p-4">
            <button
              type="button"
              data-tv-item="true"
              onClick={() => onLoadDirectYouTube(results.directYouTubeTrack!)}
              className="tv-focusable flex min-w-0 flex-1 items-center gap-5 rounded-xl p-1 text-left"
            >
              <CoverArt
                src={results.directYouTubeTrack.coverUrl}
                alt={results.directYouTubeTrack.title}
                monogram="YT"
                accent="#e50914"
                className="h-20 w-36 shrink-0 rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-xl font-semibold text-white">
                  {results.directYouTubeTrack.title}
                </p>
                <p className="mt-1 truncate text-sm text-zinc-400">
                  {results.directYouTubeTrack.artist} · ID {results.directYouTubeTrack.youtubeVideoId}
                </p>
                <p className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-[#e50914]">
                  <Play className="h-4 w-4 fill-current" />
                  <span>Reproducir ahora con YouTube IFrame API</span>
                </p>
              </div>
            </button>
            <button
              type="button"
              data-tv-item="true"
              onClick={() => onAddToPlaylist(results.directYouTubeTrack!)}
              className="tv-focusable tv-focusable-btn flex items-center gap-2 rounded-xl bg-white/[0.10] px-4 py-2.5 text-sm font-medium text-white hover:bg-white/[0.18] whitespace-nowrap shrink-0"
            >
              <ListPlus className="h-4 w-4" />
              <span>Guardar en lista</span>
            </button>
          </div>
        </section>
      )}

      {/* Search Results */}
      {hasQuery && !results.directYouTubeTrack && (
        <div className="space-y-10">
          {/* Multiple distinct artists with the exact searched name (e.g. Mugshot Metal vs Hip-Hop/Rap vs YouTube Music) */}
          {activeTab === 'todo' && exactNameArtists.length > 1 && (
            <section aria-label="Artistas que coinciden" className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-white">
                  Artistas con el nombre «{query.trim()}»
                </h2>
                <div className="flex items-center gap-3">
                  <span className="font-mono-time text-sm text-zinc-400">
                    {exactNameArtists.length}
                  </span>
                  <button
                    type="button"
                    data-tv-item="true"
                    onClick={() => setActiveTab('artistas')}
                    className="tv-focusable tv-focusable-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                  >
                    <span>Ver todos</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {renderArtistGrid(exactNameArtists.slice(0, 12))}
            </section>
          )}

          {/* Official Artist Spotlight Card when there is a single clear artist match */}
          {activeTab === 'todo' && featuredArtistMatch && (
            <section aria-label="Artista oficial">
              <button
                type="button"
                data-tv-item="true"
                onClick={() => void handleOpenArtist(featuredArtistMatch)}
                className="tv-focusable tv-focusable-card flex w-full max-w-2xl items-center gap-5 rounded-2xl bg-[#131318] p-5 text-left transition-colors hover:bg-[#191920]"
              >
                <CoverArt
                  src={featuredArtistMatch.coverUrl}
                  alt={featuredArtistMatch.name}
                  monogram={featuredArtistMatch.initials}
                  accent={featuredArtistMatch.coverAccent}
                  rounded="circle"
                  className="h-24 w-24 shrink-0 shadow-xl"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-zinc-400">
                    {featuredArtistMatch.artistId ? 'Artista oficial' : 'YouTube Music'} · {featuredArtistMatch.role}
                  </p>
                  <h2 className="mt-1 truncate font-display text-3xl font-bold text-white">
                    {featuredArtistMatch.name}
                  </h2>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-[#e50914]">
                    <span>
                      {featuredArtistMatch.artistId
                        ? 'Ver discografía completa (álbumes, EPs y singles)'
                        : 'Ver canal y repertorio en YouTube Music'}
                    </span>
                    <ChevronRight className="h-4 w-4" />
                  </p>
                </div>
              </button>
            </section>
          )}

          {/* Canciones */}
          {(activeTab === 'todo' || activeTab === 'canciones') &&
            results.musicSongs.length > 0 && (
              <section aria-label="Canciones" className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold text-white">
                    Canciones
                  </h2>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-time text-sm text-zinc-400">
                      {results.musicSongs.length}
                    </span>
                    {activeTab === 'todo' && results.musicSongs.length > 6 && (
                      <button
                        type="button"
                        data-tv-item="true"
                        onClick={() => setActiveTab('canciones')}
                        className="tv-focusable tv-focusable-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                      >
                        <span>Ver todos</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
                  {(activeTab === 'todo'
                    ? results.musicSongs.slice(0, 6)
                    : results.musicSongs
                  ).map((track) => renderSongRow(track, results.musicSongs))}
                </div>
                {activeTab === 'canciones' &&
                  !catalogExpanded &&
                  results.musicSongs.length >= 50 &&
                  results.musicSongs.length < 195 && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        data-tv-item="true"
                        disabled={loadingMoreSongs}
                        onClick={() => void handleLoadMoreCatalog()}
                        className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.08] px-6 py-3 text-sm font-medium text-white hover:bg-white/[0.14] disabled:opacity-60"
                      >
                        {loadingMoreSongs && (
                          <Loader2 className="h-4 w-4 animate-spin text-[#e50914]" />
                        )}
                        <span>
                          {loadingMoreSongs
                            ? 'Cargando catálogo...'
                            : 'Cargar más canciones del catálogo'}
                        </span>
                      </button>
                    </div>
                  )}
              </section>
            )}

          {/* Más pistas en YouTube Music dentro de Canciones */}
          {activeTab === 'canciones' && youtubeAudioExtras.length > 0 && (
            <section aria-label="Más en YouTube Music" className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-white">
                  Más en YouTube Music
                </h2>
                <span className="font-mono-time text-sm text-zinc-400">
                  {youtubeAudioExtras.length}
                </span>
              </div>
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
                {youtubeAudioExtras.map((track) =>
                  renderSongRow(track, youtubeAudioExtras)
                )}
              </div>
              {results.youtubeNextPageToken && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    data-tv-item="true"
                    disabled={loadingMoreYouTube}
                    onClick={() => void handleLoadMoreYouTube()}
                    className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.08] px-6 py-3 text-sm font-medium text-white hover:bg-white/[0.14] disabled:opacity-60"
                  >
                    {loadingMoreYouTube && (
                      <Loader2 className="h-4 w-4 animate-spin text-[#e50914]" />
                    )}
                    <span>
                      {loadingMoreYouTube
                        ? 'Cargando repertorio...'
                        : 'Cargar más de YouTube Music'}
                    </span>
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Álbumes y EPs */}
          {(activeTab === 'todo' || activeTab === 'albumes') &&
            albumsAndEps.length > 0 && (
              <section aria-label="Álbumes y EP" className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold text-white">
                    Álbumes y EP
                  </h2>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-time text-sm text-zinc-400">
                      {albumsAndEps.length}
                    </span>
                    {activeTab === 'todo' && albumsAndEps.length > 6 && (
                      <button
                        type="button"
                        data-tv-item="true"
                        onClick={() => setActiveTab('albumes')}
                        className="tv-focusable tv-focusable-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                      >
                        <span>Ver todos</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                {renderReleaseGrid(
                  activeTab === 'todo' ? albumsAndEps.slice(0, 6) : albumsAndEps
                )}
                {activeTab === 'albumes' &&
                  !catalogExpanded &&
                  results.musicAlbums.length >= 40 && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        data-tv-item="true"
                        disabled={loadingMoreSongs}
                        onClick={() => void handleLoadMoreCatalog()}
                        className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.08] px-6 py-3 text-sm font-medium text-white hover:bg-white/[0.14] disabled:opacity-60"
                      >
                        {loadingMoreSongs && (
                          <Loader2 className="h-4 w-4 animate-spin text-[#e50914]" />
                        )}
                        <span>
                          {loadingMoreSongs
                            ? 'Cargando catálogo...'
                            : 'Cargar más lanzamientos del catálogo'}
                        </span>
                      </button>
                    </div>
                  )}
              </section>
            )}

          {/* Singles */}
          {(activeTab === 'todo' || activeTab === 'singles') &&
            singles.length > 0 && (
              <section aria-label="Singles" className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold text-white">
                    Singles
                  </h2>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-time text-sm text-zinc-400">
                      {singles.length}
                    </span>
                    {activeTab === 'todo' && singles.length > 6 && (
                      <button
                        type="button"
                        data-tv-item="true"
                        onClick={() => setActiveTab('singles')}
                        className="tv-focusable tv-focusable-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                      >
                        <span>Ver todos</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                {renderReleaseGrid(
                  activeTab === 'todo' ? singles.slice(0, 6) : singles
                )}
              </section>
            )}

          {/* Artistas: vista compacta en Todo (sin repetir homónimos) y vista agrupada completa con filtro en Artistas */}
          {activeTab === 'todo' &&
            (exactNameArtists.length > 1 ? variantAndSimilarArtists : allArtists).length > 0 && (
              <section aria-label="Artistas" className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold text-white">
                    {exactNameArtists.length > 1 ? 'Variantes y parecidos' : 'Artistas'}
                  </h2>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-time text-sm text-zinc-400">
                      {exactNameArtists.length > 1
                        ? variantAndSimilarArtists.length
                        : allArtists.length}
                    </span>
                    <button
                      type="button"
                      data-tv-item="true"
                      onClick={() => setActiveTab('artistas')}
                      className="tv-focusable tv-focusable-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                    >
                      <span>Ver todos</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {renderArtistGrid(
                  (exactNameArtists.length > 1 ? variantAndSimilarArtists : allArtists).slice(0, 6)
                )}
              </section>
            )}

          {activeTab === 'artistas' && allArtists.length > 0 && (() => {
            const filteredExact = filterArtistList(exactNameArtists);
            const filteredVariants = filterArtistList(variantAndSimilarArtists);
            const filteredRelated = filterArtistList(relatedArtists);
            const totalFiltered = filteredExact.length + filteredVariants.length + filteredRelated.length;

            return (
              <div className="space-y-10">
                {allArtists.length > 8 && (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="relative w-full max-w-md">
                      <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        data-tv-item="true"
                        value={artistFilter}
                        onChange={(e) => setArtistFilter(e.target.value)}
                        placeholder="Filtrar por nombre, género o lanzamiento..."
                        aria-label="Filtrar artistas"
                        className="tv-focusable w-full rounded-xl border border-white/[0.12] bg-[#121216] py-2.5 pr-10 pl-11 text-sm text-white placeholder-zinc-500 focus:border-white"
                      />
                      {artistFilter && (
                        <button
                          type="button"
                          data-tv-item="true"
                          onClick={() => setArtistFilter('')}
                          aria-label="Limpiar filtro"
                          className="tv-focusable tv-focusable-btn absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <span className="font-mono-time text-sm text-zinc-400">
                      {totalFiltered} de {allArtists.length} artistas
                    </span>
                  </div>
                )}

                {filteredExact.length > 0 && (
                  <section aria-label="Mismo nombre" className="space-y-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <h2 className="font-display text-2xl font-semibold text-white">
                        Mismo nombre
                      </h2>
                      <span className="font-mono-time text-sm text-zinc-400">
                        {filteredExact.length}
                      </span>
                    </div>
                    {renderArtistGrid(filteredExact)}
                  </section>
                )}

                {filteredVariants.length > 0 && (
                  <section aria-label="Variantes y parecidos" className="space-y-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <h2 className="font-display text-2xl font-semibold text-white">
                        Variantes y parecidos
                      </h2>
                      <span className="font-mono-time text-sm text-zinc-400">
                        {filteredVariants.length}
                      </span>
                    </div>
                    {renderArtistGrid(filteredVariants)}
                  </section>
                )}

                {filteredRelated.length > 0 && (
                  <section aria-label="Otros artistas relacionados" className="space-y-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <h2 className="font-display text-2xl font-semibold text-white">
                        Otros artistas relacionados
                      </h2>
                      <span className="font-mono-time text-sm text-zinc-400">
                        {filteredRelated.length}
                      </span>
                    </div>
                    {renderArtistGrid(filteredRelated)}
                  </section>
                )}

                {totalFiltered === 0 && (
                  <div className="max-w-xl rounded-2xl border border-white/[0.08] bg-[#111115] p-6 text-sm text-zinc-400">
                    Ningún artista coincide con «{artistFilter}».
                  </div>
                )}

                {results.youtubeArtistsNextPageToken && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      data-tv-item="true"
                      disabled={loadingMoreYouTubeArtists}
                      onClick={() => void handleLoadMoreYouTubeArtists()}
                      className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.08] px-6 py-3 text-sm font-medium text-white hover:bg-white/[0.14] disabled:opacity-60"
                    >
                      {loadingMoreYouTubeArtists && (
                        <Loader2 className="h-4 w-4 animate-spin text-[#e50914]" />
                      )}
                      <span>
                        {loadingMoreYouTubeArtists
                          ? 'Cargando artistas...'
                          : 'Cargar más artistas de YouTube Music'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Repertorio y videos de YouTube Music */}
          {(activeTab === 'todo' || activeTab === 'videos') &&
            results.youtubeResults.length > 0 && (
              <section aria-label="YouTube Music" className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold text-white">
                    {activeTab === 'videos' ? 'Videos y pistas en YouTube Music' : 'YouTube Music'}
                  </h2>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-time text-sm text-zinc-400">
                      {activeTab === 'videos' && youtubeVideos.length > 0
                        ? youtubeVideos.length
                        : results.youtubeResults.length}
                    </span>
                    {activeTab === 'todo' &&
                      (results.youtubeResults.length > 8 || Boolean(results.youtubeNextPageToken)) && (
                        <button
                          type="button"
                          data-tv-item="true"
                          onClick={() => setActiveTab('videos')}
                          className="tv-focusable tv-focusable-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                        >
                          <span>Ver todos</span>
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      )}
                  </div>
                </div>
                <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
                  {(activeTab === 'todo'
                    ? results.youtubeResults.slice(0, 8)
                    : activeTab === 'videos' && youtubeVideos.length > 0
                      ? youtubeVideos
                      : results.youtubeResults
                  ).map((track) => renderSongRow(track, results.youtubeResults))}
                </div>
                {activeTab === 'videos' && youtubeVideos.length > 0 && youtubeAudioExtras.length > 0 && (
                  <div className="space-y-3 pt-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="font-display text-xl font-semibold text-white">
                        Pistas de audio en YouTube Music
                      </h3>
                      <span className="font-mono-time text-sm text-zinc-400">
                        {youtubeAudioExtras.length}
                      </span>
                    </div>
                    <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
                      {youtubeAudioExtras.map((track) =>
                        renderSongRow(track, youtubeAudioExtras)
                      )}
                    </div>
                  </div>
                )}
                {results.youtubeNextPageToken && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      data-tv-item="true"
                      disabled={loadingMoreYouTube}
                      onClick={() => void handleLoadMoreYouTube()}
                      className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.08] px-6 py-3 text-sm font-medium text-white hover:bg-white/[0.14] disabled:opacity-60"
                    >
                      {loadingMoreYouTube && (
                        <Loader2 className="h-4 w-4 animate-spin text-[#e50914]" />
                      )}
                      <span>
                        {loadingMoreYouTube
                          ? 'Cargando repertorio...'
                          : 'Cargar más de YouTube Music'}
                      </span>
                    </button>
                  </div>
                )}
              </section>
            )}

          {!loading &&
            results.musicSongs.length === 0 &&
            results.musicAlbums.length === 0 &&
            allArtists.length === 0 &&
            results.youtubeResults.length === 0 && (
              <div className="max-w-2xl rounded-2xl border border-white/[0.08] bg-[#111115] p-7 text-sm text-zinc-400">
                {results.musicError ||
                  results.youtubeError ||
                  'No encontramos canciones, artistas, álbumes ni videos para esta búsqueda.'}
              </div>
            )}
        </div>
      )}

      {!hasQuery && (
        <section aria-label="Catálogo inicial" className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-xl font-semibold text-white">
              Selección inicial
            </h2>
            <span className="font-mono-time text-sm text-zinc-400">
              {results.catalogMatches.length} pistas
            </span>
          </div>
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
            {results.catalogMatches.map((track) =>
              renderSongRow(track, results.catalogMatches)
            )}
          </div>
        </section>
      )}
    </div>
  );
}
