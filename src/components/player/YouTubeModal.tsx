import { FormEvent, useState } from 'react';
import { Loader2, Play, X } from 'lucide-react';
import {
  extractYouTubeVideoId,
  fetchYouTubeOEmbed,
  getYouTubeThumbnailUrl,
} from '../../services/youtubeApi';
import { Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface YouTubeModalProps {
  targetTrack: Track | null;
  onClose: () => void;
  onLoadYouTubeTrack: (track: Track, linkToCatalogId?: string) => void;
}

export function YouTubeModal({
  targetTrack,
  onClose,
  onLoadYouTubeTrack,
}: YouTubeModalProps) {
  const [inputValue, setInputValue] = useState(targetTrack?.youtubeUrl || '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const videoId = extractYouTubeVideoId(inputValue);
    if (!videoId) {
      setError('Ingresa un enlace válido de YouTube o un ID de 11 caracteres.');
      return;
    }

    setError(null);
    setLoading(true);
    const meta = await fetchYouTubeOEmbed(videoId);
    setLoading(false);

    // Keep official square album cover, title, and artist when linking a real catalog song
    const hasOfficialCover = Boolean(targetTrack?.coverUrl && !targetTrack.coverUrl.includes('ytimg.com'));

    const newTrack: Track = {
      id: targetTrack ? targetTrack.id : `yt-${videoId}`,
      title: targetTrack?.title || meta?.title || `Video de YouTube (${videoId})`,
      artist: targetTrack?.artist || meta?.author_name || 'YouTube',
      album: targetTrack?.album || 'YouTube Video',
      collectionId: targetTrack?.collectionId,
      releaseType: targetTrack?.releaseType || 'Video',
      year: targetTrack?.year,
      durationSec: targetTrack?.durationSec ?? null,
      durationLabel: targetTrack?.durationLabel || 'Según reproductor',
      coverUrl: hasOfficialCover
        ? targetTrack?.coverUrl
        : meta?.thumbnail_url || getYouTubeThumbnailUrl(videoId),
      coverAccent: targetTrack?.coverAccent || '#e50914',
      coverMonogram: targetTrack?.coverMonogram || 'YT',
      genre: targetTrack?.genre || 'YouTube',
      source: 'youtube',
      youtubeVideoId: videoId,
      youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
      addedAt: Date.now(),
    };

    onLoadYouTubeTrack(newTrack, targetTrack?.id);
    onClose();
  };

  return (
    <div
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="yt-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-white/[0.12] bg-[#121216] p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="yt-modal-title"
              className="font-display text-2xl font-semibold text-white"
            >
              {targetTrack ? 'Vincular audio de YouTube' : 'Reproducir desde YouTube'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              {targetTrack
                ? 'Pega el enlace o ID de YouTube para esta canción. Conservaremos su portada oficial de álbum/single en SONORA TV.'
                : 'Pega un enlace o identificador real de YouTube para cargarlo directamente con YouTube IFrame Player API.'}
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

        {targetTrack && (
          <div className="mt-6 flex items-center gap-4 rounded-xl bg-white/[0.04] p-3.5">
            <CoverArt
              src={targetTrack.coverUrl}
              alt={targetTrack.title}
              monogram={targetTrack.coverMonogram}
              accent={targetTrack.coverAccent}
              className="h-16 w-16 shrink-0 rounded-xl"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold text-white">{targetTrack.title}</p>
              <p className="mt-0.5 truncate text-xs text-zinc-400">
                {targetTrack.artist}
                {targetTrack.album ? ` · ${targetTrack.album}` : ''}
                {targetTrack.releaseType ? ` · ${targetTrack.releaseType}` : ''}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="youtube-url-input"
              className="mb-2 block text-sm font-medium text-zinc-300"
            >
              Enlace o ID de YouTube
            </label>
            <input
              id="youtube-url-input"
              data-tv-item="true"
              type="text"
              autoFocus
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://www.youtube.com/watch?v=... o ID de 11 caracteres"
              className="tv-focusable w-full rounded-xl border border-white/[0.12] bg-[#0a0a0d] px-4 py-3.5 text-base text-white placeholder-zinc-500 focus:border-white"
            />
            {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              data-tv-item="true"
              onClick={onClose}
              className="tv-focusable tv-focusable-btn rounded-xl bg-white/[0.06] px-5 py-3 text-sm font-medium text-zinc-200 hover:bg-white/[0.12]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-tv-item="true"
              disabled={loading}
              className="tv-focusable tv-focusable-btn flex items-center gap-2 rounded-xl bg-[#e50914] px-6 py-3 text-sm font-semibold text-white hover:bg-[#f01722] disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              <span>{loading ? 'Consultando' : 'Cargar y reproducir'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
