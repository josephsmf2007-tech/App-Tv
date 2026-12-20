import { FormEvent, useEffect, useState } from 'react';
import { Heart, Loader2, Play, Search, X } from 'lucide-react';
import { searchMusic, SearchResultPayload } from '../../services/searchService';
import { Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface SearchViewProps {
  initialQuery?: string;
  catalog: Track[];
  favoriteIds: Set<string>;
  currentTrackId?: string;
  onSelectTrack: (track: Track) => void;
  onToggleFavorite: (track: Track) => void;
  onLoadDirectYouTube: (track: Track) => void;
}

export function SearchView({
  initialQuery = '',
  catalog,
  favoriteIds,
  currentTrackId,
  onSelectTrack,
  onToggleFavorite,
  onLoadDirectYouTube,
}: SearchViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResultPayload>({
    catalogMatches: catalog,
    directYouTubeTrack: null,
    requiresBackendApi: false,
  });

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const payload = await searchMusic(query, catalog);
      if (active) {
        setResults(payload);
        setLoading(false);
      }
    }, 260);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, catalog]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const payload = await searchMusic(query, catalog);
    setResults(payload);
    setLoading(false);
    if (payload.directYouTubeTrack) {
      onLoadDirectYouTube(payload.directYouTubeTrack);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-white lg:text-4xl">
          Buscar música
        </h1>
        <p className="mt-2 max-w-2xl text-base text-zinc-400">
          Filtra el catálogo de SONORA TV o pega cualquier enlace o ID de YouTube para reproducirlo al instante.
        </p>
      </div>

      {/* Search Form */}
      <form onSubmit={handleSubmit} className="relative max-w-3xl">
        <Search className="pointer-events-none absolute top-1/2 left-5 h-5 w-5 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          data-tv-item="true"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar canción, artista o pegar enlace de YouTube..."
          aria-label="Buscar canción, artista o enlace de YouTube"
          className="tv-focusable w-full rounded-2xl border border-white/[0.12] bg-[#121216] py-4 pr-14 pl-14 text-lg text-white placeholder-zinc-500 focus:border-white"
        />
        {loading ? (
          <Loader2 className="absolute top-1/2 right-5 h-5 w-5 -translate-y-1/2 animate-spin text-zinc-400" />
        ) : query ? (
          <button
            type="button"
            data-tv-item="true"
            onClick={() => setQuery('')}
            aria-label="Limpiar búsqueda"
            className="tv-focusable tv-focusable-btn absolute top-1/2 right-4 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </form>

      {/* Direct YouTube Match */}
      {results.directYouTubeTrack && (
        <section aria-label="Video de YouTube detectado" className="max-w-3xl">
          <h2 className="mb-3 font-display text-lg font-semibold text-white">
            Video real de YouTube detectado
          </h2>
          <button
            type="button"
            data-tv-item="true"
            onClick={() => onLoadDirectYouTube(results.directYouTubeTrack!)}
            className="tv-focusable tv-focusable-card flex w-full items-center gap-5 rounded-2xl border border-[#e50914]/40 bg-[#141419] p-4 text-left hover:bg-[#1a1a22]"
          >
            <CoverArt
              src={results.directYouTubeTrack.coverUrl}
              alt={results.directYouTubeTrack.title}
              monogram="YT"
              accent="#e50914"
              className="h-20 w-32 shrink-0 rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-xl font-semibold text-white">
                {results.directYouTubeTrack.title}
              </p>
              <p className="mt-1 truncate text-sm text-zinc-400">
                {results.directYouTubeTrack.artist} · ID {results.directYouTubeTrack.youtubeVideoId}
              </p>
              <p className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-[#e50914]">
                <Play className="h-4 w-4 fill-current" />
                <span>Reproducir ahora con YouTube IFrame API</span>
              </p>
            </div>
          </button>
        </section>
      )}

      {/* Results List */}
      <section aria-label="Resultados de búsqueda" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-white">
            {query.trim() ? 'Resultados en catálogo' : 'Catálogo disponible'}
          </h2>
          <span className="font-mono-time text-sm text-zinc-400">
            {results.catalogMatches.length}{' '}
            {results.catalogMatches.length === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>

        {results.catalogMatches.length === 0 ? (
          <div className="max-w-3xl rounded-2xl border border-white/[0.08] bg-[#111115] p-8">
            <p className="font-display text-lg font-medium text-white">
              Sin coincidencias en el catálogo local
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              La búsqueda abierta en el catálogo de YouTube se integrará en la siguiente fase. Mientras tanto, puedes pegar directamente cualquier enlace de YouTube o ID de 11 caracteres en el campo superior para reproducirlo de verdad.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
            {results.catalogMatches.map((track) => {
              const isCurrent = currentTrackId === track.id;
              const isFav = favoriteIds.has(track.id);
              return (
                <div
                  key={track.id}
                  className={`flex items-center gap-4 px-4 py-3 transition-colors ${
                    isCurrent ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    data-tv-item="true"
                    onClick={() => onSelectTrack(track)}
                    className="tv-focusable flex min-w-0 flex-1 items-center gap-4 rounded-xl p-1 text-left"
                  >
                    <CoverArt
                      src={track.coverUrl}
                      alt={track.title}
                      monogram={track.coverMonogram}
                      accent={track.coverAccent}
                      className="h-16 w-16 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-lg font-semibold text-white">
                        {track.title}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-zinc-400">
                        {track.artist}
                        {track.album ? ` · ${track.album}` : ''}
                      </p>
                    </div>
                    <div className="hidden shrink-0 items-center gap-6 pr-3 text-sm sm:flex">
                      <span
                        className={
                          track.youtubeVideoId ? 'text-red-400' : 'text-zinc-500'
                        }
                      >
                        {track.youtubeVideoId ? 'YouTube listo' : 'Sin vincular'}
                      </span>
                      <span className="font-mono-time w-20 text-right text-zinc-400">
                        {track.durationLabel || '--:--'}
                      </span>
                    </div>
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
                    className="tv-focusable tv-focusable-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                  >
                    <Heart
                      className={`h-5 w-5 ${
                        isFav ? 'fill-[#e50914] text-[#e50914]' : ''
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
