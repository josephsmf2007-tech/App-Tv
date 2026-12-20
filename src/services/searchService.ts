import { Album, AlbumDetail, Artist, ArtistDetail, Track } from '../types/music';
import {
  extractYouTubeVideoId,
  fetchYouTubeOEmbed,
  getYouTubeThumbnailUrl,
} from './youtubeApi';

export interface YouTubeSearchResponse {
  configured: boolean;
  error: string | null;
  results: Track[];
  nextPageToken: string | null;
}

export interface YouTubeArtistSearchResponse {
  configured: boolean;
  error: string | null;
  artists: Artist[];
  nextPageToken: string | null;
}

export interface YouTubeResolveResponse {
  configured: boolean;
  videoId: string | null;
  candidates: string[];
  hasOfficialVideo: boolean;
  sourceType?: 'audio' | 'video';
  sameAsAudio?: boolean;
  durationSec?: number | null;
  youtubeUrl?: string;
  error: string | null;
}

export interface SearchResultPayload {
  catalogMatches: Track[];
  musicSongs: Track[];
  musicAlbums: Album[];
  musicArtists: Artist[];
  musicError: string | null;
  directYouTubeTrack: Track | null;
  youtubeResults: Track[];
  youtubeNextPageToken: string | null;
  youtubeArtists: Artist[];
  youtubeArtistsNextPageToken: string | null;
  youtubeConfigured: boolean | null;
  youtubeError: string | null;
}

