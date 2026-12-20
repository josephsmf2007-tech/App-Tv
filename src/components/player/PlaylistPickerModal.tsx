import { FormEvent, useState } from 'react';
import { Check, ListMusic, Plus, X } from 'lucide-react';
import { Playlist, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface PlaylistPickerModalProps {
  track: Track;
  playlists: Playlist[];
  onClose: () => void;
  onToggleTrackInPlaylist: (playlistId: string, track: Track) => void;
  onCreatePlaylistWithTrack: (name: string, track: Track) => void;
}

export function PlaylistPickerModal({
  track,
  playlists,
  onClose,
  onToggleTrackInPlaylist,
  onCreatePlaylistWithTrack,
}: PlaylistPickerModalProps) {
  const [newName, setNewName] = useState('');

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlaylistWithTrack(trimmed, track);
    setNewName('');
  };

  return (
    <div
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-picker-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.12] bg-[#121216] p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="playlist-picker-title"
              className="font-display text-2xl font-semibold text-white"
            >
              Guardar en lista
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Elige las listas de reproducción donde quieres añadir esta pista.
            </p>
          </div>
          <button
            type="button"
            data-tv-item="true"
            onClick={onClose}
            aria-label="Cerrar"
            className="tv-focusable tv-focusable-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex items-center gap-3.5 rounded-xl bg-white/[0.04] p-3">
          <CoverArt
            src={track.coverUrl}
            alt={track.title}
            monogram={track.coverMonogram}
            accent={track.coverAccent}
            className="h-12 w-12 shrink-0"
          />
          <div className="min-w-0">
            <p className="truncate font-medium text-white">{track.title}</p>
            <p className="truncate text-xs text-zinc-400">{track.artist}</p>
          </div>
        </div>

        <div className="tv-scroll mt-5 max-h-60 space-y-2 overflow-y-auto pr-1">
          {playlists.map((playlist) => {
            const included = playlist.trackIds.includes(track.id);
            return (
              <button
                key={playlist.id}
                type="button"
                data-tv-item="true"
                onClick={() => onToggleTrackInPlaylist(playlist.id, track)}
                className={`tv-focusable flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition-colors ${
                  included
                    ? 'bg-[#e50914]/15 text-white'
                    : 'bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <ListMusic
                    className={`h-5 w-5 shrink-0 ${
                      included ? 'text-[#e50914]' : 'text-zinc-400'
                    }`}
                  />
                  <span className="truncate font-medium">{playlist.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-zinc-400">
                  <span className="font-mono-time">{playlist.trackIds.length}</span>
                  {included && <Check className="h-4 w-4 text-[#e50914]" />}
                </span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleCreate} className="mt-5 flex items-center gap-2.5 border-t border-white/[0.08] pt-5">
          <input
            type="text"
            data-tv-item="true"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nueva lista rápida..."
            className="tv-focusable min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-[#0a0a0d] px-4 py-3 text-sm text-white placeholder-zinc-500"
          />
          <button
            type="submit"
            data-tv-item="true"
            disabled={!newName.trim()}
            className="tv-focusable tv-focusable-btn flex items-center gap-2 rounded-xl bg-[#e50914] px-4 py-3 text-sm font-semibold text-white hover:bg-[#f01722] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Crear</span>
          </button>
        </form>
      </div>
    </div>
  );
}
