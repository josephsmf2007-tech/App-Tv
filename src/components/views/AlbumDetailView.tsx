import { ArrowLeft, Heart, ListPlus, Loader2, Play } from 'lucide-react';
import { AlbumDetail, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface AlbumDetailViewProps {
  detail: AlbumDetail | null;
  loading: boolean;
  error: string | null;
  currentTrackId?: string;
  resolvingTrackId?: string | null;
  favoriteIds: Set<string>;
  onBack: () => void;
  onSelectTrack: (track: Track, queueContext?: Track[]) => void;
  onToggleFavorite: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
}

export function AlbumDetailView({
  detail,
  loading,
  error,
  currentTrackId,
  resolvingTrackId,
  favoriteIds,
  onBack,
  onSelectTrack,
  onToggleFavorite,
  onAddToPlaylist,
}: AlbumDetailViewProps) {
  return (
    <div className="space-y-8 pb-10">
      <button
        type="button"
        data-tv-item="true"
        onClick={onBack}
        className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.06] px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-white/[0.12] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Volver a resultados</span>
      </button>

      {loading && (
        <div className="flex items-center gap-3 rounded-2xl bg-[#111115] p-8 text-zinc-300">
          <Loader2 className="h-5 w-5 animate-spin text-[#e50914]" />
          <span>Cargando portada y lista de canciones...</span>
        </div>
      )}

      {!loading && error && (
        <div className="max-w-2xl rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200">
          {error}
        </div>
      )}

      {!loading && !error && detail && (
        <>
          {/* Album / EP / Single Hero Header */}
          <section className="flex flex-col items-start gap-7 rounded-2xl bg-[#111115] p-7 md:flex-row md:items-end lg:p-9">
            <CoverArt
              src={detail.album.coverUrl}
              alt={detail.album.title}
              monogram={detail.album.coverMonogram}
              accent={detail.album.coverAccent}
              className="aspect-square w-52 shrink-0 rounded-2xl shadow-2xl lg:w-60"
            />
            <div className="min-w-0 flex-1 space-y-2.5">
              <p className="text-sm font-medium text-zinc-400">
                {detail.album.releaseType || 'Álbum'}
                <span aria-hidden="true"> · </span>
                <span>{detail.album.genre}</span>
              </p>
              <h1
                className="font-display text-3xl font-bold leading-tight tracking-tight text-white lg:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                {detail.album.title}
              </h1>
              <p className="text-base text-zinc-300">
                <span className="font-semibold text-white">{detail.album.artist}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-time">{detail.album.year}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-time">
                  {detail.tracks.length}{' '}
                  {detail.tracks.length === 1 ? 'canción' : 'canciones'}
                </span>
              </p>

              {detail.tracks.length > 0 && (
                <div className="pt-4">
                  <button
                    type="button"
                    data-tv-item="true"
                    onClick={() => onSelectTrack(detail.tracks[0], detail.tracks)}
                    className="tv-focusable tv-focusable-btn inline-flex items-center gap-2.5 rounded-xl bg-[#e50914] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#f01722]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Reproducir {detail.album.releaseType || 'lanzamiento'}</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Official Tracklist */}
          <section aria-label="Lista de canciones" className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
            {detail.tracks.map((track, idx) => {
              const isCurrent = currentTrackId === track.id;
              const isResolving = resolvingTrackId === track.id;
              const isFav = favoriteIds.has(track.id);

              return (
                <div
                  key={track.id}
                  className={`flex items-center gap-3 px-5 py-3.5 transition-colors ${
                    isCurrent ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    data-tv-item="true"
                    onClick={() => onSelectTrack(track, detail.tracks)}
                    className="tv-focusable flex min-w-0 flex-1 items-center gap-4 rounded-xl p-1 text-left"
                  >
                    <span className="font-mono-time w-7 shrink-0 text-center text-sm text-zinc-500">
                      {isResolving ? (
                        <Loader2 className="mx-auto h-4 w-4 animate-spin text-[#e50914]" />
                      ) : (
                        track.trackNumber || idx + 1
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-base font-semibold text-white lg:text-lg">
                        {track.title}
                      </p>
                      <p className="truncate text-sm text-zinc-400">
                        {track.artist}
                      </p>
                    </div>
                    <span className="font-mono-time shrink-0 pr-3 text-sm text-zinc-400">
                      {track.durationLabel || '--:--'}
                    </span>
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
            })}
          </section>
        </>
      )}
    </div>
  );
}
