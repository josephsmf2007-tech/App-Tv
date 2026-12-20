import { Track } from '../types/music';
import {
  extractYouTubeVideoId,
  fetchYouTubeOEmbed,
  getYouTubeThumbnailUrl,
} from './youtubeApi';

export interface SearchResultPayload {
  catalogMatches: Track[];
  directYouTubeTrack: Track | null;
  requiresBackendApi: boolean;
}

/**
 * Servicio de búsqueda desacoplado de la interfaz.
 * - Busca coincidencias en el catálogo local de SONORA TV.
 * - Si el usuario ingresa una URL o ID real de YouTube, construye una pista
 *   real usando metadatos de YouTube oEmbed lista para YouTube IFrame Player API.
 * - Punto de extensión preparado para conectar YouTube Data API v3 en la siguiente fase.
 */
export async function searchMusic(
  query: string,
  catalog: Track[]
): Promise<SearchResultPayload> {
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return {
      catalogMatches: catalog,
      directYouTubeTrack: null,
      requiresBackendApi: false,
    };
  }

  const videoId = extractYouTubeVideoId(query);
  let directYouTubeTrack: Track | null = null;

  if (videoId) {
    const oembed = await fetchYouTubeOEmbed(videoId);
    directYouTubeTrack = {
      id: `yt-${videoId}`,
      title: oembed?.title || `Video de YouTube (${videoId})`,
      artist: oembed?.author_name || 'YouTube',
      album: 'YouTube IFrame',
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
  }

  const catalogMatches = catalog.filter((track) => {
    const haystack = [
      track.title,
      track.artist,
      track.album || '',
      track.genre || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });

  return {
    catalogMatches,
    directYouTubeTrack,
    requiresBackendApi: !videoId,
  };
}
