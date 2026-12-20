import { useState } from 'react';
import { Disc3 } from 'lucide-react';

interface CoverArtProps {
  src?: string;
  alt: string;
  monogram: string;
  accent?: string;
  rounded?: 'square' | 'circle';
  className?: string;
  showFallbackIcon?: boolean;
}

/**
 * Carátula musical resiliente con fallback tipográfico editorial.
 * Nunca muestra marcos rotos ni imágenes vacías.
 */
export function CoverArt({
  src,
  alt,
  monogram,
  accent = '#b91c1c',
  rounded = 'square',
  className = '',
  showFallbackIcon = false,
}: CoverArtProps) {
  const [failed, setFailed] = useState(false);
  const shapeClass = rounded === 'circle' ? 'rounded-full' : 'rounded-xl';

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#141418] ${shapeClass} ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-[#15151a] ${shapeClass} ${className}`}
      style={{
        backgroundImage: `radial-gradient(circle at 75% 22%, ${accent}55 0%, rgba(17,17,21,0.92) 60%, #0d0d10 100%)`,
      }}
      aria-label={alt}
    >
      {showFallbackIcon ? (
        <Disc3 className="h-1/2 w-1/2 text-zinc-400" strokeWidth={1.5} />
      ) : (
        <span className="font-display text-3xl font-semibold tracking-tight text-white/90 select-none">
          {monogram}
        </span>
      )}
    </div>
  );
}
