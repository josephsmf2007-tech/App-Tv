import { Monitor, ShieldCheck, SlidersHorizontal, Tv } from 'lucide-react';
import { TVSettings } from '../../types/music';

interface SettingsViewProps {
  settings: TVSettings;
  onUpdateSettings: (patch: Partial<TVSettings>) => void;
  onClearRecent: () => void;
}

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

function ToggleRow({ title, description, checked, onToggle }: ToggleRowProps) {
  return (
    <button
      type="button"
      data-tv-item="true"
      onClick={onToggle}
      role="switch"
      aria-checked={checked}
      className="tv-focusable flex w-full items-center justify-between gap-6 rounded-xl p-4 text-left hover:bg-white/[0.04]"
    >
      <div>
        <p className="font-display text-base font-semibold text-white">{title}</p>
        <p className="mt-0.5 text-sm text-zinc-400">{description}</p>
      </div>
      <span
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-[#e50914]' : 'bg-white/[0.16]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

export function SettingsView({
  settings,
  onUpdateSettings,
  onClearRecent,
}: SettingsViewProps) {
  return (
    <div className="max-w-4xl space-y-8 pb-10">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-white lg:text-4xl">
          Ajustes
        </h1>
        <p className="mt-2 text-base text-zinc-400">
          Configuración optimizada para televisores Android TV y TV Box onn. 4K en resolución 1920x1080.
        </p>
      </div>

      {/* Android TV Options */}
      <section className="rounded-2xl bg-[#111115] p-6">
        <div className="mb-4 flex items-center gap-3 px-2">
          <Tv className="h-5 w-5 text-[#e50914]" />
          <h2 className="font-display text-xl font-semibold text-white">
            Experiencia Android TV
          </h2>
        </div>

        <div className="divide-y divide-white/[0.06]">
          <ToggleRow
            title="Navegación con control remoto (D-pad)"
            description="Permite moverse con flechas, seleccionar con OK, retroceder con Atrás y usar teclas de reproducción."
            checked={settings.androidTvMode}
            onToggle={() =>
              onUpdateSettings({ androidTvMode: !settings.androidTvMode })
            }
          />
          <ToggleRow
            title="Margen seguro de pantalla (Overscan)"
            description="Añade un borde protector para televisores que recortan los extremos de la señal HDMI."
            checked={settings.overscanSafeArea}
            onToggle={() =>
              onUpdateSettings({ overscanSafeArea: !settings.overscanSafeArea })
            }
          />
          <ToggleRow
            title="Reproducir siguiente automáticamente"
            description="Al finalizar un video real de YouTube, carga automáticamente el siguiente elemento de la cola."
            checked={settings.autoPlayQueue}
            onToggle={() =>
              onUpdateSettings({ autoPlayQueue: !settings.autoPlayQueue })
            }
          />
          <ToggleRow
            title="Mostrar video al iniciar reproducción"
            description="Muestra el reproductor oficial de YouTube en pantalla cuando se carga un nuevo enlace."
            checked={settings.showVideoOverlay}
            onToggle={() =>
              onUpdateSettings({ showVideoOverlay: !settings.showVideoOverlay })
            }
          />
        </div>
      </section>

      {/* Reproducción y búsqueda */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl bg-[#111115] p-6">
          <div className="flex items-center gap-3">
            <SlidersHorizontal className="h-5 w-5 text-[#e50914]" />
            <h2 className="font-display text-lg font-semibold text-white">
              Reproductor dual Audio y Video
            </h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Alterna al instante entre la versión de audio de estudio y el video oficial de cada canción con transición suave y sincronizada.
          </p>
        </div>

        <div className="rounded-2xl bg-[#111115] p-6">
          <div className="flex items-center gap-3">
            <Monitor className="h-5 w-5 text-[#e50914]" />
            <h2 className="font-display text-lg font-semibold text-white">
              Búsqueda completa en vivo
            </h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Explora canciones, álbumes, EPs, singles, artistas con el mismo nombre o variantes y videos oficiales con respaldo automático para mantener la reproducción activa.
          </p>
        </div>
      </section>

      {/* Maintenance */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#111115] p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-zinc-400" />
          <div>
            <p className="font-display text-base font-semibold text-white">
              Historial de música reciente
            </p>
            <p className="mt-0.5 text-sm text-zinc-400">
              Limpia el registro local de videos reproducidos recientemente en este navegador o TV Box.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-tv-item="true"
          onClick={onClearRecent}
          className="tv-focusable tv-focusable-btn rounded-xl bg-white/[0.08] px-5 py-3 text-sm font-medium text-white hover:bg-white/[0.16] whitespace-nowrap shrink-0"
        >
          Limpiar historial
        </button>
      </section>
    </div>
  );
}
