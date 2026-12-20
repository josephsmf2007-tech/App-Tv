/**
 * Utilidades reales para YouTube IFrame Player API.
 * Sin simulación de audio ni archivos MP3 falsos.
 */

export const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`
    );
    const host = parsed.hostname.replace(/^www\./, '').replace(/^m\./, '');

    if (host === 'youtu.be') {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0];
      return candidate && YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
    }

    if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = parsed.searchParams.get('v');
      if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

      const segments = parsed.pathname.split('/').filter(Boolean);
      const embedIdx = segments.findIndex((s) => s === 'embed' || s === 'shorts' || s === 'live');
      if (embedIdx !== -1 && segments[embedIdx + 1] && YOUTUBE_ID_REGEX.test(segments[embedIdx + 1])) {
        return segments[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function getYouTubeThumbnailUrl(videoId: string, quality: 'hq' | 'mq' | 'max' = 'hq'): string {
  const file =
    quality === 'max'
      ? 'maxresdefault.jpg'
      : quality === 'mq'
        ? 'mqdefault.jpg'
        : 'hqdefault.jpg';
  return `https://i.ytimg.com/vi/${videoId}/${file}`;
}

export function formatTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '--:--';
  }
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export interface YouTubeOEmbedInfo {
  title: string;
  author_name: string;
  thumbnail_url: string;
}

/**
 * Obtiene título, autor y carátula reales usando el proxy local del servidor
 * (/api/youtube/oembed) y, si no está disponible, el endpoint oEmbed público.
 * Nunca inventa datos si la red falla.
 */
export async function fetchYouTubeOEmbed(videoId: string): Promise<YouTubeOEmbedInfo | null> {
  if (!YOUTUBE_ID_REGEX.test(videoId)) return null;

  try {
    const proxyRes = await fetch(`/api/youtube/oembed?videoId=${encodeURIComponent(videoId)}`);
    if (proxyRes.ok) {
      const data = (await proxyRes.json()) as Partial<YouTubeOEmbedInfo>;
      if (data.title) {
        return {
          title: data.title,
          author_name: data.author_name || 'Canal de YouTube',
          thumbnail_url: data.thumbnail_url || getYouTubeThumbnailUrl(videoId),
        };
      }
    }
  } catch {
    // Fallback to direct oEmbed
  }

  try {
    const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
    const response = await fetch(endpoint);
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<YouTubeOEmbedInfo>;
    if (!data.title) return null;
    return {
      title: data.title,
      author_name: data.author_name || 'Canal de YouTube',
      thumbnail_url: data.thumbnail_url || getYouTubeThumbnailUrl(videoId),
    };
  } catch {
    return null;
  }
}

export function translateYouTubeError(code: number): string {
  switch (code) {
    case 2:
      return 'El identificador de video de YouTube no es válido.';
    case 5:
      return 'El contenido no pudo reproducirse en el reproductor HTML5.';
    case 100:
      return 'El video no existe, fue eliminado o está marcado como privado.';
    case 101:
    case 150:
      return 'El propietario no permite reproducir este video fuera de YouTube.';
    default:
      return `Error de YouTube al cargar el video (código ${code}).`;
  }
}

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  loadVideoById: (options: { videoId: string; startSeconds?: number } | string) => void;
  cueVideoById: (options: { videoId: string; startSeconds?: number } | string) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getVideoData?: () => { video_id?: string; title?: string; author?: string };
  destroy: () => void;
}

export interface YTNamespace {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      width?: string | number;
      height?: string | number;
      host?: string;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
        onError?: (event: { target: YTPlayerInstance; data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requiere navegador.'));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      reject(new Error('Tiempo de espera agotado al cargar YouTube IFrame API.'));
      apiLoadPromise = null;
    }, 15000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof previousReady === 'function') {
        previousReady();
      }
      if (window.YT && window.YT.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API no expuso YT.Player.'));
        apiLoadPromise = null;
      }
    };

    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        apiLoadPromise = null;
        reject(new Error('No se pudo conectar con https://www.youtube.com/iframe_api.'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}
