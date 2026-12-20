import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const YOUTUBE_CHANNEL_ID_REGEX = /^UC[a-zA-Z0-9_-]{20,28}$/;
const NUMERIC_ID_REGEX = /^\d{1,20}$/;
const PAGE_TOKEN_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

type ReleaseType = 'Álbum' | 'EP' | 'Single' | 'Video';

// Lightweight in-memory TTL cache to protect YouTube Data API quota on repeated searches
const apiCache = new Map<string, { expiresAt: number; payload: unknown }>();
const API_CACHE_TTL_MS = 5 * 60 * 1000;
const RESOLVE_CACHE_TTL_MS = 30 * 60 * 1000;
const API_CACHE_MAX_ENTRIES = 300;

function getCached<T>(key: string): T | null {
  const entry = apiCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    apiCache.delete(key);
    return null;
  }
  return entry.payload as T;
}

function setCached(key: string, payload: unknown, ttlMs = API_CACHE_TTL_MS): void {
  if (apiCache.size >= API_CACHE_MAX_ENTRIES) {
    const oldestKey = apiCache.keys().next().value;
    if (oldestKey) apiCache.delete(oldestKey);
  }
  apiCache.set(key, { expiresAt: Date.now() + ttlMs, payload });
}

interface YouTubeChannelSearchItem {
  id?: { channelId?: string };
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface YouTubeChannelDetailItem {
  id?: string;
  snippet?: {
    title?: string;
    customUrl?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  statistics?: {
    subscriberCount?: string;
    hiddenSubscriberCount?: boolean;
    videoCount?: string;
  };
}

function formatSubscriberCount(raw?: string, hidden?: boolean): string {
  if (hidden || !raw) return 'Canal de YouTube Music';
  const count = Number(raw);
  if (!Number.isFinite(count) || count <= 0) return 'Canal de YouTube Music';
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(count >= 10_000_000 ? 0 : 1)} M suscriptores`;
  }
  if (count >= 1_000) {
    return `${Math.round(count / 1_000)} mil suscriptores`;
  }
  return `${count} suscriptores`;
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface YouTubeVideoDetailItem {
  id?: string;
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean };
}

interface ITunesResultItem {
  wrapperType?: string;
  kind?: string;
  artistId?: number;
  artistName?: string;
  collectionId?: number;
  trackId?: number;
  collectionName?: string;
  trackName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  releaseDate?: string;
  trackCount?: number;
  trackNumber?: number;
  trackTimeMillis?: number;
  primaryGenreName?: string;
}

function parseIsoDuration(iso?: string): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  const total = hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total > 0 ? total : null;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return 'En directo / N/D';
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function safeHttpsUrl(url: string | undefined, fallback: string): string {
  if (!url) return fallback;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

function upgradeArtworkUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return undefined;
    if (parsed.hostname.endsWith('mzstatic.com')) {
      parsed.pathname = parsed.pathname.replace(/\/\d+x\d+bb(\.\w+)$/, '/600x600bb$1');
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function inferReleaseType(collectionName?: string, trackCount?: number): ReleaseType {
  const name = (collectionName || '').toLowerCase();
  if (/\s-\s*ep\b|\(ep\)|\bep\b/.test(name)) return 'EP';
  if (/\s-\s*single\b|\(single\)|\bsingle\b/.test(name)) return 'Single';
  if (typeof trackCount === 'number' && trackCount > 0) {
    if (trackCount <= 2) return 'Single';
    if (trackCount <= 6) return 'EP';
  }
  return 'Álbum';
}

function cleanCollectionTitle(name?: string): string {
  if (!name) return 'Lanzamiento';
  return name.replace(/\s*-\s*(Single|EP)$/i, '').trim() || name;
}

function getMonogram(text: string): string {
  const parts = text
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'MS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getYouTubeApiKey(): string {
  return (process.env.YOUTUBE_API_KEY || '').trim();
}

const STOP_WORDS = new Set([
  'the', 'el', 'la', 'los', 'las', 'de', 'del', 'y', 'e', 'o', 'u', 'a', 'en',
  'con', 'feat', 'ft', 'featuring', 'vs', 'and', 'with', 'official', 'oficial',
  'audio', 'video', 'music', 'musical', 'videoclip', 'clip', 'lyric', 'lyrics',
  'letra', 'letras', 'hd', '4k', 'remaster', 'remastered', 'version', 'single',
  'album', 'ep', 'from', 'para', 'por', 'al', 'un', 'una', 'in', 'of', 'to',
]);

const VERSION_MODIFIERS = new Set([
  'remix', 'slowed', 'reverb', '8d', 'nightcore', 'karaoke', 'instrumental',
  'cover', 'tutorial', 'reaction', 'reaccion', 'parody', 'parodia', 'mashup',
  'loop', 'sped', 'acustico', 'acustica', 'acoustic', 'unplugged', 'live',
  'vivo', 'concierto', 'concert', 'session', 'sessions', 'freestyle',
  'symphonic', 'sinfonico', 'sinfonica', 'orchestral', 'orchestra',
  'orquestal', 'orquesta', 'philharmonic', 'filarmonica', 'piano', 'guitar',
  'guitarra', 'strings', 'cuerdas', 'brass', 'choir', 'coro', 'tiny', 'desk',
  'colors', 'gallery', 'demo', 'alternate', 'alternativa', 'extended',
  'extendida', 'edit', 'vip', 'club', 'dub', 'acapella', 'cappella', 'fast',
  'stripped', 'lofi', 'synth', 'remake', 'tribute', 'tributo', 'medley',
  'snippet', 'preview', 'teaser', 'trailer', 'behind', 'scenes', 'making',
  'entrevista', 'interview', 'bull', 'mtv', 'npr', 'vevo',
]);

// Tokens that commonly decorate official uploads without changing the song version
const HARMLESS_TITLE_NOISE = new Set([
  'official', 'oficial', 'audio', 'video', 'music', 'musical', 'videoclip',
  'clip', 'lyric', 'lyrics', 'letra', 'letras', 'visualizer', 'visualizador',
  'visual', 'hd', '4k', 'hq', 'uhd', 'full', 'original', 'topic', 'vevo',
  'prod', 'by', 'dir', 'directed', 'ft', 'feat', 'featuring', 'con', 'with',
  'de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'and', 'the', 'en', 'un',
  'una', 'album', 'single', 'ep', 'track', 'new', 'estreno', 'tema', 'cancion',
  'song', 'explicit', 'clean', 'remaster', 'remastered', 'of', 'in', 'to', 'a',
  'version', 'only', 'solo', 'sub', 'espanol', 'spanish', 'english',
  'subtitulada', 'subtitulado', 'cc', 'hq', 'kbps', 'flac',
]);

function containsPhraseOnWordBoundary(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(haystack);
}

function normalizeMatchText(text: string): string {
  return decodeHtmlEntities(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTrackTitleForSearch(rawTitle: string): string {
  let cleaned = decodeHtmlEntities(rawTitle || '').trim();
  // Remove featuring/with clauses inside parentheses or brackets while preserving meaningful tags like (Remix)
  cleaned = cleaned.replace(
    /\s*[\(\[]\s*(?:feat|ft|featuring|con|with)\.?\s+[^\)\]]+[\)\]]/gi,
    ' '
  );
  // Remove trailing "- Single" / "- EP" / "- Remastered ..." metadata
  cleaned = cleaned.replace(
    /\s*-\s*(?:single|ep|remaster(?:ed)?(?:\s+\d{4})?|radio edit|album version|explicit|clean)\b.*$/i,
    ' '
  );
  return cleaned.replace(/\s+/g, ' ').trim() || rawTitle.trim();
}

function splitArtistNames(rawArtist: string): string[] {
  return decodeHtmlEntities(rawArtist || '')
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bcon\b|\bwith\b|\s+x\s+|\s+\/\s+)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function tokenizeSignificant(text: string): string[] {
  const norm = normalizeMatchText(text);
  if (!norm) return [];
  return Array.from(
    new Set(
      norm
        .split(' ')
        .filter((tok) => {
          if (!tok) return false;
          if (/^\d+$/.test(tok)) return true; // Keep numbers like "6", "52", "2"
          return tok.length >= 2 && !STOP_WORDS.has(tok);
        })
    )
  );
}

function extractBracketedSegments(text: string): string[] {
  const matches: string[] = [];
  const regex = /[\(\[]([^\)\]]+)[\)\]]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match[1]?.trim()) matches.push(match[1].trim());
  }
  return matches;
}

interface CandidateScoreResult {
  score: number;
  matched: boolean;
  isOfficialVideo: boolean;
  isStudioAudio: boolean;
  hasVersionMismatch: boolean;
  titleCoverage: number;
  artistMatched: boolean;
  extraTokenCount: number;
}

function scoreVideoCandidate(
  item: YouTubeSearchItem,
  mode: 'audio' | 'video',
  targetTitle: string,
  targetArtist: string,
  targetAlbum: string,
  expectedDurationSec: number | null,
  actualDurationSec: number | null
): CandidateScoreResult {
  const rawTitle = decodeHtmlEntities(item.snippet?.title || '');
  const rawChannel = decodeHtmlEntities(item.snippet?.channelTitle || '');
  const normYtTitle = normalizeMatchText(rawTitle);
  const normYtChannel = normalizeMatchText(rawChannel);
  const compactYtChannel = normYtChannel.replace(/\s+/g, '');
  const isTopicChannel = /\s-\s*topic$/i.test(rawChannel.trim());
  const isVevoChannel = /vevo/i.test(rawChannel);

  const cleanTargetTitle = cleanTrackTitleForSearch(targetTitle);
  const normTargetTitle = normalizeMatchText(cleanTargetTitle);
  const targetTitleTokens = tokenizeSignificant(cleanTargetTitle);
  const ytTitleTokens = new Set(tokenizeSignificant(rawTitle));
  const combinedYtTokens = new Set([
    ...ytTitleTokens,
    ...tokenizeSignificant(rawChannel),
  ]);

  // 1. Song title match (most important signal)
  let titleCoverage = 0;
  let exactTitlePhrase = false;
  if (
    normTargetTitle.length >= 2 &&
    containsPhraseOnWordBoundary(normYtTitle, normTargetTitle)
  ) {
    exactTitlePhrase = true;
    titleCoverage = 1;
  } else if (targetTitleTokens.length > 0) {
    let hitCount = 0;
    for (const tok of targetTitleTokens) {
      if (ytTitleTokens.has(tok)) hitCount += 1;
    }
    titleCoverage = hitCount / targetTitleTokens.length;
  }

  // Exact number matching (prevents e.g. Vol. 6 matching Vol. 52)
  const targetNumbers = targetTitleTokens.filter((t) => /^\d+$/.test(t));
  let numberMismatch = false;
  if (targetNumbers.length > 0) {
    for (const num of targetNumbers) {
      if (!ytTitleTokens.has(num)) {
        numberMismatch = true;
        break;
      }
    }
  }

  // 2. Artist match
  const artistParts = splitArtistNames(targetArtist);
  let artistMatched = false;
  let matchedArtistCount = 0;
  for (const part of artistParts) {
    const normPart = normalizeMatchText(part);
    const compactPart = normPart.replace(/\s+/g, '');
    if (!normPart) continue;
    const partTokens = tokenizeSignificant(part);
    const inChannel =
      normYtChannel.includes(normPart) ||
      (compactPart.length >= 3 && compactYtChannel.includes(compactPart));
    const inTitle =
      normYtTitle.includes(normPart) ||
      (partTokens.length > 0 && partTokens.every((tok) => combinedYtTokens.has(tok)));
    if (inChannel || inTitle) {
      artistMatched = true;
      matchedArtistCount += 1;
    }
  }

  let score = 0;

  if (exactTitlePhrase) {
    score += 120;
  } else if (titleCoverage >= 0.99) {
    score += 105;
  } else if (titleCoverage >= 0.75) {
    score += Math.round(75 * titleCoverage);
  } else if (titleCoverage >= 0.5) {
    score += Math.round(35 * titleCoverage);
  } else {
    score -= 220;
  }

  if (numberMismatch) {
    score -= 130;
  }

  if (artistParts.length > 0) {
    if (artistMatched) {
      score += 55 + Math.min(20, (matchedArtistCount - 1) * 10);
    } else {
      score -= 110;
    }
  }

  // 3. Version modifier & unexpected extra-token checks (catches Symphonic, Tiny Desk, Red Bull, Live, Piano, etc.)
  const normFullTarget = normalizeMatchText(`${targetTitle} ${targetAlbum}`);
  const fullTargetWords = new Set(normFullTarget.split(' ').filter(Boolean));
  const ytWords = new Set(normYtTitle.split(' ').filter(Boolean));
  const ytChannelWords = new Set(normYtChannel.split(' ').filter(Boolean));

  const allowedContextTokens = new Set<string>([
    ...fullTargetWords,
    ...normalizeMatchText(targetArtist).split(' ').filter(Boolean),
    ...normYtChannel.split(' ').filter((w) => w !== 'topic' && w !== 'vevo'),
    ...HARMLESS_TITLE_NOISE,
  ]);

  let hasVersionMismatch = false;
  let versionPenalty = 0;

  for (const mod of VERSION_MODIFIERS) {
    // Do not penalize "vevo" as a version mismatch
    if (mod === 'vevo') continue;
    const inYt = ytWords.has(mod) || (mod === 'symphonic' && ytChannelWords.has('symphonic'));
    if (inYt && !fullTargetWords.has(mod)) {
      hasVersionMismatch = true;
      if (mod === 'live' || mod === 'vivo' || mod === 'concierto' || mod === 'concert') {
        versionPenalty += mode === 'audio' ? 85 : 55;
      } else if (mod === 'session' || mod === 'sessions' || mod === 'freestyle') {
        versionPenalty += 65;
      } else {
        versionPenalty += 105;
      }
    }
  }

  // Inspect bracketed segments like "(Symphonic)", "[Red Bull]", "(Piano Version)"
  // Ignore featuring segments like "(feat. X)" / "(con X)"
  const bracketedSegments = extractBracketedSegments(rawTitle);
  for (const seg of bracketedSegments) {
    const segNorm = normalizeMatchText(seg);
    if (!segNorm) continue;
    if (/^(?:feat|ft|featuring|con|with|prod|dir)\b/.test(segNorm)) continue;
    const segWords = segNorm.split(' ').filter((w) => w.length >= 2 && !/^(?:19|20)\d{2}$/.test(w));
    const unexpectedInBracket = segWords.filter((w) => !allowedContextTokens.has(w));
    if (unexpectedInBracket.length > 0) {
      hasVersionMismatch = true;
      versionPenalty += Math.min(95, unexpectedInBracket.length * 40);
    }
  }

  // Count unexpected extra tokens anywhere in the YouTube title
  const unexpectedExtraTokens = Array.from(ytWords).filter((w) => {
    if (w.length < 2) return false;
    if (/^(?:19|20)\d{2}$/.test(w)) return false; // harmless release year
    return !allowedContextTokens.has(w);
  });
  const extraTokenCount = unexpectedExtraTokens.length;

  score -= versionPenalty;
  if (extraTokenCount === 0 && exactTitlePhrase) {
    // Clean studio/original title with zero extraneous version labels
    score += 42;
  } else if (extraTokenCount > 0) {
    score -= Math.min(72, extraTokenCount * 16);
  }

  // Penalize long compilations/loops when target is a normal song
  if (/\b(1 hour|10 hours|hora|mix|playlist|album completo|full album|compilation|recopilacion)\b/.test(normYtTitle)) {
    if (!/\b(mix|album|hour|hora)\b/.test(normFullTarget)) {
      hasVersionMismatch = true;
      score -= 140;
    }
  }

  // 4. Duration similarity (strong disambiguation signal)
  if (
    expectedDurationSec &&
    expectedDurationSec > 0 &&
    actualDurationSec &&
    actualDurationSec > 0
  ) {
    const diff = Math.abs(actualDurationSec - expectedDurationSec);
    if (expectedDurationSec >= 90 && actualDurationSec < 50) {
      // YouTube Short / snippet
      hasVersionMismatch = true;
      score -= 150;
    } else if (mode === 'audio') {
      if (diff <= 2) score += 65;
      else if (diff <= 5) score += 45;
      else if (diff <= 10) score += 22;
      else if (diff <= 20) score += 5;
      else if (diff <= 45) score -= 28;
      else score -= 90;
    } else {
      // Official music videos may include brief intro/outro storytelling
      if (diff <= 10) score += 36;
      else if (diff <= 35) score += 24;
      else if (diff <= 90) score += 8;
      else if (diff <= 180) score -= 25;
      else score -= 85;
    }
  }

  // 5. Mode tie-breakers (strict separation: clean studio audio vs official music video with intro/visuals)
  const hasExplicitVideoTag = /\b(official music video|official video|video oficial|videoclip oficial)\b/.test(normYtTitle);
  const hasGenericVideoTag = /\b(music video|videoclip|video clip|mv)\b/.test(normYtTitle);
  const hasVisualizerTag = /\b(visualizer|visualizador)\b/.test(normYtTitle);
  const hasAudioOnlyTag = /\b(official audio|audio oficial|only audio|solo audio)\b/.test(normYtTitle);
  const hasLyricTag = /\b(lyric|lyrics|letra|letras)\b/.test(normYtTitle);
  const primaryArtistNorm = normalizeMatchText(artistParts[0] || '');
  const isOfficialArtistChannel =
    !isTopicChannel &&
    primaryArtistNorm.length >= 2 &&
    (normYtChannel === primaryArtistNorm || normYtChannel.startsWith(`${primaryArtistNorm} `));
  const isStudioAudio =
    isTopicChannel ||
    hasAudioOnlyTag ||
    hasLyricTag ||
    (/\baudio\b/.test(normYtTitle) && !hasExplicitVideoTag && !hasGenericVideoTag);

  if (mode === 'audio') {
    if (isTopicChannel) score += 75;
    if (hasAudioOnlyTag) score += 55;
    if (hasLyricTag) score += 32;
    if (/\baudio\b/.test(normYtTitle) && !hasExplicitVideoTag && !hasGenericVideoTag) score += 22;
    // Penalize music videos in audio mode so clean studio audio always wins when available
    if (hasExplicitVideoTag) score -= 35;
    else if (hasGenericVideoTag) score -= 24;
    if (isVevoChannel && !hasAudioOnlyTag && !hasLyricTag) score -= 10;
  } else {
    if (hasExplicitVideoTag) score += 115;
    else if (hasGenericVideoTag) score += 75;
    else if (hasVisualizerTag && isOfficialArtistChannel) score += 45;
    if (isVevoChannel && !hasAudioOnlyTag && !hasLyricTag) score += 40;
    if (isOfficialArtistChannel && !hasAudioOnlyTag && !hasLyricTag) score += 24;
    if (hasAudioOnlyTag) score -= 95;
    if (hasLyricTag) score -= 85;
    if (isTopicChannel) score -= 120;
    // Compensate when official video lists featured collaborators absent from the iTunes artist string
    if (hasExplicitVideoTag && /\b(ft|feat|featuring)\b/.test(normYtTitle) && extraTokenCount > 0) {
      score += Math.min(48, extraTokenCount * 16);
    }
  }

  // Strict match requirement so we never play an unrelated song
  const durationAcceptable =
    !expectedDurationSec ||
    !actualDurationSec ||
    ((expectedDurationSec >= 90 ? actualDurationSec >= 50 : true) &&
      Math.abs(actualDurationSec - expectedDurationSec) <= (mode === 'audio' ? 90 : 210));

  const matched =
    !numberMismatch &&
    titleCoverage >= 0.6 &&
    (artistParts.length === 0 || artistMatched) &&
    durationAcceptable &&
    score >= 25;

  const isOfficialVideo =
    matched &&
    !hasVersionMismatch &&
    !isTopicChannel &&
    !hasAudioOnlyTag &&
    !hasLyricTag &&
    (hasExplicitVideoTag ||
      hasGenericVideoTag ||
      isVevoChannel ||
      (hasVisualizerTag && isOfficialArtistChannel));

  return {
    score,
    matched,
    isOfficialVideo,
    isStudioAudio,
    hasVersionMismatch,
    titleCoverage,
    artistMatched,
    extraTokenCount,
  };
}

function parseClockDuration(text?: string): number | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!/^\d{1,2}(:\d{2}){1,2}$/.test(trimmed)) return null;
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function extractTextFromRuns(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof record.simpleText === 'string') return record.simpleText;
  if (Array.isArray(record.runs)) {
    return record.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('');
  }
  return '';
}

function extractYtInitialData(html: string): unknown | null {
  const markers = [
    'var ytInitialData = ',
    'window["ytInitialData"] = ',
    'ytInitialData = ',
  ];
  let startIdx = -1;
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx !== -1) {
      startIdx = idx + marker.length;
      break;
    }
  }
  if (startIdx === -1) return null;

  const jsonStart = html.indexOf('{', startIdx);
  if (jsonStart === -1 || jsonStart - startIdx > 32) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = jsonStart; i < html.length; i++) {
    const ch = html[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inString) {
      if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(jsonStart, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function collectPublicVideoRenderers(
  node: unknown,
  out: Array<Record<string, unknown>>,
  limit: number,
  depth = 0
): void {
  if (!node || typeof node !== 'object' || depth > 24 || out.length >= limit) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectPublicVideoRenderers(item, out, limit, depth + 1);
      if (out.length >= limit) return;
    }
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    out.push(obj.videoRenderer as Record<string, unknown>);
    if (out.length >= limit) return;
  }
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val && typeof val === 'object') {
      collectPublicVideoRenderers(val, out, limit, depth + 1);
      if (out.length >= limit) return;
    }
  }
}

async function searchYouTubePublicVideos(
  query: string,
  maxResults = 20
): Promise<{ items: YouTubeSearchItem[]; durations: Map<string, number> }> {
  const safeMax = Math.max(1, Math.min(30, Math.floor(maxResults)));
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=es`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: {
      'Accept-Language': 'es,en;q=0.9',
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent':
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    },
  });
  if (!response.ok) {
    throw new Error(`public-search-status-${response.status}`);
  }
  const html = await response.text();
  const data = extractYtInitialData(html);
  if (!data) {
    return { items: [], durations: new Map() };
  }

  const renderers: Array<Record<string, unknown>> = [];
  collectPublicVideoRenderers(data, renderers, safeMax * 2);

  const items: YouTubeSearchItem[] = [];
  const durations = new Map<string, number>();
  const seen = new Set<string>();

  for (const r of renderers) {
    const videoId = typeof r.videoId === 'string' ? r.videoId.trim() : '';
    if (!YOUTUBE_ID_REGEX.test(videoId) || seen.has(videoId)) continue;
    seen.add(videoId);

    const title = extractTextFromRuns(r.title).trim();
    if (!title) continue;

    const channelTitle =
      extractTextFromRuns(r.ownerText).trim() ||
      extractTextFromRuns(r.longBylineText).trim() ||
      extractTextFromRuns(r.shortBylineText).trim() ||
      'YouTube';

    const lengthText = extractTextFromRuns(r.lengthText).trim();
    const durationSec = parseClockDuration(lengthText);
    if (durationSec && durationSec > 0) {
      durations.set(videoId, durationSec);
    }

    const thumbUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    items.push({
      id: { videoId },
      snippet: {
        title,
        channelTitle,
        thumbnails: {
          high: { url: thumbUrl },
          medium: { url: thumbUrl },
          default: { url: thumbUrl },
        },
      },
    });

    if (items.length >= safeMax) break;
  }

  return { items, durations };
}

