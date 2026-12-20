import { DEFAULT_TV_SETTINGS, INITIAL_PLAYLISTS } from '../data/catalog';
import { Playlist, TVSettings, Track } from '../types/music';

const STORAGE_KEYS = {
  favorites: 'sonora_tv_favorites_v1',
  recent: 'sonora_tv_recent_v1',
  playlists: 'sonora_tv_playlists_v1',
  settings: 'sonora_tv_settings_v1',
  linkedTracks: 'sonora_tv_linked_tracks_v4',
  linkedVideos: 'sonora_tv_linked_videos_v1',
  savedTracks: 'sonora_tv_saved_tracks_v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Capa de persistencia local preparada para migrarse en el futuro
 * a almacenamiento sincronizado o Android TV DataStore.
 */
export const storageService = {
  getFavorites(): Track[] {
    return readJson<Track[]>(STORAGE_KEYS.favorites, []);
  },
  saveFavorites(tracks: Track[]): void {
    writeJson(STORAGE_KEYS.favorites, tracks);
  },

  getRecent(): Track[] {
    return readJson<Track[]>(STORAGE_KEYS.recent, []);
  },
  saveRecent(tracks: Track[]): void {
    writeJson(STORAGE_KEYS.recent, tracks.slice(0, 24));
  },

  getPlaylists(): Playlist[] {
    return readJson<Playlist[]>(STORAGE_KEYS.playlists, INITIAL_PLAYLISTS);
  },
  savePlaylists(playlists: Playlist[]): void {
    writeJson(STORAGE_KEYS.playlists, playlists);
  },

  getSettings(): TVSettings {
    const saved = readJson<Partial<TVSettings>>(STORAGE_KEYS.settings, {});
    return { ...DEFAULT_TV_SETTINGS, ...saved };
  },
  saveSettings(settings: TVSettings): void {
    writeJson(STORAGE_KEYS.settings, settings);
  },

  getLinkedVideoMap(): Record<string, string> {
    return readJson<Record<string, string>>(STORAGE_KEYS.linkedTracks, {});
  },
  saveLinkedVideoMap(map: Record<string, string>): void {
    writeJson(STORAGE_KEYS.linkedTracks, map);
  },

  getLinkedOfficialVideoMap(): Record<string, string | null> {
    return readJson<Record<string, string | null>>(STORAGE_KEYS.linkedVideos, {});
  },
  saveLinkedOfficialVideoMap(map: Record<string, string | null>): void {
    writeJson(STORAGE_KEYS.linkedVideos, map);
  },

  getSavedTracks(): Record<string, Track> {
    return readJson<Record<string, Track>>(STORAGE_KEYS.savedTracks, {});
  },
  saveSavedTracks(tracks: Record<string, Track>): void {
    writeJson(STORAGE_KEYS.savedTracks, tracks);
  },
};
