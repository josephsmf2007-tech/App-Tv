import { FormEvent, useState } from 'react';
import {
  ArrowLeft,
  ListMusic,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { Playlist, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface LibraryViewProps {
  playlists: Playlist[];
  allTracks: Track[];
  onCreatePlaylist: (name: string, description: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onSelectTrack: (track: Track, queueContext?: Track[]) => void;
  onPlayPlaylist: (tracks: Track[]) => void;
}

export function LibraryView({
  playlists,
  allTracks,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveTrackFromPlaylist,
  onSelectTrack,
  onPlayPlaylist,
}: LibraryViewProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  const selectedPlaylist = selectedPlaylistId
    ? playlists.find((p) => p.id === selectedPlaylistId) || null
    : null;

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed, description.trim() || 'Lista creada en SONORA TV.');
    setName('');
    setDescription('');
    setCreating(false);
  };

  if (selectedPlaylist) {
    const tracks = selectedPlaylist.trackIds
      .map((id) => allTracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));

    return (
      <div className="space-y-8 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              data-tv-item="true"
              onClick={() => setSelectedPlaylistId(null)}
              className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.06] px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-white/[0.12] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Volver a listas</span>
            </button>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white lg:text-4xl">
              {selectedPlaylist.name}
            </h1>
            <p className="max-w-2xl text-base text-zinc-400">
              {selectedPlaylist.description} ·{' '}
              <span className="font-mono-time">
                {tracks.length} {tracks.length === 1 ? 'pista' : 'pistas'}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              data-tv-item="true"
              disabled={tracks.length === 0}
              onClick={() => onPlayPlaylist(tracks)}
              className="tv-focusable tv-focusable-btn flex items-center gap-2 rounded-xl bg-[#e50914] px-6 py-3 text-sm font-semibold text-white hover:bg-[#f01722] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Reproducir lista</span>
            </button>
            <button
              type="button"
              data-tv-item="true"
              onClick={() => {
                onDeletePlaylist(selectedPlaylist.id);
                setSelectedPlaylistId(null);
              }}
              aria-label={`Eliminar lista ${selectedPlaylist.name}`}
              className="tv-focusable tv-focusable-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.07] text-zinc-400 hover:bg-red-500/20 hover:text-red-400"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          </div>
        </div>

        {tracks.length === 0 ? (
          <div className="max-w-2xl rounded-2xl border border-white/[0.08] bg-[#111115] p-8">
            <ListMusic className="h-8 w-8 text-zinc-500" />
            <h2 className="mt-4 font-display text-xl font-semibold text-white">
              Esta lista todavía está vacía
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              Usa el botón de añadir a lista en Buscar o en el reproductor para guardar tus canciones y videos aquí.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
            {tracks.map((track) => (
              <div
                key={track.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.04]"
              >
                <button
                  type="button"
                  data-tv-item="true"
                  onClick={() => onSelectTrack(track, tracks)}
                  className="tv-focusable flex min-w-0 flex-1 items-center gap-4 rounded-xl p-1 text-left"
                >
                  <CoverArt
                    src={track.coverUrl}
                    alt={track.title}
                    monogram={track.coverMonogram}
                    accent={track.coverAccent}
                    className={track.releaseType === 'Video' ? 'h-14 w-24 shrink-0 rounded-lg' : 'h-14 w-14 shrink-0 rounded-xl'}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-semibold text-white">
                      {track.title}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-zinc-400">
                      {track.artist}
                    </p>
                  </div>
                  <span className="font-mono-time hidden pr-2 text-sm text-zinc-400 sm:inline">
                    {track.durationLabel || '--:--'}
                  </span>
                </button>
                <button
                  type="button"
                  data-tv-item="true"
                  onClick={() => onRemoveTrackFromPlaylist(selectedPlaylist.id, track.id)}
                  aria-label={`Quitar ${track.title} de la lista`}
                  className="tv-focusable tv-focusable-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-white/[0.08] hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white lg:text-4xl">
            Biblioteca
          </h1>
          <p className="mt-2 max-w-2xl text-base text-zinc-400">
            Organiza tus listas de reproducción locales y reprodúcelas en cola sin interrupciones.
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
          const leadCover = tracks[0]?.coverUrl;

          return (
            <div
              key={playlist.id}
              className="flex flex-col justify-between rounded-2xl bg-[#111115] p-6"
            >
              <button
                type="button"
                data-tv-item="true"
                onClick={() => setSelectedPlaylistId(playlist.id)}
                className="tv-focusable tv-focusable-card rounded-xl p-1 text-left"
              >
                <div className="flex items-center gap-4">
                  {leadCover ? (
                    <CoverArt
                      src={leadCover}
                      alt={playlist.name}
                      monogram="PL"
                      accent="#e50914"
                      className="h-16 w-16 shrink-0 rounded-xl"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-white">
                      <ListMusic className="h-7 w-7 text-[#e50914]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-xl font-semibold text-white">
                      {playlist.name}
                    </h3>
                    <p className="font-mono-time mt-0.5 text-xs text-zinc-400">
                      {tracks.length}{' '}
                      {tracks.length === 1 ? 'pista guardada' : 'pistas guardadas'}
                    </p>
                  </div>
                </div>
                <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-zinc-400">
                  {playlist.description}
                </p>
              </button>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                <button
                  type="button"
                  data-tv-item="true"
                  onClick={() => setSelectedPlaylistId(playlist.id)}
                  className="tv-focusable tv-focusable-btn rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white"
                >
                  Abrir lista
                </button>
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
            </div>
          );
        })}
      </div>
    </div>
  );
}