function collectPublicChannelRenderers(
  node: unknown,
  out: Array<Record<string, unknown>>,
  limit: number,
  depth = 0
): void {
  if (!node || typeof node !== 'object' || depth > 24 || out.length >= limit) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectPublicChannelRenderers(item, out, limit, depth + 1);
      if (out.length >= limit) return;
    }
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.channelRenderer && typeof obj.channelRenderer === 'object') {
    out.push(obj.channelRenderer as Record<string, unknown>);
    if (out.length >= limit) return;
  }
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val && typeof val === 'object') {
      collectPublicChannelRenderers(val, out, limit, depth + 1);
      if (out.length >= limit) return;
    }
  }
}

async function searchYouTubePublicChannels(query: string, maxResults = 25) {
  const safeMax = Math.max(1, Math.min(35, Math.floor(maxResults)));
  // sp=EgIQAg%3D%3D filters YouTube search strictly to channels
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAg%3D%3D&hl=es`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: {
      'Accept-Language': 'es,en;q=0.9',
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent':
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    },
  });
  if (!response.ok) {
    throw new Error(`public-channel-search-status-${response.status}`);
  }
  const html = await response.text();
  const data = extractYtInitialData(html);
  if (!data) return [];

  const renderers: Array<Record<string, unknown>> = [];
  collectPublicChannelRenderers(data, renderers, safeMax * 2);

  const seen = new Set<string>();
  const rawQueryNorm = normalizeMatchText(query);
  const results: Array<Record<string, unknown>> = [];

  for (const r of renderers) {
    const channelId = typeof r.channelId === 'string' ? r.channelId.trim() : '';
    if (!YOUTUBE_CHANNEL_ID_REGEX.test(channelId) || seen.has(channelId)) continue;
    seen.add(channelId);

    const rawTitle = extractTextFromRuns(r.title).trim();
    if (!rawTitle) continue;
    const isTopic = /\s-\s*topic$/i.test(rawTitle);
    const isVevo = /vevo$/i.test(rawTitle);
    const cleanName = isTopic ? rawTitle.replace(/\s*-\s*topic$/i, '').trim() : rawTitle;

    const thumbObj = r.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
    const rawThumbs = Array.isArray(thumbObj?.thumbnails) ? thumbObj.thumbnails : [];
    const lastThumb = rawThumbs[rawThumbs.length - 1]?.url || '';
    const normalizedThumb = lastThumb.startsWith('//') ? `https:${lastThumb}` : lastThumb;
    const coverUrl = normalizedThumb ? safeHttpsUrl(normalizedThumb, '') || undefined : undefined;

    const subscriberText =
      extractTextFromRuns(r.videoCountText).trim() ||
      extractTextFromRuns(r.subscriberCountText).trim() ||
      'Canal de YouTube Music';

    const normName = normalizeMatchText(cleanName);
    const rank =
      (normName === rawQueryNorm ? 1000 : 0) + (isTopic ? 200 : 0) + (isVevo ? 100 : 0);

    results.push({
      _rank: rank,
      id: `yt-artist-${channelId}`,
      channelId,
      name: cleanName,
      role: isTopic
        ? 'YouTube Music · Oficial'
        : isVevo
          ? 'VEVO · Canal oficial'
          : 'YouTube Music',
      coverUrl,
      coverAccent: '#e50914',
      initials: getMonogram(cleanName),
      trackCountLabel: subscriberText,
      source: 'youtube' as const,
    });
    if (results.length >= safeMax) break;
  }

  return results
    .sort((a, b) => Number(b._rank || 0) - Number(a._rank || 0))
    .map(({ _rank: _ignored, ...rest }) => rest);
}

async function getRejectedEmbedVideoIds(videoIds: string[]): Promise<Set<string>> {
  const rejected = new Set<string>();
  const target = videoIds.filter((id) => YOUTUBE_ID_REGEX.test(id)).slice(0, 6);
  if (target.length === 0) return rejected;

  await Promise.all(
    target.map(async (id) => {
      try {
        const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
        const res = await fetch(oembedUrl, {
          signal: AbortSignal.timeout(4000),
          headers: { Accept: 'application/json' },
        });
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          rejected.add(id);
        }
      } catch {
        // Ignore transient timeouts so valid candidates are not falsely discarded
      }
    })
  );
  return rejected;
}

async function extractYouTubeErrorReason(response: globalThis.Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { errors?: Array<{ reason?: string }> };
    };
    const reason = body?.error?.errors?.[0]?.reason;
    return typeof reason === 'string' && reason ? reason : 'unknown';
  } catch {
    return 'unknown';
  }
}

async function fetchYouTubeVideos(
  query: string,
  maxResults: number,
  apiKey: string,
  preferMusicCategory: boolean,
  pageToken?: string,
  channelId?: string
) {
  const safeMax = Math.max(1, Math.min(50, Math.floor(maxResults)));
  const searchParams = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults: String(safeMax),
    key: apiKey,
  });
  if (query) {
    searchParams.set('q', query);
  }
  if (channelId && YOUTUBE_CHANNEL_ID_REGEX.test(channelId)) {
    searchParams.set('channelId', channelId);
    searchParams.set('order', query ? 'relevance' : 'date');
  } else if (preferMusicCategory) {
    searchParams.set('videoCategoryId', '10');
  }
  if (pageToken && PAGE_TOKEN_REGEX.test(pageToken)) {
    searchParams.set('pageToken', pageToken);
  }

  const requestUrl = `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`;
  const isRetryable = (status: number) =>
    status === 429 || status === 500 || status === 502 || status === 503;

  let searchRes = await fetch(requestUrl, {
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json' },
  });

  if (!searchRes.ok && isRetryable(searchRes.status)) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    searchRes = await fetch(requestUrl, {
      signal: AbortSignal.timeout(10000),
      headers: { Accept: 'application/json' },
    });
  }

  if (!searchRes.ok) {
    const reason = await extractYouTubeErrorReason(searchRes);
    console.warn(`[youtube] search failed: status=${searchRes.status} reason=${reason}`);
    const errorText =
      searchRes.status === 403 || searchRes.status === 429
        ? 'La clave de YouTube alcanzó su cuota o no tiene habilitada YouTube Data API v3.'
        : 'YouTube no respondió correctamente a la búsqueda.';
    return {
      error: errorText,
      items: [] as YouTubeSearchItem[],
      nextPageToken: null as string | null,
      ok: false,
    };
  }

  const searchData = (await searchRes.json()) as {
    items?: YouTubeSearchItem[];
    nextPageToken?: string;
  };
  let items = Array.isArray(searchData.items) ? searchData.items : [];
  let nextPageToken =
    typeof searchData.nextPageToken === 'string' ? searchData.nextPageToken : null;

  if (items.length === 0 && preferMusicCategory && !pageToken && !channelId) {
    searchParams.delete('videoCategoryId');
    const fallbackRes = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`,
      {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: 'application/json' },
      }
    );
    if (fallbackRes.ok) {
      const fallbackData = (await fallbackRes.json()) as {
        items?: YouTubeSearchItem[];
        nextPageToken?: string;
      };
      items = Array.isArray(fallbackData.items) ? fallbackData.items : [];
      nextPageToken =
        typeof fallbackData.nextPageToken === 'string' ? fallbackData.nextPageToken : null;
    }
  }

  return { error: null, items, nextPageToken, ok: true };
}

