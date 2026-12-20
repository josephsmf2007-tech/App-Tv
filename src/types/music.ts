export type NavSection =
  | 'inicio'
  | 'buscar'
  | 'biblioteca'
  | 'favoritos'
  | 'ajustes';

export type YouTubePlaybackStatus =
  | 'idle'
  | 'loading'
  | 'unstarted'
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'cued'
  | 'error';

export type TrackSource = 'youtube' | 'catalog';

export type ReleaseType = 'Álbum' | 'EP' | 'Single' | 'Video';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  collectionId?: string;
  releaseType?: ReleaseType;
  trackNumber?: number;
  year?: number;
  durationSec?: number | null;
  durationLabel?: string;
  coverUrl?: string;
  coverAccent: string;
  coverMonogram: string;
  genre?: string;
  source: TrackSource;
  youtubeVideoId?: string;
  audioVideoId?: string;
  audioSourceType?: 'audio' | 'video';
  officialVideoId?: string | null;
  officialVideoFallbackIds?: string[];
  fallbackVideoIds?: string[];
  youtubeUrl?: string;
  addedAt?: number;
}

export interface Artist {
  id: string;
  artistId?: string;
  channelId?: string;
  name: string;
  role: string;
  coverUrl?: string;
  coverAccent: string;
  initials: string;
  trackCountLabel: string;
  source?: 'catalog' | 'youtube';
}

export interface Album {
  id: string;
  collectionId?: string;
  title: string;
  artist: string;
  year: number;
  trackCount: number;
  releaseType?: ReleaseType;
  coverUrl?: string;
  coverAccent: string;
  coverMonogram: string;
  genre: string;
}

export interface AlbumDetail {
  album: Album;
  tracks: Track[];
}

export interface ArtistDetail {
  artist: Artist;
  topSongs: Track[];
  albums: Album[];
  eps: Album[];
  singles: Album[];
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
}

export interface TVSettings {
  androidTvMode: boolean;
  overscanSafeArea: boolean;
  showVideoOverlay: boolean;
  autoPlayQueue: boolean;
  volume: number;
  youtubeApiKeyHint: string;
}

export interface PlayerSnapshot {
  status: YouTubePlaybackStatus;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  errorMessage: string | null;
  isApiReady: boolean;
}