export async function checkYouTubeApiStatus(): Promise<boolean> {
  try {
    const res = await fetch('/api/youtube/status');
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

export async function resolveYouTubeVideoForTrack(
  title: string,
  artist: string,
  mode: 'audio' | 'video' = 'audio',
  durationSec?: number | null,
  album?: string,
  excludeVideoId?: string
): Promise<YouTubeResolveResponse> {
  try {
    const params = new URLSearchParams({
      title: title.trim(),
      artist: artist.trim(),
      mode,
    });
    if (album && album.trim()) {
      params.set('album', album.trim());
    }
    if (excludeVideoId && excludeVideoId.trim()) {
      params.set('excludeVideoId', excludeVideoId.trim());
    }
    if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0) {
      params.set('durationSec', String(Math.round(durationSec)));
    }
    const res = await fetch(`/api/youtube/resolve?${params.toString()}`);
    const data = (await res.json()) as Partial<YouTubeResolveResponse>;
    return {
      configured: Boolean(data.configured),
      videoId: data.videoId || null,
      candidates: Array.isArray(data.candidates) ? data.candidates : [],
      hasOfficialVideo: Boolean(data.hasOfficialVideo),
      sourceType: data.sourceType === 'audio' || data.sourceType === 'video' ? data.sourceType : undefined,
      sameAsAudio: Boolean(data.sameAsAudio),
      durationSec: typeof data.durationSec === 'number' && Number.isFinite(data.durationSec) ? data.durationSec : null,
      youtubeUrl: data.youtubeUrl,
      error: data.error || null,
    };
  } catch {
    return {
      configured: false,
      videoId: null,
      candidates: [],
      hasOfficialVideo: false,
      error: 'No se pudo contactar con el servidor de YouTube.',
    };
  }
}

export async function fetchAlbumDetail(collectionId: string): Promise<AlbumDetail> {
  const params = new URLSearchParams({ collectionId });
  const res = await fetch(`/api/music/album?${params.toString()}`);
  if (!res.ok) {
    throw new Error('No se pudo cargar la información del lanzamiento.');
  }
  return (await res.json()) as AlbumDetail;
}

export async function fetchArtistDetail(options: {
  artistId?: string;
  name?: string;
}): Promise<ArtistDetail> {
  const params = new URLSearchParams();
  if (options.artistId) params.set('artistId', options.artistId);
  if (options.name) params.set('name', options.name);
  const res = await fetch(`/api/music/artist?${params.toString()}`);
  if (!res.ok) {
    throw new Error('No se pudo cargar la discografía oficial del artista.');
  }
  return (await res.json()) as ArtistDetail;
}

export async function searchOfficialMusic(
  query: string,
  signal?: AbortSignal,
  limit = 80,
  albumLimit = 60,
  artistLimit = 200
): Promise<{ songs: Track[]; albums: Album[]; artists: Artist[]; error: string | null }> {
  try {
    const params = new URLSearchParams({
      q: query.trim(),
      limit: String(limit),
      albumLimit: String(albumLimit),
      artistLimit: String(artistLimit),
    });
    const res = await fetch(`/api/music/search?${params.toString()}`, { signal });
    const data = (await res.json()) as {
      songs?: Track[];
      albums?: Album[];
      artists?: Artist[];
      error?: string | null;
    };
    return {
      songs: Array.isArray(data.songs) ? data.songs : [],
      albums: Array.isArray(data.albums) ? data.albums : [],
      artists: Array.isArray(data.artists) ? data.artists : [],
      error: data.error || null,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      songs: [],
      albums: [],
      artists: [],
      error: 'No se pudo consultar el catálogo oficial de álbumes y portadas.',
    };
  }
}

export async function searchYouTubeVideos(
  query: string,
  signal?: AbortSignal,
  maxResults = 40,
  pageToken?: string,
  channelId?: string
): Promise<YouTubeSearchResponse> {
  try {
    const params = new URLSearchParams({
      maxResults: String(maxResults),
    });
    if (query.trim()) {
      params.set('q', query.trim());
    }
    if (channelId) {
      params.set('channelId', channelId);
    }
    if (pageToken) {
      params.set('pageToken', pageToken);
    }
    const res = await fetch(`/api/youtube/search?${params.toString()}`, { signal });
    const data = (await res.json()) as Partial<YouTubeSearchResponse>;

    return {
      configured: Boolean(data.configured),
      error: typeof data.error === 'string' ? data.error : null,
      results: Array.isArray(data.results) ? data.results : [],
      nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : null,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      configured: false,
      error: 'No se pudo conectar con el servicio de búsqueda de YouTube.',
      results: [],
      nextPageToken: null,
    };
  }
}

export async function searchYouTubeArtists(
  query: string,
  signal?: AbortSignal,
  maxResults = 50,
  pageToken?: string
): Promise<YouTubeArtistSearchResponse> {
  try {
    const params = new URLSearchParams({
      q: query.trim(),
      maxResults: String(maxResults),
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }
    const res = await fetch(`/api/youtube/artists?${params.toString()}`, { signal });
    const data = (await res.json()) as Partial<YouTubeArtistSearchResponse>;

    return {
      configured: Boolean(data.configured),
      error: typeof data.error === 'string' ? data.error : null,
      artists: Array.isArray(data.artists) ? data.artists : [],
      nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : null,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      configured: false,
      error: 'No se pudo conectar con la búsqueda de artistas de YouTube Music.',
      artists: [],
      nextPageToken: null,
    };
  }
}

export async function searchMusic(
  query: string,
  catalog: Track[],
  signal?: AbortSignal
): Promise<SearchResultPayload> {
  const trimmed = query.trim();
  const normalized = trimmed.toLowerCase();

  if (!normalized) {
    return {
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
    };
  }

  const catalogMatches = catalog.filter((track) => {
    const haystack = [track.title, track.artist, track.album || '', track.genre || '']
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });

  const videoId = extractYouTubeVideoId(trimmed);
  if (videoId) {
    const oembed = await fetchYouTubeOEmbed(videoId);
    const directYouTubeTrack: Track = {
      id: `yt-${videoId}`,
      title: oembed?.title || `Video de YouTube (${videoId})`,
      artist: oembed?.author_name || 'YouTube',
      album: 'YouTube Video',
      releaseType: 'Video',
      durationSec: null,
      durationLabel: 'Según reproductor',
      coverUrl: oembed?.thumbnail_url || getYouTubeThumbnailUrl(videoId),
      coverAccent: '#e50914',
      coverMonogram: 'YT',
      genre: 'YouTube',
      source: 'youtube',
      youtubeVideoId: videoId,
      youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
      addedAt: Date.now(),
    };

    return {
      catalogMatches,
      musicSongs: [],
      musicAlbums: [],
      musicArtists: [],
      musicError: null,
      directYouTubeTrack,
      youtubeResults: [],
      youtubeNextPageToken: null,
      youtubeArtists: [],
      youtubeArtistsNextPageToken: null,
      youtubeConfigured: null,
      youtubeError: null,
    };
  }

  const [musicRes, ytRes, ytArtistsRes] = await Promise.all([
    searchOfficialMusic(trimmed, signal, 80, 60, 200),
    searchYouTubeVideos(trimmed, signal, 40),
    searchYouTubeArtists(trimmed, signal, 50),
  ]);

  return {
    catalogMatches,
    musicSongs: musicRes.songs,
    musicAlbums: musicRes.albums,
    musicArtists: musicRes.artists,
    musicError: musicRes.error,
    directYouTubeTrack: null,
    youtubeResults: ytRes.results,
    youtubeNextPageToken: ytRes.nextPageToken,
    youtubeArtists: ytArtistsRes.artists,
    youtubeArtistsNextPageToken: ytArtistsRes.nextPageToken,
    youtubeConfigured: ytRes.configured || ytArtistsRes.configured,
    youtubeError: ytRes.error || ytArtistsRes.error,
  };
}
