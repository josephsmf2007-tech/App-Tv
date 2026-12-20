import { Heart, Play } from 'lucide-react';
import { Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface FavoritesViewProps {
  favorites: Track[];
  currentTrackId?: string;
  onSelectTrack: (track: Track) => void;
  onToggleFavorite: (track: Track) => void;
  onGoToHome: () => void;
}

export function FavoritesView({
  favorites,
  currentTrackId,
  onSelectTrack,
  onToggleFavorite,
  onGoToHome,
}: FavoritesViewProps) {
  return (
    <div className="space-y-8 pb-10">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-white lg:text-4xl">
          Favoritos
        </h1>
        <p className="mt-2 max-w-2xl text-base text-zinc-400">
          Tus canciones y videos de YouTube guardados localmente en este dispositivo.
        </p>
      </div>

      {favorites.length === 0 ? (
        <div className="max-w-2xl rounded-2xl border border-white/[0.08] bg-[#111115] p-8">
          <Heart className="h-9 w-9 text-zinc-500" strokeWidth={1.6} />
          <h2 className="mt-4 font-display text-xl font-semibold text-white">
            Aún no tienes favoritos
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
            Marca el icono de corazón en cualquier canción del inicio, buscador o reproductor para acceder a ella rápido con tu control remoto.
          </p>
          <button
            type="button"
            data-tv-item="true"
            onClick={onGoToHome}
            className="tv-focusable tv-focusable-btn mt-6 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black hover:bg-zinc-200"
          >
            Explorar inicio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-5">
          {favorites.map((track) => {
            const isCurrent = currentTrackId === track.id;
            return (
              <div
                key={track.id}
                className={`flex flex-col rounded-2xl p-3 ${
                  isCurrent ? 'bg-white/[0.10]' : 'bg-[#111115]'
                }`}
              >
                <button
                  type="button"
                  data-tv-item="true"
                  onClick={() => onSelectTrack(track)}
                  className="tv-focusable tv-focusable-card group relative overflow-hidden rounded-xl text-left"
                >
                  <CoverArt
                    src={track.coverUrl}
                    alt={track.title}
                    monogram={track.coverMonogram}
                    accent={track.coverAccent}
                    className="aspect-square w-full"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-opacity group-hover:bg-black/35 group-hover:opacity-100">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </div>
                </button>
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-semibold text-white">
                      {track.title}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-zinc-400">
                      {track.artist}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-tv-item="true"
                    onClick={() => onToggleFavorite(track)}
                    aria-label={`Quitar ${track.title} de favoritos`}
                    className="tv-focusable tv-focusable-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#e50914] hover:bg-white/[0.08]"
                  >
                    <Heart className="h-4 w-4 fill-current" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
