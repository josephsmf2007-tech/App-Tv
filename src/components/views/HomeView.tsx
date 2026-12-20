import { Heart, Play, Search } from 'lucide-react';
import { FEATURED_HERO } from '../../data/catalog';
import { Album, Artist, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface HomeViewProps {
  recommendedTracks: Track[];
  artists: Artist[];
  albums: Album[];
  recentTracks: Track[];
  currentTrackId?: string;
  favoriteIds: Set<string>;
  onSelectTrack: (track: Track) => void;
  onToggleFavorite: (track: Track) => void;
  onSelectArtist: (artist: Artist) => void;
  onSelectAlbum: (album: Album) => void;
  onOpenSearch: () => void;
  onOpenYouTubeLoader: () => void;
}

export function HomeView({
  recommendedTracks,
  artists,
  albums,
  recentTracks,
  currentTrackId,
  favoriteIds,
  onSelectTrack,
  onToggleFavorite,
  onSelectArtist,
  onSelectAlbum,
  onOpenSearch,
  onOpenYouTubeLoader,
}: HomeViewProps) {
  return (
    <div className="space-y-12 pb-10">
      {/* Hero Banner */}
      <section className="relative min-h-[340px] w-full overflow-hidden rounded-2xl bg-[#111115] lg:min-h-[380px]">
        <img
          src={FEATURED_HERO.backdropUrl}
          alt={FEATURED_HERO.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070709] via-[#070709]/80 to-[#070709]/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070709] via-transparent to-transparent" />

        <div className="relative z-10 flex h-full min-h-[340px] max-w-2xl flex-col justify-end p-8 lg:min-h-[380px] lg:p-11">
          <p className="text-sm font-medium text-zinc-300">{FEATURED_HERO.kicker}</p>
          <h1
            className="mt-2 font-display text-4xl font-bold leading-[1.08] tracking-tight text-white lg:text-5xl"
            style={{ textWrap: 'balance' }}
          >
            {FEATURED_HERO.title}
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-zinc-300">
            {FEATURED_HERO.subtitle}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <button
              type="button"
              data-tv-item="true"
              onClick={onOpenYouTubeLoader}
              className="tv-focusable tv-focusable-btn flex items-center gap-2.5 rounded-xl bg-[#e50914] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#f01722] whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Reproducir enlace de YouTube</span>
            </button>
            <button
              type="button"
              data-tv-item="true"
              onClick={onOpenSearch}
              className="tv-focusable tv-focusable-btn flex items-center gap-2.5 rounded-xl bg-white/[0.12] px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/[0.20] whitespace-nowrap shrink-0"
            >
              <Search className="h-4 w-4" />
              <span>Buscar música</span>
            </button>
          </div>
        </div>
      </section>

      {/* Canciones recomendadas */}
      <section aria-labelledby="section-recomendadas">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2
            id="section-recomendadas"
            className="font-display text-2xl font-semibold tracking-tight text-white"
          >
            Canciones recomendadas
          </h2>
          <p className="text-sm text-zinc-400">
            Selecciona una canción para reproducir al instante
          </p>
        </div>

        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-6">
          {recommendedTracks.map((track) => {
            const isCurrent = currentTrackId === track.id;
            const isFav = favoriteIds.has(track.id);
            return (
              <div key={track.id} className="group flex flex-col">
                <button
                  type="button"
                  data-tv-item="true"
                  onClick={() => onSelectTrack(track)}
                  className={`tv-focusable tv-focusable-card flex flex-col rounded-2xl p-3 text-left transition-colors ${
                    isCurrent
                      ? 'bg-white/[0.10]'
                      : 'bg-[#111115] hover:bg-[#18181f]'
                  }`}
                >
                  <div className="relative w-full overflow-hidden rounded-xl">
                    <CoverArt
                      src={track.coverUrl}
                      alt={track.title}
                      monogram={track.coverMonogram}
                      accent={track.coverAccent}
                      className="aspect-square w-full"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover:bg-black/35 group-hover:opacity-100">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg">
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      </span>
                    </div>
                  </div>
                  <h3 className="mt-3.5 truncate font-display text-base font-semibold text-white">
                    {track.title}
                  </h3>
                  <p className="mt-0.5 truncate text-sm text-zinc-400">
                    {track.artist}
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-500">
                    <span className={track.youtubeVideoId ? 'text-red-400' : ''}>
                      {track.youtubeVideoId ? 'Listo' : 'Disponible'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{track.genre}</span>
                  </p>
                </button>
                <div className="mt-1.5 flex items-center justify-end px-1">
                  <button
                    type="button"
                    data-tv-item="true"
                    onClick={() => onToggleFavorite(track)}
                    aria-label={
                      isFav
                        ? `Quitar ${track.title} de favoritos`
                        : `Guardar ${track.title} en favoritos`
                    }
                    className="tv-focusable tv-focusable-btn flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-white/[0.08] hover:text-white"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        isFav ? 'fill-[#e50914] text-[#e50914]' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Artistas */}
      <section aria-labelledby="section-artistas">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2
            id="section-artistas"
            className="font-display text-2xl font-semibold tracking-tight text-white"
          >
            Artistas
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-6">
          {artists.map((artist) => (
            <button
              key={artist.id}
              type="button"
              data-tv-item="true"
              onClick={() => onSelectArtist(artist)}
              className="tv-focusable tv-focusable-card flex flex-col items-center rounded-2xl bg-[#111115] p-5 text-center hover:bg-[#18181f]"
            >
              <CoverArt
                src={artist.coverUrl}
                alt={artist.name}
                monogram={artist.initials}
                accent={artist.coverAccent}
                rounded="circle"
                className="aspect-square w-full max-w-[144px]"
              />
              <h3 className="mt-4 w-full truncate font-display text-base font-semibold text-white">
                {artist.name}
              </h3>
              <p className="mt-0.5 w-full truncate text-xs text-zinc-400">
                {artist.role}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Álbumes */}
      <section aria-labelledby="section-albumes">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2
            id="section-albumes"
            className="font-display text-2xl font-semibold tracking-tight text-white"
          >
            Álbumes
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-6">
          {albums.map((album) => (
            <button
              key={album.id}
              type="button"
              data-tv-item="true"
              onClick={() => onSelectAlbum(album)}
              className="tv-focusable tv-focusable-card flex flex-col rounded-2xl bg-[#111115] p-3 text-left hover:bg-[#18181f]"
            >
              <CoverArt
                src={album.coverUrl}
                alt={album.title}
                monogram={album.coverMonogram}
                accent={album.coverAccent}
                className="aspect-square w-full"
              />
              <h3 className="mt-3.5 truncate font-display text-base font-semibold text-white">
                {album.title}
              </h3>
              <p className="mt-0.5 truncate text-sm text-zinc-400">
                {album.artist}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                <span>{album.year}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-time">{album.trackCount} pistas</span>
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Música reciente */}
      <section aria-labelledby="section-reciente">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2
            id="section-reciente"
            className="font-display text-2xl font-semibold tracking-tight text-white"
          >
            Música reciente
          </h2>
        </div>

        {recentTracks.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#111115] p-7 md:flex-row md:items-center">
            <div>
              <h3 className="font-display text-lg font-medium text-white">
                Tu historial está vacío
              </h3>
              <p className="mt-1 text-sm text-zinc-400">
                Los videos y canciones reales que reproduzcas desde YouTube aparecerán automáticamente aquí.
              </p>
            </div>
            <button
              type="button"
              data-tv-item="true"
              onClick={onOpenYouTubeLoader}
              className="tv-focusable tv-focusable-btn rounded-xl bg-white/[0.10] px-5 py-3 text-sm font-semibold text-white hover:bg-white/[0.18] whitespace-nowrap shrink-0"
            >
              Cargar primer video
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {recentTracks.slice(0, 6).map((track) => (
              <button
                key={`recent-${track.id}`}
                type="button"
                data-tv-item="true"
                onClick={() => onSelectTrack(track)}
                className="tv-focusable tv-focusable-card flex items-center gap-4 rounded-xl bg-[#111115] p-3 text-left hover:bg-[#18181f]"
              >
                <CoverArt
                  src={track.coverUrl}
                  alt={track.title}
                  monogram={track.coverMonogram}
                  accent={track.coverAccent}
                  className="h-16 w-16 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base font-semibold text-white">
                    {track.title}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-zinc-400">
                    {track.artist}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {track.releaseType === 'Video' ? 'Video oficial' : 'Audio · YouTube'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
