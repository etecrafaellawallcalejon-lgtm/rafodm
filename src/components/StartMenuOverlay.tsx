import { Eye, Mountain, Play, Users } from 'lucide-react';

interface StartMenuOverlayProps {
  loadingAssets: boolean;
  loadProgress: number;
  loadLabel: string;
  loadError: string | null;
  onPlay: () => void;
  onInspectCharacters: () => void;
  onExploreVillage: () => void;
  onPlayProcedural: () => void;
}

export function StartMenuOverlay({
  loadingAssets,
  loadProgress,
  loadLabel,
  loadError,
  onPlay,
  onInspectCharacters,
  onExploreVillage,
  onPlayProcedural,
}: StartMenuOverlayProps) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0b0e14]/76">
      <div className="w-[min(460px,92vw)] rounded-2xl border border-white/15 bg-[#101520]/96 px-7 py-8 text-center shadow-2xl">
        <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-amber-400">
          Attack on Titan · Assets Reais
        </div>
        <h1 className="mt-1.5 font-display text-4xl font-bold tracking-tight text-white">
          ODM Gear 3D
        </h1>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
          Eren, Mikasa, Levi e Erwin com equipamento ODM e vila murada renderizados diretamente das meshes e texturas originais do repositório.
        </p>

        {loadingAssets && (
          <div className="mt-5 text-left">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mb-1.5 tabular-nums">
              <span>{loadLabel}</span>
              <span>{loadProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800 border border-white/10">
              <div
                className="h-full bg-amber-400 transition-[width] duration-150"
                style={{ width: `${Math.max(4, loadProgress)}%` }}
              />
            </div>
          </div>
        )}

        {loadError && (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
            {loadError}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={loadingAssets}
            onClick={onPlay}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-50 px-5 py-3 text-sm font-bold text-[#0b0e14] cursor-pointer transition-colors"
          >
            <Play className="h-4 w-4 fill-current" />
            Jogar na Vila Real
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={loadingAssets}
              onClick={onInspectCharacters}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#1a2232] hover:bg-[#243046] disabled:opacity-50 px-3 py-2.5 text-xs font-semibold text-slate-100 cursor-pointer transition-colors"
            >
              <Users className="h-4 w-4 text-sky-400" />
              Inspecionar 360°
            </button>

            <button
              type="button"
              disabled={loadingAssets}
              onClick={onExploreVillage}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#1a2232] hover:bg-[#243046] disabled:opacity-50 px-3 py-2.5 text-xs font-semibold text-slate-100 cursor-pointer transition-colors"
            >
              <Eye className="h-4 w-4 text-amber-400" />
              Explorar Vila
            </button>
          </div>

          <button
            type="button"
            disabled={loadingAssets}
            onClick={onPlayProcedural}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#141a26] hover:bg-[#1d2638] disabled:opacity-50 px-5 py-2 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
          >
            <Mountain className="h-3.5 w-3.5" />
            Terreno Infinito Procedural
          </button>
        </div>

        <p className="mt-5 font-mono text-[11px] text-slate-400">
          WASD mover · Q/E ganchos · Espaço dash · Arrastar/Scroll órbita
        </p>
      </div>
    </div>
  );
}
