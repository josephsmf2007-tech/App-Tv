import { FormEvent, useState } from 'react';
import { ListMusic, Plus, Trash2 } from 'lucide-react';
import { Playlist, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface LibraryViewProps {
  playlists: Playlist[];
  allTracks: Track[];
  onCreatePlaylist: (name: string, description: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onSelectTrack: (track: Track) => void;
}

export function LibraryView({
  playlists,
  allTracks,
  onCreatePlaylist,
  onDeletePlaylist,
  onSelectTrack,
}: LibraryViewProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed, description.trim() || 'Lista creada en SONORA TV.');
    setName('');
    setDescription('');
    setCreating(false);
  };

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white lg:text-4xl">
            Biblioteca
          </h1>
          <p className="mt-2 max-w-2xl text-base text-zinc-400">
            Organiza tus listas de reproducción locales. La estructura está preparada para sincronizarse en futuras versiones de Android TV.
          </p>
        </div>

        <button
          type="button"
          data-tv-item="true"
          onClick={() => setCreating((v) => !v)}
          className="tv-focusable tv-focusable-btn flex items-center gap-2 rounded-xl bg-[#e50914] px-5 py-3 text-sm font-semibold text-white hover:bg-[#f01722] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Nueva lista</span>
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="max-w-2xl space-y-4 rounded-2xl border border-white/[0.12] bg-[#111115] p-6"
        >
          <h2 className="font-display text-xl font-semibold text-white">
            Crear lista de reproducción
          </h2>
          <input
            type="text"
            data-tv-item="true"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre de la lista"
            className="tv-focusable w-full rounded-xl border border-white/[0.12] bg-[#0a0a0d] px-4 py-3 text-base text-white placeholder-zinc-500"
          />
          <input
            type="text"
            data-tv-item="true"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descripción opcional"
            className="tv-focusable w-full rounded-xl border border-white/[0.12] bg-[#0a0a0d] px-4 py-3 text-base text-white placeholder-zinc-500"
          />
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              data-tv-item="true"
              onClick={() => setCreating(false)}
              className="tv-focusable tv-focusable-btn rounded-xl bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/[0.12]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-tv-item="true"
              className="tv-focusable tv-focusable-btn rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200"
            >
              Guardar lista
            </button>
          </div>
        </form>
      )}

      {/* Playlists Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {playlists.map((playlist) => {
          const tracks = playlist.trackIds
            .map((id) => allTracks.find((t) => t.id === id))
            .filter((t): t is Track => Boolean(t));

          return (
            <div
              key={playlist.id}
              className="flex flex-col justify-between rounded-2xl bg-[#111115] p-6"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.07] text-white">
                    <ListMusic className="h-6 w-6 text-[#e50914]" />
                  </div>
                  <button
                    type="button"
                    data-tv-item="true"
                    onClick={() => onDeletePlaylist(playlist.id)}
                    aria-label={`Eliminar lista ${playlist.name}`}
                    className="tv-focusable tv-focusable-btn flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-white/[0.08] hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <h3 className="mt-5 font-display text-xl font-semibold text-white">
                  {playlist.name}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                  {playlist.description}
                </p>
              </div>

              <div className="mt-6 border-t border-white/[0.07] pt-4">
                <p className="font-mono-time text-xs text-zinc-500">
                  {tracks.length}{' '}
                  {tracks.length === 1 ? 'pista guardada' : 'pistas guardadas'}
                </p>
                {tracks.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {tracks.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        data-tv-item="true"
                        onClick={() => onSelectTrack(t)}
                        className="tv-focusable flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-white/[0.06]"
                      >
                        <CoverArt
                          src={t.coverUrl}
                          alt={t.title}
                          monogram={t.coverMonogram}
                          accent={t.coverAccent}
                          className="h-9 w-9 shrink-0 rounded-md"
                        />
                        <span className="truncate text-sm text-zinc-200">
                          {t.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
