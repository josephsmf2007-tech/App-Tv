import { useEffect, useState } from 'react';
import { ArrowLeft, Heart, ListPlus, Loader2, Play } from 'lucide-react';
import { searchYouTubeVideos } from '../../services/searchService';
import { Album, ArtistDetail, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface ArtistDetailViewProps {
  detail: ArtistDetail | null;
  loading: boolean;
  error: string | null;
  currentTrackId?: string;
  resolvingTrackId?: string | null;
  favoriteIds: Set<string>;
  onBack: () => void;
  onSelectTrack: (track: Track, queueContext?: Track[]) => void;
  onSelectAlbum: (album: Album) => void;
  onToggleFavorite: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
}

export function ArtistDetailView({
  detail,
  loading,
  error,
  currentTrackId,
  resolvingTrackId,
  favoriteIds,
  onBack,
  onSelectTrack,
  onSelectAlbum,
  onToggleFavorite,
  onAddToPlaylist,
}: ArtistDetailViewProps) {
  const [showAllSongs, setShowAllSongs] = useState(false);
  const [ytTracks, setYtTracks] = useState<Track[]>([]);
  const [ytNextPageToken, setYtNextPageToken] = useState<string | null>(null);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytLoadingMore, setYtLoadingMore] = useState(false);

  const artistId = detail?.artist.id;
  const artistName = detail?.artist.name;
  const artistChannelId = detail?.artist.channelId;
  const hasCatalogArtist = Boolean(detail?.artist.artistId);

  useEffect(() => {
    setShowAllSongs(false);
    setYtTracks([]);
    setYtNextPageToken(null);

    if (!artistId || (!artistName && !artistChannelId)) {
      setYtLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setYtLoading(true);

    const queryToUse = !hasCatalogArtist && artistChannelId ? '' : artistName || '';
    const channelToUse = !hasCatalogArtist ? artistChannelId : undefined;

    void (async () => {
      try {
        const res = await searchYouTubeVideos(queryToUse, controller.signal, 40, undefined, channelToUse);
        if (!active) return;
        if (res.results.length > 0 || !channelToUse || !artistName) {
          setYtTracks(res.results);
          setYtNextPageToken(res.nextPageToken);
          return;
        }
        const fallback = await searchYouTubeVideos(artistName, controller.signal, 25);
        if (!active) return;
        setYtTracks(fallback.results);
        setYtNextPageToken(fallback.nextPageToken);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (channelToUse && artistName && active) {
          try {
            const fallback = await searchYouTubeVideos(artistName, controller.signal, 25);
            if (!active) return;
            setYtTracks(fallback.results);
            setYtNextPageToken(fallback.nextPageToken);
          } catch {
            // Leave empty gracefully
          }
        }
      } finally {
        if (active) setYtLoading(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [artistId, artistName, artistChannelId, hasCatalogArtist]);

  const handleLoadMoreYouTube = async () => {
    if ((!artistName && !artistChannelId) || !ytNextPageToken || ytLoadingMore) return;
    setYtLoadingMore(true);
    try {
      const queryToUse = !hasCatalogArtist && artistChannelId ? '' : artistName || '';
      const channelToUse = !hasCatalogArtist ? artistChannelId : undefined;
      const page = await searchYouTubeVideos(queryToUse, undefined, 40, ytNextPageToken, channelToUse);
      setYtTracks((prev) => {
        const map = new Map<string, Track>();
        for (const t of [...prev, ...page.results]) {
          if (!map.has(t.id)) map.set(t.id, t);
        }
        return Array.from(map.values());
      });
      setYtNextPageToken(page.nextPageToken);
    } finally {
      setYtLoadingMore(false);
    }
  };

  const renderReleaseSection = (title: string, items: Album[]) => {
    if (items.length === 0) return null;
    return (
      <section aria-label={title} className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold text-white">
            {title}
          </h2>
          <span className="font-mono-time text-sm text-zinc-400">
            {items.length}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-6">
          {items.map((album) => (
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
                className="aspect-square w-full rounded-xl"
              />
              <h3 className="mt-3.5 truncate font-display text-base font-semibold text-white">
                {album.title}
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                <span className="font-mono-time">{album.year}</span>
                <span aria-hidden="true"> · </span>
                <span>{album.releaseType || 'Álbum'}</span>
                {album.trackCount > 1 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-time">{album.trackCount} pistas</span>
                  </>
                )}
              </p>
            </button>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-10 pb-10">
      <button
        type="button"
        data-tv-item="true"
        onClick={onBack}
        className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.06] px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-white/[0.12] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Volver a buscar</span>
      </button>

      {loading && (
        <div className="flex items-center gap-3 rounded-2xl bg-[#111115] p-8 text-zinc-300">
          <Loader2 className="h-5 w-5 animate-spin text-[#e50914]" />
          <span>Cargando discografía oficial...</span>
        </div>
      )}

      {!loading && error && (
        <div className="max-w-2xl rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200">
          {error}
        </div>
      )}

      {!loading && !error && detail && (
        <>
          {/* Artist Hero Banner */}
          <section className="relative overflow-hidden rounded-2xl bg-[#111115] p-7 lg:p-10">
            {detail.artist.coverUrl && (
              <>
                <img
                  src={detail.artist.coverUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-2xl"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0a0a0e] via-[#0a0a0e]/80 to-transparent" />
              </>
            )}

            <div className="relative z-10 flex flex-col items-start gap-7 md:flex-row md:items-end">
              <CoverArt
                src={detail.artist.coverUrl}
                alt={detail.artist.name}
                monogram={detail.artist.initials}
                accent={detail.artist.coverAccent}
                rounded="circle"
                className="aspect-square w-40 shrink-0 shadow-2xl lg:w-48"
              />

              <div className="min-w-0 flex-1 space-y-2.5">
                <p className="text-sm font-medium text-zinc-400">
                  {detail.artist.source === 'youtube' ? 'YouTube Music' : 'Artista oficial'} · {detail.artist.role}
                </p>
                <h1 className="font-display text-4xl font-bold tracking-tight text-white lg:text-6xl">
                  {detail.artist.name}
                </h1>
                {detail.artist.artistId ? (
                  <p className="text-sm text-zinc-300">
                    <span className="font-mono-time">{detail.albums.length}</span> álbumes
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-time">{detail.eps.length}</span> EPs
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-time">{detail.singles.length}</span> singles
                  </p>
                ) : (
                  <p className="text-sm text-zinc-300">
                    {detail.artist.trackCountLabel}
                  </p>
                )}

                {(detail.topSongs.length > 0 || ytTracks.length > 0) && (
                  <div className="pt-3">
                    <button
                      type="button"
                      data-tv-item="true"
                      onClick={() =>
                        detail.topSongs.length > 0
                          ? onSelectTrack(detail.topSongs[0], detail.topSongs)
                          : onSelectTrack(ytTracks[0], ytTracks)
                      }
                      className="tv-focusable tv-focusable-btn inline-flex items-center gap-2.5 rounded-xl bg-[#e50914] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#f01722]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>
                        {detail.topSongs.length > 0 ? 'Reproducir populares' : 'Reproducir'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Popular Songs */}
          {detail.topSongs.length > 0 && (
            <section aria-label="Canciones populares" className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-white">
                  Canciones populares
                </h2>
                <span className="font-mono-time text-sm text-zinc-400">
                  {detail.topSongs.length}
                </span>
              </div>
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
                {(showAllSongs ? detail.topSongs : detail.topSongs.slice(0, 10)).map((track) => {
                  const isCurrent = currentTrackId === track.id;
                  const isResolving = resolvingTrackId === track.id;
                  const isFav = favoriteIds.has(track.id);
                  return (
                    <div
                      key={track.id}
                      className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                        isCurrent ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <button
                        type="button"
                        data-tv-item="true"
                        onClick={() => onSelectTrack(track, detail.topSongs)}
                        className="tv-focusable flex min-w-0 flex-1 items-center gap-4 rounded-xl p-1 text-left"
                      >
                        <div className="relative shrink-0">
                          <CoverArt
                            src={track.coverUrl}
                            alt={track.title}
                            monogram={track.coverMonogram}
                            accent={track.coverAccent}
                            className="h-14 w-14 rounded-xl"
                          />
                          {isResolving && (
                            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/65">
                              <Loader2 className="h-5 w-5 animate-spin text-[#e50914]" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-base font-semibold text-white lg:text-lg">
                            {track.title}
                          </p>
                          <p className="truncate text-sm text-zinc-400">
                            {track.album || detail.artist.name}
                            {track.year ? ` · ${track.year}` : ''}
                          </p>
                        </div>
                        <span className="font-mono-time hidden pr-2 text-sm text-zinc-400 sm:inline">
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
              </div>
              {detail.topSongs.length > 10 && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    data-tv-item="true"
                    onClick={() => setShowAllSongs((prev) => !prev)}
                    className="tv-focusable tv-focusable-btn rounded-xl bg-white/[0.08] px-6 py-3 text-sm font-medium text-white hover:bg-white/[0.14]"
                  >
                    {showAllSongs
                      ? 'Mostrar menos'
                      : `Ver todas las canciones (${detail.topSongs.length})`}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Complete Discography Sections */}
          {renderReleaseSection('Álbumes', detail.albums)}
          {renderReleaseSection('EPs', detail.eps)}
          {renderReleaseSection('Singles', detail.singles)}

          {/* YouTube Music Repertoire */}
          {(ytLoading || ytTracks.length > 0) && (
            <section aria-label="Videos y repertorio en YouTube Music" className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-white">
                  Videos y repertorio en YouTube Music
                </h2>
                {ytTracks.length > 0 && (
                  <span className="font-mono-time text-sm text-zinc-400">
                    {ytTracks.length}
                  </span>
                )}
              </div>

              {ytLoading && ytTracks.length === 0 ? (
                <div className="flex items-center gap-3 rounded-2xl bg-[#111115] p-6 text-sm text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin text-[#e50914]" />
                  <span>Cargando repertorio de YouTube Music...</span>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#111115]">
                    {ytTracks.map((track) => {
                      const isCurrent = currentTrackId === track.id;
                      const isResolving = resolvingTrackId === track.id;
                      const isFav = favoriteIds.has(track.id);
                      const isVideo = track.releaseType === 'Video';
                      return (
                        <div
                          key={track.id}
                          className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                            isCurrent ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <button
                            type="button"
                            data-tv-item="true"
                            onClick={() => onSelectTrack(track, ytTracks)}
                            className="tv-focusable flex min-w-0 flex-1 items-center gap-4 rounded-xl p-1 text-left"
                          >
                            <div className="relative shrink-0">
                              <CoverArt
                                src={track.coverUrl}
                                alt={track.title}
                                monogram={track.coverMonogram}
                                accent={track.coverAccent}
                                className={isVideo ? 'h-16 w-28 rounded-lg' : 'h-14 w-14 rounded-xl'}
                              />
                              {isResolving && (
                                <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/65">
                                  <Loader2 className="h-5 w-5 animate-spin text-[#e50914]" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-display text-base font-semibold text-white lg:text-lg">
                                {track.title}
                              </p>
                              <p className="truncate text-sm text-zinc-400">
                                {track.artist}
                                {track.year ? ` · ${track.year}` : ''}
                              </p>
                            </div>
                            <span className="hidden shrink-0 pr-2 text-sm text-zinc-400 md:inline">
                              {track.releaseType || (isVideo ? 'Video' : 'Canción')}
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
                  </div>

                  {ytNextPageToken && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        data-tv-item="true"
                        disabled={ytLoadingMore}
                        onClick={() => void handleLoadMoreYouTube()}
                        className="tv-focusable tv-focusable-btn inline-flex items-center gap-2 rounded-xl bg-white/[0.08] px-6 py-3 text-sm font-medium text-white hover:bg-white/[0.14] disabled:opacity-60"
                      >
                        {ytLoadingMore && (
                          <Loader2 className="h-4 w-4 animate-spin text-[#e50914]" />
                        )}
                        <span>
                          {ytLoadingMore
                            ? 'Cargando repertorio...'
                            : 'Cargar más de YouTube Music'}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {!ytLoading &&
            detail.topSongs.length === 0 &&
            detail.albums.length === 0 &&
            detail.eps.length === 0 &&
            detail.singles.length === 0 &&
            ytTracks.length === 0 && (
              <div className="max-w-2xl rounded-2xl border border-white/[0.08] bg-[#111115] p-6 text-sm text-zinc-400">
                No se encontraron pistas ni videos públicos insertables para este artista en YouTube Music.
              </div>
            )}
        </>
      )}
    </div>
  );
}
