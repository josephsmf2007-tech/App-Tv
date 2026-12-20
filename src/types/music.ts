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

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  year?: number;
  durationSec?: number | null;
  durationLabel?: string;
  coverUrl?: string;
  coverAccent: string;
  coverMonogram: string;
  genre?: string;
  source: TrackSource;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  addedAt?: number;
}

export interface Artist {
  id: string;
  name: string;
  role: string;
  coverUrl?: string;
  coverAccent: string;
  initials: string;
  trackCountLabel: string;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  year: number;
  trackCount: number;
  coverUrl?: string;
  coverAccent: string;
  coverMonogram: string;
  genre: string;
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