async function filterEmbeddableVideoIds(
  ids: string[],
  apiKey: string
): Promise<Map<string, { durationSec: number | null; embeddable: boolean }>> {
  const meta = new Map<string, { durationSec: number | null; embeddable: boolean }>();
  if (ids.length === 0) return meta;

  const detailParams = new URLSearchParams({
    part: 'contentDetails,status',
    id: ids.join(','),
    key: apiKey,
  });

  try {
    const detailRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?${detailParams.toString()}`,
      {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: 'application/json' },
      }
    );
    if (detailRes.ok) {
      const detailData = (await detailRes.json()) as { items?: YouTubeVideoDetailItem[] };
      for (const detail of detailData.items || []) {
        if (detail.id && YOUTUBE_ID_REGEX.test(detail.id)) {
          meta.set(detail.id, {
            durationSec: parseIsoDuration(detail.contentDetails?.duration),
            embeddable: detail.status?.embeddable !== false,
          });
        }
      }
    }
  } catch {
    // Fallback gracefully without status filtering if metadata call times out
  }

  return meta;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/youtube/status', (_req: Request, res: Response) => {
    res.json({ configured: Boolean(getYouTubeApiKey()) });
  });

  // Real music catalog search (songs, albums, EPs, singles, and official artists)
  app.get('/api/music/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery) {
      res.status(400).json({ error: 'Ingresa un término de búsqueda.', songs: [], albums: [], artists: [] });
      return;
    }
    if (rawQuery.length > 120) {
      res.status(400).json({ error: 'La búsqueda es demasiado larga.', songs: [], albums: [], artists: [] });
      return;
    }

    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 80;
    const songLimit = Number.isFinite(rawLimit)
      ? Math.max(18, Math.min(200, Math.floor(rawLimit)))
      : 80;
    const rawAlbumLimit = typeof req.query.albumLimit === 'string' ? Number(req.query.albumLimit) : 60;
    const albumLimit = Number.isFinite(rawAlbumLimit)
      ? Math.max(20, Math.min(200, Math.floor(rawAlbumLimit)))
      : 60;
    const rawArtistLimit = typeof req.query.artistLimit === 'string' ? Number(req.query.artistLimit) : 200;
    const artistLimit = Number.isFinite(rawArtistLimit)
      ? Math.max(16, Math.min(200, Math.floor(rawArtistLimit)))
      : 200;

    // Build optional alternate query to surface spaced/compact/symbol variants (0 YouTube quota)
    const variantQuery = (() => {
      if (rawQuery.includes(' ')) {
        const compact = rawQuery.replace(/\s+/g, '');
        return compact.length >= 4 && compact.toLowerCase() !== rawQuery.toLowerCase() ? compact : '';
      }
      if (/[$@0134]/.test(rawQuery)) {
        const deLeet = rawQuery
          .replace(/\$/g, 's')
          .replace(/@/g, 'a')
          .replace(/0/g, 'o')
          .replace(/1/g, 'i')
          .replace(/3/g, 'e')
          .replace(/4/g, 'a');
        return deLeet.toLowerCase() !== rawQuery.toLowerCase() ? deLeet : '';
      }
      return '';
    })();

    try {
      const songParams = new URLSearchParams({
        term: rawQuery,
        media: 'music',
        entity: 'song',
        limit: String(songLimit),
      });
      const albumParams = new URLSearchParams({
        term: rawQuery,
        media: 'music',
        entity: 'album',
        limit: String(albumLimit),
      });
      const artistParams = new URLSearchParams({
        term: rawQuery,
        media: 'music',
        entity: 'musicArtist',
        limit: String(artistLimit),
      });

      const fetchPromises = [
        fetch(`https://itunes.apple.com/search?${songParams.toString()}`, {
          signal: AbortSignal.timeout(9000),
          headers: { Accept: 'application/json' },
        }),
        fetch(`https://itunes.apple.com/search?${albumParams.toString()}`, {
          signal: AbortSignal.timeout(9000),
          headers: { Accept: 'application/json' },
        }),
        fetch(`https://itunes.apple.com/search?${artistParams.toString()}`, {
          signal: AbortSignal.timeout(9000),
          headers: { Accept: 'application/json' },
        }),
      ];

      if (variantQuery) {
        const variantArtistParams = new URLSearchParams({
          term: variantQuery,
          media: 'music',
          entity: 'musicArtist',
          limit: '100',
        });
        fetchPromises.push(
          fetch(`https://itunes.apple.com/search?${variantArtistParams.toString()}`, {
            signal: AbortSignal.timeout(9000),
            headers: { Accept: 'application/json' },
          })
        );
      }

      const [songRes, albumRes, artistRes, variantArtistRes] = await Promise.all(fetchPromises);

      const songData = songRes.ok
        ? ((await songRes.json()) as { results?: ITunesResultItem[] })
        : { results: [] };
      const albumData = albumRes.ok
        ? ((await albumRes.json()) as { results?: ITunesResultItem[] })
        : { results: [] };
      const artistData = artistRes.ok
        ? ((await artistRes.json()) as { results?: ITunesResultItem[] })
        : { results: [] };
      const variantArtistData =
        variantArtistRes && variantArtistRes.ok
          ? ((await variantArtistRes.json()) as { results?: ITunesResultItem[] })
          : { results: [] };

      const seenSongIds = new Set<string>();
      const songs = (Array.isArray(songData.results) ? songData.results : [])
        .filter((item) => {
          if (!item.trackId || !item.trackName) return false;
          const id = `itunes-track-${item.trackId}`;
          if (seenSongIds.has(id)) return false;
          seenSongIds.add(id);
          return true;
        })
        .map((item) => {
          const title = item.trackName || 'Canción';
          const artist = item.artistName || 'Artista';
          const rawAlbum = item.collectionName || '';
          const releaseType = inferReleaseType(rawAlbum, item.trackCount);
          const durationSec =
            typeof item.trackTimeMillis === 'number' && item.trackTimeMillis > 0
              ? Math.round(item.trackTimeMillis / 1000)
              : null;
          const year = item.releaseDate ? Number(item.releaseDate.slice(0, 4)) : undefined;

          return {
            id: `itunes-track-${item.trackId}`,
            title,
            artist,
            album: cleanCollectionTitle(rawAlbum) || undefined,
            collectionId: item.collectionId ? String(item.collectionId) : undefined,
            releaseType,
            trackNumber: item.trackNumber,
            year: year && Number.isFinite(year) ? year : undefined,
            durationSec,
            durationLabel: formatDuration(durationSec),
            coverUrl: upgradeArtworkUrl(item.artworkUrl100 || item.artworkUrl60),
            coverAccent: '#b91c1c',
            coverMonogram: getMonogram(title),
            genre: item.primaryGenreName || 'Música',
            source: 'catalog' as const,
          };
        });

      const seenAlbumIds = new Set<string>();
      const albums = (Array.isArray(albumData.results) ? albumData.results : [])
        .filter((item) => {
          if (!item.collectionId || !item.collectionName) return false;
          const id = `itunes-album-${item.collectionId}`;
          if (seenAlbumIds.has(id)) return false;
          seenAlbumIds.add(id);
          return true;
        })
        .map((item) => {
          const rawTitle = item.collectionName || 'Álbum';
          const cleanTitle = cleanCollectionTitle(rawTitle);
          const releaseType = inferReleaseType(rawTitle, item.trackCount);
          const year = item.releaseDate ? Number(item.releaseDate.slice(0, 4)) : new Date().getFullYear();

          return {
            id: `itunes-album-${item.collectionId}`,
            collectionId: String(item.collectionId),
            title: cleanTitle,
            artist: item.artistName || 'Artista',
            year: Number.isFinite(year) ? year : new Date().getFullYear(),
            trackCount: typeof item.trackCount === 'number' ? item.trackCount : 1,
            releaseType,
            coverUrl: upgradeArtworkUrl(item.artworkUrl100 || item.artworkUrl60),
            coverAccent: '#dc2626',
            coverMonogram: getMonogram(cleanTitle),
            genre: item.primaryGenreName || 'Música',
          };
        });

      // Pick best official cover image and standout release hint per artistId (never mix homonym artists!)
      const coverByArtistId = new Map<string, string>();
      const coverByArtistName = new Map<string, string>();
      const hintByArtistId = new Map<string, string>();

      for (const s of [...(Array.isArray(songData.results) ? songData.results : [])]) {
        const cov = upgradeArtworkUrl(s.artworkUrl100 || s.artworkUrl60);
        const relHint = cleanCollectionTitle(s.collectionName) || s.trackName;
        if (s.artistId) {
          const aid = String(s.artistId);
          if (cov && !coverByArtistId.has(aid)) coverByArtistId.set(aid, cov);
          if (relHint && !hintByArtistId.has(aid)) hintByArtistId.set(aid, relHint);
        }
        if (cov && s.artistName && !coverByArtistName.has(s.artistName.toLowerCase())) {
          coverByArtistName.set(s.artistName.toLowerCase(), cov);
        }
      }
      for (const a of [...(Array.isArray(albumData.results) ? albumData.results : [])]) {
        const cov = upgradeArtworkUrl(a.artworkUrl100 || a.artworkUrl60);
        const relHint = cleanCollectionTitle(a.collectionName);
        if (a.artistId) {
          const aid = String(a.artistId);
          if (cov && !coverByArtistId.has(aid)) coverByArtistId.set(aid, cov);
          if (relHint && !hintByArtistId.has(aid)) hintByArtistId.set(aid, relHint);
        }
        if (cov && a.artistName && !coverByArtistName.has(a.artistName.toLowerCase())) {
          coverByArtistName.set(a.artistName.toLowerCase(), cov);
        }
      }

      const artistMap = new Map<
        string,
        {
          id: string;
          artistId?: string;
          name: string;
          role: string;
          coverUrl?: string;
          coverAccent: string;
          initials: string;
          trackCountLabel: string;
          source: 'catalog';
        }
      >();
      const seenFallbackNames = new Set<string>();

      for (const rawArtist of [
        ...(Array.isArray(artistData.results) ? artistData.results : []),
        ...(Array.isArray(variantArtistData.results) ? variantArtistData.results : []),
      ]) {
        if (!rawArtist.artistId || !rawArtist.artistName) continue;
        const aid = String(rawArtist.artistId);
        const id = `itunes-artist-${aid}`;
        if (!artistMap.has(id)) {
          artistMap.set(id, {
            id,
            artistId: aid,
            name: rawArtist.artistName,
            role: rawArtist.primaryGenreName || 'Artista',
            coverUrl: coverByArtistId.get(aid),
            coverAccent: '#b91c1c',
            initials: getMonogram(rawArtist.artistName),
            trackCountLabel: hintByArtistId.get(aid) || 'Discografía oficial',
            source: 'catalog',
          });
        }
      }

      // Include unique artists from song and album results strictly by artistId so homonyms are preserved
      for (const item of [
        ...(Array.isArray(songData.results) ? songData.results : []),
        ...(Array.isArray(albumData.results) ? albumData.results : []),
      ]) {
        if (!item.artistName) continue;
        const nameKey = item.artistName.toLowerCase();
        if (item.artistId) {
          const aid = String(item.artistId);
          const id = `itunes-artist-${aid}`;
          if (!artistMap.has(id)) {
            artistMap.set(id, {
              id,
              artistId: aid,
              name: item.artistName,
              role: item.primaryGenreName || 'Artista',
              coverUrl: coverByArtistId.get(aid),
              coverAccent: '#7f1d1d',
              initials: getMonogram(item.artistName),
              trackCountLabel: hintByArtistId.get(aid) || 'Discografía oficial',
              source: 'catalog',
            });
          }
        } else if (!seenFallbackNames.has(nameKey)) {
          seenFallbackNames.add(nameKey);
          const id = `artist-${encodeURIComponent(nameKey)}`;
          if (!artistMap.has(id)) {
            artistMap.set(id, {
              id,
              name: item.artistName,
              role: item.primaryGenreName || 'Artista',
              coverUrl: coverByArtistName.get(nameKey),
              coverAccent: '#7f1d1d',
              initials: getMonogram(item.artistName),
              trackCountLabel: 'Discografía oficial',
              source: 'catalog',
            });
          }
        }
      }

      const normQuery = normalizeMatchText(rawQuery);
      const compactVariant = (text: string) =>
        normalizeMatchText(text)
          .replace(/\$|s/g, 's')
          .replace(/0/g, 'o')
          .replace(/1/g, 'i')
          .replace(/3/g, 'e')
          .replace(/4/g, 'a')
          .replace(/\s+/g, '');
      const queryCompact = compactVariant(rawQuery);

      const scoreArtistMatch = (name: string, hasCover: boolean): number => {
        const norm = normalizeMatchText(name);
        const comp = compactVariant(name);
        let s = 0;
        if (normQuery && norm === normQuery) s += 1000;
        else if (queryCompact && comp === queryCompact) s += 850;
        else if (normQuery && norm.startsWith(normQuery)) s += 550;
        else if (queryCompact && comp.startsWith(queryCompact)) s += 480;
        else if (normQuery && norm.includes(normQuery)) s += 350;
        else if (queryCompact && comp.includes(queryCompact)) s += 280;
        if (hasCover) s += 40;
        return s;
      };

      const artistsList = Array.from(artistMap.values()).sort(
        (a, b) =>
          scoreArtistMatch(b.name, Boolean(b.coverUrl)) -
          scoreArtistMatch(a.name, Boolean(a.coverUrl))
      );

      // Fast parallel batched lookups (up to 48 top exact + variant artists) for real artwork & release names
      const idsToEnrich = artistsList
        .filter((a) => {
          if (!a.artistId || a.coverUrl) return false;
          const norm = normalizeMatchText(a.name);
          const comp = compactVariant(a.name);
          return (
            norm === normQuery ||
            (queryCompact.length >= 3 && comp.includes(queryCompact)) ||
            (normQuery.length >= 3 && norm.includes(normQuery))
          );
        })
        .slice(0, 48)
        .map((a) => a.artistId!)
        .filter((id) => NUMERIC_ID_REGEX.test(id));

      if (idsToEnrich.length > 0) {
        const batches: string[][] = [];
        for (let i = 0; i < idsToEnrich.length; i += 24) {
          batches.push(idsToEnrich.slice(i, i + 24));
        }

        const enrichedCover = new Map<string, string>();
        const enrichedHint = new Map<string, string>();

        await Promise.all(
          batches.map(async (batch) => {
            try {
              const enrichParams = new URLSearchParams({
                id: batch.join(','),
                entity: 'album',
                limit: '1',
              });
              const enrichRes = await fetch(`https://itunes.apple.com/lookup?${enrichParams.toString()}`, {
                signal: AbortSignal.timeout(5000),
                headers: { Accept: 'application/json' },
              });
              if (!enrichRes.ok) return;
              const enrichData = (await enrichRes.json()) as { results?: ITunesResultItem[] };
              for (const item of enrichData.results || []) {
                if (item.wrapperType !== 'collection' || !item.artistId) continue;
                const aid = String(item.artistId);
                const cov = upgradeArtworkUrl(item.artworkUrl100 || item.artworkUrl60);
                if (cov && !enrichedCover.has(aid)) enrichedCover.set(aid, cov);
                const title = cleanCollectionTitle(item.collectionName);
                if (title && !enrichedHint.has(aid)) enrichedHint.set(aid, title);
              }
            } catch {
              // Keep artist with monogram cover gracefully if a batch times out
            }
          })
        );

        for (const artist of artistsList) {
          if (!artist.artistId) continue;
          if (!artist.coverUrl && enrichedCover.has(artist.artistId)) {
            artist.coverUrl = enrichedCover.get(artist.artistId);
          }
          if (artist.trackCountLabel === 'Discografía oficial' && enrichedHint.has(artist.artistId)) {
            artist.trackCountLabel = enrichedHint.get(artist.artistId)!;
          }
        }
      }

      res.json({
        songs,
        albums,
        artists: artistsList,
        error: null,
      });
    } catch {
      res.status(502).json({
        songs: [],
        albums: [],
        artists: [],
        error: 'No se pudo consultar el catálogo de música en este momento.',
      });
    }
  });

  // Official Artist Discography page lookup (Top Songs, Albums, EPs, Singles)
  app.get('/api/music/artist', async (req: Request, res: Response) => {
    const rawId = typeof req.query.artistId === 'string' ? req.query.artistId.trim() : '';
    const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';

    let resolvedArtistId = NUMERIC_ID_REGEX.test(rawId) ? rawId : '';

    try {
      if (!resolvedArtistId && rawName && rawName.length <= 100) {
        const findParams = new URLSearchParams({
          term: rawName,
          media: 'music',
          entity: 'musicArtist',
          limit: '3',
        });
        const findRes = await fetch(`https://itunes.apple.com/search?${findParams.toString()}`, {
          signal: AbortSignal.timeout(9000),
          headers: { Accept: 'application/json' },
        });
        if (findRes.ok) {
          const findData = (await findRes.json()) as { results?: ITunesResultItem[] };
          const exact = (findData.results || []).find(
            (r) => r.artistName?.toLowerCase() === rawName.toLowerCase() && r.artistId
          );
          const pick = exact || (findData.results || []).find((r) => r.artistId);
          if (pick?.artistId) {
            resolvedArtistId = String(pick.artistId);
          }
        }
      }

      if (!resolvedArtistId) {
        res.status(404).json({ error: 'Artista no encontrado.' });
        return;
      }

      const albumLookupParams = new URLSearchParams({
        id: resolvedArtistId,
        entity: 'album',
        limit: '200',
      });
      const songLookupParams = new URLSearchParams({
        id: resolvedArtistId,
        entity: 'song',
        limit: '200',
      });

      const [albumRes, songRes] = await Promise.all([
        fetch(`https://itunes.apple.com/lookup?${albumLookupParams.toString()}`, {
          signal: AbortSignal.timeout(10000),
          headers: { Accept: 'application/json' },
        }),
        fetch(`https://itunes.apple.com/lookup?${songLookupParams.toString()}`, {
          signal: AbortSignal.timeout(10000),
          headers: { Accept: 'application/json' },
        }),
      ]);

      const albumData = albumRes.ok
        ? ((await albumRes.json()) as { results?: ITunesResultItem[] })
        : { results: [] };
      const songData = songRes.ok
        ? ((await songRes.json()) as { results?: ITunesResultItem[] })
        : { results: [] };

      const artistInfo =
        (albumData.results || []).find((i) => i.wrapperType === 'artist') ||
        (songData.results || []).find((i) => i.wrapperType === 'artist');

      const artistName = artistInfo?.artistName || rawName || 'Artista';
      const primaryGenre = artistInfo?.primaryGenreName || 'Música';

      const allReleases = (albumData.results || [])
        .filter((i) => i.wrapperType === 'collection' && i.collectionId && i.collectionName)
        .map((i) => {
          const rawTitle = i.collectionName || 'Lanzamiento';
          const cleanTitle = cleanCollectionTitle(rawTitle);
          const releaseType = inferReleaseType(rawTitle, i.trackCount);
          const year = i.releaseDate ? Number(i.releaseDate.slice(0, 4)) : new Date().getFullYear();

          return {
            id: `itunes-album-${i.collectionId}`,
            collectionId: String(i.collectionId),
            title: cleanTitle,
            artist: i.artistName || artistName,
            year: Number.isFinite(year) ? year : new Date().getFullYear(),
            trackCount: typeof i.trackCount === 'number' ? i.trackCount : 1,
            releaseType,
            coverUrl: upgradeArtworkUrl(i.artworkUrl100 || i.artworkUrl60),
            coverAccent: '#dc2626',
            coverMonogram: getMonogram(cleanTitle),
            genre: i.primaryGenreName || primaryGenre,
            _releaseMs: i.releaseDate ? Date.parse(i.releaseDate) || 0 : 0,
          };
        })
        .sort((a, b) => b._releaseMs - a._releaseMs);

      // Deduplicate identical titles within the same release type + year (e.g. clean/explicit)
      const dedupedReleases = [] as typeof allReleases;
      const seenKeys = new Set<string>();
      for (const rel of allReleases) {
        const key = `${rel.releaseType}:${rel.title.toLowerCase()}:${rel.year}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          dedupedReleases.push(rel);
        }
      }

      const stripMeta = ({ _releaseMs: _ignored, ...rest }: (typeof allReleases)[number]) => rest;

      const albums = dedupedReleases.filter((r) => r.releaseType === 'Álbum').map(stripMeta);
      const eps = dedupedReleases.filter((r) => r.releaseType === 'EP').map(stripMeta);
      const singles = dedupedReleases.filter((r) => r.releaseType === 'Single').map(stripMeta);

      const seenTopSongIds = new Set<string>();
      const topSongs = (songData.results || [])
        .filter((i) => {
          if (i.wrapperType !== 'track' || !i.trackId || !i.trackName) return false;
          const id = `itunes-track-${i.trackId}`;
          if (seenTopSongIds.has(id)) return false;
          seenTopSongIds.add(id);
          return true;
        })
        .map((i) => {
          const durationSec =
            typeof i.trackTimeMillis === 'number' && i.trackTimeMillis > 0
              ? Math.round(i.trackTimeMillis / 1000)
              : null;
          const year = i.releaseDate ? Number(i.releaseDate.slice(0, 4)) : undefined;
          return {
            id: `itunes-track-${i.trackId}`,
            title: i.trackName || 'Canción',
            artist: i.artistName || artistName,
            album: cleanCollectionTitle(i.collectionName),
            collectionId: i.collectionId ? String(i.collectionId) : undefined,
            releaseType: inferReleaseType(i.collectionName, i.trackCount),
            trackNumber: i.trackNumber,
            year: year && Number.isFinite(year) ? year : undefined,
            durationSec,
            durationLabel: formatDuration(durationSec),
            coverUrl: upgradeArtworkUrl(i.artworkUrl100 || i.artworkUrl60),
            coverAccent: '#b91c1c',
            coverMonogram: getMonogram(i.trackName || artistName),
            genre: i.primaryGenreName || primaryGenre,
            source: 'catalog' as const,
          };
        });

      const leadCover = albums[0]?.coverUrl || topSongs[0]?.coverUrl || eps[0]?.coverUrl || singles[0]?.coverUrl;

      res.json({
        artist: {
          id: `itunes-artist-${resolvedArtistId}`,
          artistId: resolvedArtistId,
          name: artistName,
          role: primaryGenre,
          coverUrl: leadCover,
          coverAccent: '#b91c1c',
          initials: getMonogram(artistName),
          trackCountLabel: `${albums.length + eps.length + singles.length} lanzamientos`,
        },
        topSongs,
        albums,
        eps,
        singles,
      });
    } catch {
      res.status(502).json({ error: 'No se pudo cargar la discografía del artista.' });
    }
  });

  // Real album / EP / single tracklist lookup by numeric collectionId
  app.get('/api/music/album', async (req: Request, res: Response) => {
    const rawId = typeof req.query.collectionId === 'string' ? req.query.collectionId.trim() : '';
    if (!NUMERIC_ID_REGEX.test(rawId)) {
      res.status(400).json({ error: 'Identificador de álbum no válido.' });
      return;
    }

    try {
      const params = new URLSearchParams({
        id: rawId,
        entity: 'song',
        limit: '50',
      });
      const response = await fetch(`https://itunes.apple.com/lookup?${params.toString()}`, {
        signal: AbortSignal.timeout(9000),
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        res.status(502).json({ error: 'No se pudo cargar el detalle del lanzamiento.' });
        return;
      }

      const data = (await response.json()) as { results?: ITunesResultItem[] };
      const items = Array.isArray(data.results) ? data.results : [];
      const col = items.find((i) => i.wrapperType === 'collection') || items[0];

      if (!col || !col.collectionName) {
        res.status(404).json({ error: 'Lanzamiento no encontrado.' });
        return;
      }

      const cleanTitle = cleanCollectionTitle(col.collectionName);
      const releaseType = inferReleaseType(col.collectionName, col.trackCount);
      const year = col.releaseDate ? Number(col.releaseDate.slice(0, 4)) : new Date().getFullYear();
      const coverUrl = upgradeArtworkUrl(col.artworkUrl100 || col.artworkUrl60);

      const album = {
        id: `itunes-album-${rawId}`,
        collectionId: rawId,
        title: cleanTitle,
        artist: col.artistName || 'Artista',
        year: Number.isFinite(year) ? year : new Date().getFullYear(),
        trackCount: typeof col.trackCount === 'number' ? col.trackCount : items.filter((i) => i.trackId).length,
        releaseType,
        coverUrl,
        coverAccent: '#b91c1c',
        coverMonogram: getMonogram(cleanTitle),
        genre: col.primaryGenreName || 'Música',
      };

      const tracks = items
        .filter((i) => i.wrapperType === 'track' && i.trackId && i.trackName)
        .map((i, idx) => {
          const durationSec =
            typeof i.trackTimeMillis === 'number' && i.trackTimeMillis > 0
              ? Math.round(i.trackTimeMillis / 1000)
              : null;
          return {
            id: `itunes-track-${i.trackId}`,
            title: i.trackName || 'Pista',
            artist: i.artistName || album.artist,
            album: album.title,
            collectionId: rawId,
            releaseType: album.releaseType,
            trackNumber: i.trackNumber || idx + 1,
            year: album.year,
            durationSec,
            durationLabel: formatDuration(durationSec),
            coverUrl: upgradeArtworkUrl(i.artworkUrl100 || i.artworkUrl60) || coverUrl,
            coverAccent: '#b91c1c',
            coverMonogram: getMonogram(i.trackName || album.title),
            genre: i.primaryGenreName || album.genre,
            source: 'catalog' as const,
          };
        });

      res.json({ album, tracks });
    } catch {
      res.status(502).json({ error: 'No se pudo consultar la lista de canciones.' });
    }
  });

  // Smart YouTube resolver supporting mode=audio (clean studio track) and mode=video (distinct official music video)
  app.get('/api/youtube/resolve', async (req: Request, res: Response) => {
    const apiKey = getYouTubeApiKey();
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const rawArtist = typeof req.query.artist === 'string' ? req.query.artist.trim() : '';
    const rawAlbum = typeof req.query.album === 'string' ? req.query.album.trim() : '';
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawExclude = typeof req.query.excludeVideoId === 'string' ? req.query.excludeVideoId.trim() : '';
    const excludeVideoId = YOUTUBE_ID_REGEX.test(rawExclude) ? rawExclude : '';
    const rawDuration = typeof req.query.durationSec === 'string' ? Number(req.query.durationSec) : NaN;
    const expectedDurationSec =
      Number.isFinite(rawDuration) && rawDuration > 0 && rawDuration < 7200
        ? Math.round(rawDuration)
        : null;
    const mode = req.query.mode === 'video' ? 'video' : 'audio';

    const cleanTitle = rawTitle ? cleanTrackTitleForSearch(rawTitle) : '';
    const primaryArtist = rawArtist ? splitArtistNames(rawArtist)[0] || rawArtist : '';

    const primaryQuery =
      cleanTitle && primaryArtist
        ? mode === 'video'
          ? `${primaryArtist} ${cleanTitle} official video`
          : `${primaryArtist} ${cleanTitle}`
        : rawQuery;

    if (!primaryQuery || primaryQuery.length > 140) {
      res.status(400).json({
        configured: Boolean(apiKey),
        videoId: null,
        candidates: [],
        hasOfficialVideo: false,
        error: 'Consulta no válida.',
      });
      return;
    }

    const matchTargetTitle = rawTitle || rawQuery;
    const matchTargetArtist = rawArtist || '';
    const resolveCacheKey = `yt-resolve:${mode}:${normalizeMatchText(matchTargetTitle)}:${normalizeMatchText(matchTargetArtist)}:${normalizeMatchText(rawAlbum)}:${excludeVideoId}:${expectedDurationSec || 0}`;
    const cachedResolve = getCached<Record<string, unknown>>(resolveCacheKey);
    if (cachedResolve) {
      res.json(cachedResolve);
      return;
    }

    const searchCandidates = async (
      query: string,
      maxResults: number,
      preferMusicCategory: boolean,
      preferPublic: boolean
    ): Promise<{
      items: YouTubeSearchItem[];
      publicDurations: Map<string, number>;
      usedPublic: boolean;
    }> => {
      if (apiKey && !preferPublic) {
        try {
          const apiResult = await fetchYouTubeVideos(query, maxResults, apiKey, preferMusicCategory);
          if (apiResult.ok) {
            return {
              items: apiResult.items,
              publicDurations: new Map(),
              usedPublic: false,
            };
          }
        } catch {
          console.warn('[youtube] Data API resolve threw, falling back to public search');
        }
      }
      const pub = await searchYouTubePublicVideos(query, Math.max(maxResults, 20));
      return {
        items: pub.items,
        publicDurations: pub.durations,
        usedPublic: true,
      };
    };

    try {
      const firstResult = await searchCandidates(primaryQuery, 15, true, false);
      let usedPublicFallback = firstResult.usedPublic;

      const itemById = new Map<string, YouTubeSearchItem>();
      const publicDurationMap = new Map<string, number>(firstResult.publicDurations);
      for (const item of firstResult.items) {
        const id = item.id?.videoId || '';
        if (YOUTUBE_ID_REGEX.test(id) && !itemById.has(id)) {
          itemById.set(id, item);
        }
      }

      const scoreItems = async (items: YouTubeSearchItem[]) => {
        const ids = items
          .map((item) => item.id?.videoId || '')
          .filter((id) => YOUTUBE_ID_REGEX.test(id));
        const detailMap =
          apiKey && !usedPublicFallback
            ? await filterEmbeddableVideoIds(ids, apiKey)
            : new Map<string, { durationSec: number | null; embeddable: boolean }>();

        return items
          .filter((item) => {
            const id = item.id?.videoId || '';
            if (!YOUTUBE_ID_REGEX.test(id)) return false;
            const meta = detailMap.get(id);
            return meta ? meta.embeddable : true;
          })
          .map((item) => {
            const id = item.id!.videoId!;
            const meta = detailMap.get(id);
            const durationSec = meta?.durationSec ?? publicDurationMap.get(id) ?? null;
            const result = scoreVideoCandidate(
              item,
              mode,
              matchTargetTitle,
              matchTargetArtist,
              rawAlbum,
              expectedDurationSec,
              durationSec
            );
            return {
              id,
              title: decodeHtmlEntities(item.snippet?.title || ''),
              durationSec,
              ...result,
            };
          })
          .sort((a, b) => b.score - a.score);
      };

      let ranked = await scoreItems(Array.from(itemById.values()));
      let matchedList = ranked.filter((r) => r.matched);
      let cleanOriginalMatches = matchedList.filter((r) => !r.hasVersionMismatch);

      const needsSecondQuery =
        cleanTitle &&
        primaryArtist &&
        (cleanOriginalMatches.length === 0 ||
          (mode === 'video' &&
            !cleanOriginalMatches.some((m) => m.isOfficialVideo && m.id !== excludeVideoId)) ||
          (mode === 'audio' && !cleanOriginalMatches.some((m) => m.isStudioAudio)));

      // Targeted secondary query to ensure audio mode finds pure Topic/Official Audio and video mode finds distinct Official Video
      if (needsSecondQuery) {
        const albumHint =
          rawAlbum &&
          normalizeMatchText(rawAlbum) !== normalizeMatchText(cleanTitle) &&
          rawAlbum.length <= 40
            ? rawAlbum
            : '';
        const fallbackQuery =
          mode === 'video'
            ? `${primaryArtist} ${cleanTitle} video oficial`
            : cleanOriginalMatches.length === 0 && albumHint
              ? `${primaryArtist} ${cleanTitle} ${albumHint}`
              : `${primaryArtist} ${cleanTitle} official audio`;
        try {
          const secondResult = await searchCandidates(
            fallbackQuery,
            12,
            false,
            usedPublicFallback
          );
          if (secondResult.usedPublic) usedPublicFallback = true;
          for (const [vid, dur] of secondResult.publicDurations.entries()) {
            if (!publicDurationMap.has(vid)) publicDurationMap.set(vid, dur);
          }
          let addedNew = false;
          for (const item of secondResult.items) {
            const id = item.id?.videoId || '';
            if (YOUTUBE_ID_REGEX.test(id) && !itemById.has(id)) {
              itemById.set(id, item);
              addedNew = true;
            }
          }
          if (addedNew) {
            ranked = await scoreItems(Array.from(itemById.values()));
            matchedList = ranked.filter((r) => r.matched);
            cleanOriginalMatches = matchedList.filter((r) => !r.hasVersionMismatch);
          }
        } catch {
          // Keep candidates from the first query if the secondary lookup fails
        }
      }

      if (mode === 'video') {
        const officialMatches = cleanOriginalMatches.filter((m) => m.isOfficialVideo);
        const distinctOfficialMatches = excludeVideoId
          ? officialMatches.filter((m) => m.id !== excludeVideoId)
          : officialMatches;
        let selectedVideos =
          distinctOfficialMatches.length > 0 ? distinctOfficialMatches : officialMatches;

        if (usedPublicFallback && selectedVideos.length > 0) {
          const rejected = await getRejectedEmbedVideoIds(selectedVideos.map((v) => v.id));
          if (rejected.size > 0) {
            selectedVideos = selectedVideos.filter((v) => !rejected.has(v.id));
          }
        }

        const bestOfficial = selectedVideos[0];

        if (!bestOfficial) {
          res.status(404).json({
            configured: true,
            videoId: null,
            candidates: [],
            hasOfficialVideo: false,
            sourceType: 'video',
            sameAsAudio: false,
            error: 'No se encontró un video oficial original insertable para esta canción.',
          });
          return;
        }
        const payload = {
          configured: true,
          videoId: bestOfficial.id,
          candidates: selectedVideos.slice(0, 5).map((r) => r.id),
          hasOfficialVideo: true,
          sourceType: 'video',
          sameAsAudio: Boolean(excludeVideoId && bestOfficial.id === excludeVideoId),
          durationSec: bestOfficial.durationSec,
          youtubeUrl: `https://www.youtube.com/watch?v=${bestOfficial.id}`,
          error: null,
        };
        setCached(resolveCacheKey, payload, RESOLVE_CACHE_TTL_MS);
        res.json(payload);
        return;
      }

      const preferredPool =
        cleanOriginalMatches.length > 0 ? cleanOriginalMatches : matchedList;
      const studioAudioPool = preferredPool.filter((m) => m.isStudioAudio);
      let audioPool = studioAudioPool.length > 0 ? studioAudioPool : preferredPool;

      if (usedPublicFallback && audioPool.length > 0) {
        const rejected = await getRejectedEmbedVideoIds(audioPool.map((v) => v.id));
        if (rejected.size > 0) {
          const filtered = audioPool.filter((v) => !rejected.has(v.id));
          if (filtered.length > 0) audioPool = filtered;
        }
      }

      const bestAudio = audioPool[0];

      if (!bestAudio) {
        res.status(404).json({
          configured: true,
          videoId: null,
          candidates: [],
          hasOfficialVideo: false,
          sourceType: 'audio',
          sameAsAudio: false,
          error: 'No se encontró la versión original de esta canción en YouTube.',
        });
        return;
      }

      const payload = {
        configured: true,
        videoId: bestAudio.id,
        candidates: audioPool.slice(0, 5).map((r) => r.id),
        hasOfficialVideo: false,
        sourceType: bestAudio.isStudioAudio ? 'audio' : 'video',
        sameAsAudio: false,
        durationSec: bestAudio.durationSec,
        youtubeUrl: `https://www.youtube.com/watch?v=${bestAudio.id}`,
        error: null,
      };
      setCached(resolveCacheKey, payload, RESOLVE_CACHE_TTL_MS);
      res.json(payload);
    } catch {
      res.status(502).json({
        configured: true,
        videoId: null,
        candidates: [],
        hasOfficialVideo: false,
        error: 'No se pudo resolver el contenido en YouTube.',
      });
    }
  });

  // Safe server-side oEmbed proxy for single YouTube video IDs
  app.get('/api/youtube/oembed', async (req: Request, res: Response) => {
    const rawId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    if (!YOUTUBE_ID_REGEX.test(rawId)) {
      res.status(400).json({ error: 'Identificador de YouTube no válido.' });
      return;
    }

    try {
      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(rawId)}`;
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
      const response = await fetch(oembedUrl, {
        signal: AbortSignal.timeout(8000),
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        res.status(404).json({ error: 'No se encontraron metadatos para este video.' });
        return;
      }

      const data = (await response.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };

      const fallbackThumb = `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg`;
      res.json({
        videoId: rawId,
        title: typeof data.title === 'string' ? data.title : `Video de YouTube (${rawId})`,
        author_name: typeof data.author_name === 'string' ? data.author_name : 'Canal de YouTube',
        thumbnail_url: safeHttpsUrl(data.thumbnail_url, fallbackThumb),
      });
    } catch {
      res.status(502).json({ error: 'No se pudo consultar YouTube oEmbed.' });
    }
  });

  // Real YouTube Data API v3 repertoire search (maxResults up to 50, channelId & pageToken pagination)
  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const apiKey = getYouTubeApiKey();
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawChannelId = typeof req.query.channelId === 'string' ? req.query.channelId.trim() : '';
    const channelId = YOUTUBE_CHANNEL_ID_REGEX.test(rawChannelId) ? rawChannelId : undefined;
    const rawMax = typeof req.query.maxResults === 'string' ? Number(req.query.maxResults) : 40;
    const maxResults = Number.isFinite(rawMax)
      ? Math.max(1, Math.min(50, Math.floor(rawMax)))
      : 40;
    const rawPageToken = typeof req.query.pageToken === 'string' ? req.query.pageToken.trim() : '';
    const pageToken =
      rawPageToken && PAGE_TOKEN_REGEX.test(rawPageToken) ? rawPageToken : undefined;

    if (!rawQuery && !channelId) {
      res.status(400).json({
        configured: Boolean(apiKey),
        error: 'Ingresa un término de búsqueda.',
        results: [],
        nextPageToken: null,
      });
      return;
    }

    if (rawQuery.length > 120) {
      res.status(400).json({
        configured: Boolean(apiKey),
        error: 'La búsqueda es demasiado larga.',
        results: [],
        nextPageToken: null,
      });
      return;
    }

    if (!apiKey && !rawQuery) {
      res.status(503).json({
        configured: false,
        error: 'YOUTUBE_API_KEY no está configurada en los secretos del servidor.',
        results: [],
        nextPageToken: null,
      });
      return;
    }

    const cacheKey = `yt-search:${channelId || ''}:${rawQuery.toLowerCase()}:${maxResults}:${pageToken || ''}`;
    const cached = getCached<{
      configured: boolean;
      error: string | null;
      results: unknown[];
      nextPageToken: string | null;
    }>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const buildSearchResults = (
      items: YouTubeSearchItem[],
      durationLookup: (videoId: string) => { durationSec: number | null; embeddable: boolean }
    ) => {
      const seenIds = new Set<string>();
      return items
        .map((item) => {
          const videoId = item.id?.videoId || '';
          if (!YOUTUBE_ID_REGEX.test(videoId) || seenIds.has(videoId)) return null;
          seenIds.add(videoId);
          const meta = durationLookup(videoId);
          if (!meta.embeddable) return null;

          const rawTitle = decodeHtmlEntities(item.snippet?.title || `Video de YouTube (${videoId})`);
          const rawChannel = decodeHtmlEntities(item.snippet?.channelTitle || 'Canal de YouTube');
          const isTopicChannel = /\s-\s*topic$/i.test(rawChannel.trim());
          const normTitle = normalizeMatchText(rawTitle);
          const hasExplicitVideoTag = /\b(official music video|official video|video oficial|videoclip|music video|en vivo|live|concierto|concert)\b/.test(normTitle);
          const isAudioTrack =
            isTopicChannel ||
            (!hasExplicitVideoTag && /\b(official audio|audio oficial|lyric|lyrics|letra|only audio)\b/.test(normTitle));

          const cleanArtist = isTopicChannel
            ? rawChannel.replace(/\s*-\s*topic$/i, '').trim()
            : rawChannel;

          const fallbackThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          const thumb =
            item.snippet?.thumbnails?.high?.url ||
            item.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.default?.url;
          const durationSec = meta.durationSec;
          const publishedYear = item.snippet?.publishedAt
            ? Number(item.snippet.publishedAt.slice(0, 4))
            : undefined;

          return {
            id: `yt-${videoId}`,
            title: rawTitle,
            artist: cleanArtist,
            album: isAudioTrack ? 'YouTube Music' : 'YouTube Video',
            releaseType: (isAudioTrack ? 'Single' : 'Video') as ReleaseType,
            year: publishedYear && Number.isFinite(publishedYear) ? publishedYear : undefined,
            durationSec,
            durationLabel: formatDuration(durationSec),
            coverUrl: safeHttpsUrl(thumb, fallbackThumb),
            coverAccent: '#e50914',
            coverMonogram: isAudioTrack ? getMonogram(rawTitle) : 'YT',
            genre: 'YouTube Music',
            source: 'youtube' as const,
            youtubeVideoId: videoId,
            audioVideoId: isAudioTrack ? videoId : undefined,
            officialVideoId: isAudioTrack ? undefined : videoId,
            youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    };

    try {
      let apiSearchOk = false;
      let apiError: string | null = null;
      if (apiKey) {
        const searchResult = await fetchYouTubeVideos(
          rawQuery,
          maxResults,
          apiKey,
          !channelId,
          pageToken,
          channelId
        );
        if (searchResult.ok) {
          apiSearchOk = true;
          const videoIds = searchResult.items
            .map((item) => item.id?.videoId || '')
            .filter((id) => YOUTUBE_ID_REGEX.test(id));
          const detailMap = await filterEmbeddableVideoIds(videoIds, apiKey);
          const results = buildSearchResults(searchResult.items, (videoId) => {
            const meta = detailMap.get(videoId);
            return meta || { durationSec: null, embeddable: true };
          });
          const responsePayload = {
            configured: true,
            error: null,
            results,
            nextPageToken: searchResult.nextPageToken,
          };
          setCached(cacheKey, responsePayload);
          res.json(responsePayload);
          return;
        }
        apiError = searchResult.error;
      }

      if (!apiSearchOk && rawQuery && !pageToken) {
        const pub = await searchYouTubePublicVideos(rawQuery, Math.min(maxResults, 25));
        const results = buildSearchResults(pub.items, (videoId) => ({
          durationSec: pub.durations.get(videoId) ?? null,
          embeddable: true,
        }));
        if (results.length > 0) {
          const responsePayload = {
            configured: true,
            error: null,
            results,
            nextPageToken: null,
          };
          setCached(cacheKey, responsePayload);
          res.json(responsePayload);
          return;
        }
      }

      res.status(apiKey ? 502 : 503).json({
        configured: Boolean(apiKey),
        error: apiError || 'YouTube no respondió correctamente a la búsqueda.',
        results: [],
        nextPageToken: null,
      });
    } catch {
      res.status(502).json({
        configured: Boolean(apiKey),
        error: 'No se pudo completar la búsqueda en YouTube en este momento.',
        results: [],
        nextPageToken: null,
      });
    }
  });

  // Real YouTube Music artists/channels search with pagination (nextPageToken) and subscriber enrichment
  app.get('/api/youtube/artists', async (req: Request, res: Response) => {
    const apiKey = getYouTubeApiKey();
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawMax = typeof req.query.maxResults === 'string' ? Number(req.query.maxResults) : 50;
    const maxResults = Number.isFinite(rawMax)
      ? Math.max(1, Math.min(50, Math.floor(rawMax)))
      : 50;
    const rawPageToken = typeof req.query.pageToken === 'string' ? req.query.pageToken.trim() : '';
    const pageToken =
      rawPageToken && PAGE_TOKEN_REGEX.test(rawPageToken) ? rawPageToken : undefined;

    if (!rawQuery) {
      res.status(400).json({
        configured: Boolean(apiKey),
        error: 'Ingresa un término de búsqueda.',
        artists: [],
        nextPageToken: null,
      });
      return;
    }

    if (rawQuery.length > 120) {
      res.status(400).json({
        configured: Boolean(apiKey),
        error: 'La búsqueda es demasiado larga.',
        artists: [],
        nextPageToken: null,
      });
      return;
    }

    const cacheKey = `yt-artists:${rawQuery.toLowerCase()}:${maxResults}:${pageToken || ''}`;
    const cached = getCached<{
      configured: boolean;
      error: string | null;
      artists: unknown[];
      nextPageToken: string | null;
    }>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    if (!apiKey) {
      try {
        const publicArtists = await searchYouTubePublicChannels(rawQuery, Math.min(maxResults, 25));
        if (publicArtists.length > 0) {
          const payload = {
            configured: true,
            error: null,
            artists: publicArtists,
            nextPageToken: null,
          };
          setCached(cacheKey, payload);
          res.json(payload);
          return;
        }
      } catch {
        // Fall through
      }
      res.status(503).json({
        configured: false,
        error: 'YOUTUBE_API_KEY no está configurada en los secretos del servidor.',
        artists: [],
        nextPageToken: null,
      });
      return;
    }

    try {
      const searchParams = new URLSearchParams({
        part: 'snippet',
        type: 'channel',
        maxResults: String(maxResults),
        q: rawQuery,
        key: apiKey,
      });
      if (pageToken) {
        searchParams.set('pageToken', pageToken);
      }

      const artistsUrl = `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`;
      let searchRes = await fetch(artistsUrl, {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: 'application/json' },
      });

      if (
        !searchRes.ok &&
        (searchRes.status === 429 ||
          searchRes.status === 500 ||
          searchRes.status === 502 ||
          searchRes.status === 503)
      ) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        searchRes = await fetch(artistsUrl, {
          signal: AbortSignal.timeout(10000),
          headers: { Accept: 'application/json' },
        });
      }

      if (!searchRes.ok) {
        const reason = await extractYouTubeErrorReason(searchRes);
        console.warn(`[youtube] artists failed: status=${searchRes.status} reason=${reason}`);
        if (!pageToken) {
          try {
            const publicArtists = await searchYouTubePublicChannels(
              rawQuery,
              Math.min(maxResults, 25)
            );
            if (publicArtists.length > 0) {
              const payload = {
                configured: true,
                error: null,
                artists: publicArtists,
                nextPageToken: null,
              };
              setCached(cacheKey, payload);
              res.json(payload);
              return;
            }
          } catch {
            // Fall through to 502
          }
        }
        res.status(502).json({
          configured: true,
          error:
            searchRes.status === 403 || searchRes.status === 429
              ? 'La clave de YouTube alcanzó su cuota o no tiene habilitada YouTube Data API v3.'
              : 'YouTube no respondió correctamente a la búsqueda de artistas.',
          artists: [],
          nextPageToken: null,
        });
        return;
      }

      const searchData = (await searchRes.json()) as {
        items?: YouTubeChannelSearchItem[];
        nextPageToken?: string;
      };
      const items = Array.isArray(searchData.items) ? searchData.items : [];
      const nextPageToken =
        typeof searchData.nextPageToken === 'string' ? searchData.nextPageToken : null;

      const channelIds = Array.from(
        new Set(
          items
            .map((i) => i.id?.channelId || '')
            .filter((id) => YOUTUBE_CHANNEL_ID_REGEX.test(id))
        )
      );

      const detailMap = new Map<string, YouTubeChannelDetailItem>();
      if (channelIds.length > 0) {
        try {
          const detailParams = new URLSearchParams({
            part: 'snippet,statistics',
            id: channelIds.join(','),
            key: apiKey,
          });
          const detailRes = await fetch(
            `https://www.googleapis.com/youtube/v3/channels?${detailParams.toString()}`,
            {
              signal: AbortSignal.timeout(10000),
              headers: { Accept: 'application/json' },
            }
          );
          if (detailRes.ok) {
            const detailData = (await detailRes.json()) as { items?: YouTubeChannelDetailItem[] };
            for (const ch of detailData.items || []) {
              if (ch.id && YOUTUBE_CHANNEL_ID_REGEX.test(ch.id)) {
                detailMap.set(ch.id, ch);
              }
            }
          }
        } catch {
          // Keep snippet-level info gracefully if channel stats call times out
        }
      }

      const seenChannelIds = new Set<string>();
      const rawQueryNorm = normalizeMatchText(rawQuery);
      const artists = items
        .map((item) => {
          const channelId = item.id?.channelId || '';
          if (!YOUTUBE_CHANNEL_ID_REGEX.test(channelId) || seenChannelIds.has(channelId)) {
            return null;
          }
          seenChannelIds.add(channelId);
          const detail = detailMap.get(channelId);
          const rawTitle = decodeHtmlEntities(
            detail?.snippet?.title || item.snippet?.title || item.snippet?.channelTitle || 'Artista'
          );
          const isTopic = /\s-\s*topic$/i.test(rawTitle.trim());
          const isVevo = /vevo$/i.test(rawTitle.trim());
          const cleanName = isTopic ? rawTitle.replace(/\s*-\s*topic$/i, '').trim() : rawTitle;
          const thumb =
            detail?.snippet?.thumbnails?.high?.url ||
            detail?.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.high?.url ||
            item.snippet?.thumbnails?.medium?.url ||
            detail?.snippet?.thumbnails?.default?.url ||
            item.snippet?.thumbnails?.default?.url;
          const subCount = Number(detail?.statistics?.subscriberCount || 0) || 0;
          const normName = normalizeMatchText(cleanName);
          const exactBoost = normName === rawQueryNorm ? 1_000_000_000 : 0;
          const topicBoost = isTopic ? 500_000 : 0;
          const vevoBoost = isVevo ? 200_000 : 0;

          return {
            _rank: exactBoost + topicBoost + vevoBoost + subCount,
            id: `yt-artist-${channelId}`,
            channelId,
            name: cleanName,
            role: isTopic ? 'YouTube Music · Oficial' : isVevo ? 'VEVO · Canal oficial' : 'YouTube Music',
            coverUrl: thumb ? safeHttpsUrl(thumb, '') || undefined : undefined,
            coverAccent: '#e50914',
            initials: getMonogram(cleanName),
            trackCountLabel: formatSubscriberCount(
              detail?.statistics?.subscriberCount,
              detail?.statistics?.hiddenSubscriberCount
            ),
            source: 'youtube' as const,
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
        .sort((a, b) => b._rank - a._rank)
        .map(({ _rank: _ignored, ...rest }) => rest);

      const responsePayload = {
        configured: true,
        error: null,
        artists,
        nextPageToken,
      };
      setCached(cacheKey, responsePayload);
      res.json(responsePayload);
    } catch {
      res.status(502).json({
        configured: true,
        error: 'No se pudieron cargar los artistas de YouTube Music en este momento.',
        artists: [],
        nextPageToken: null,
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint no encontrado.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SONORA TV listening on http://localhost:${PORT}`);
  });
}

void startServer();
