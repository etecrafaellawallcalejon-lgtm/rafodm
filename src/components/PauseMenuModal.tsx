import { useState } from 'react';
import { Dices, Keyboard, Mountain, Pause, Play, RotateCcw, SlidersHorizontal, Trash2, Upload, User, Volume2, VolumeX } from 'lucide-react';
import type { ProceduralTerrainConfig } from '../types/terrain';
import { REAL_CHARACTER_META, type RealCharacterId } from '../engine/realAssetLoader';
import { ODM_SOUND_SLOT_LABELS, type ODMSoundSlot } from '../engine/odmAudio';

interface PauseMenuModalProps {
  terrainConfig: ProceduralTerrainConfig;
  realCharacter: RealCharacterId;
  sensitivity: number;
  baseFov: number;
  audioEnabled: boolean;
  customSoundNames: Partial<Record<ODMSoundSlot, string>>;
  onApplyTerrain: (next: ProceduralTerrainConfig) => void;
  onChangeRealCharacter: (charId: RealCharacterId) => void;
  onChangeSensitivity: (val: number) => void;
  onChangeBaseFov: (val: number) => void;
  onToggleAudio: () => void;
  onUploadCustomSound: (slot: ODMSoundSlot, file: File) => Promise<string> | undefined;
  onClearCustomSound: (slot: ODMSoundSlot) => void;
  onPreviewSound: (slot: ODMSoundSlot) => void;
  onRestartGame: () => void;
  onResume: () => void;
}

const CONTROL_GROUPS: { title: string; accent: string; items: { key: string; desc: string }[] }[] = [
  {
    title: 'Movimento & Câmera',
    accent: 'text-sky-300',
    items: [
      { key: 'WASD', desc: 'Mover personagem / controle no ar' },
      { key: 'Shift', desc: 'Correr no solo / Gás boost no ar' },
      { key: 'Espaço', desc: 'Pular / Wall-Kick / Dash no ar' },
      { key: 'C / Ctrl', desc: 'Agachar' },
      { key: 'Mouse', desc: 'Girar câmera' },
      { key: 'V / Scroll', desc: 'Alternar ou aproximar 1ª / 3ª pessoa' },
    ],
  },
  {
    title: 'Equipamento ODM & Menu',
    accent: 'text-amber-300',
    items: [
      { key: 'Q', desc: 'Gancho esquerdo' },
      { key: 'E', desc: 'Gancho direito' },
      { key: 'R', desc: 'Gancho duplo simultâneo' },
      { key: 'Shift (ar)', desc: 'Impulso de gás pressurizado' },
      { key: 'ESC', desc: 'Pausar / configurar terreno' },
    ],
  },
];

export function PauseMenuModal({
  terrainConfig,
  realCharacter,
  sensitivity,
  baseFov,
  audioEnabled,
  onApplyTerrain,
  onChangeRealCharacter,
  onChangeSensitivity,
  onChangeBaseFov,
  onToggleAudio,
  customSoundNames,
  onUploadCustomSound,
  onClearCustomSound,
  onPreviewSound,
  onRestartGame,
  onResume,
}: PauseMenuModalProps) {
  const [activeTab, setActiveTab] = useState<'config' | 'controls' | 'audio'>('config');
  const [audioStatus, setAudioStatus] = useState<string>('');
  const [draft, setDraft] = useState<ProceduralTerrainConfig>({ ...terrainConfig });

  const update = <K extends keyof ProceduralTerrainConfig>(key: K, value: ProceduralTerrainConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleRandomSeed = () => {
    update('seed', Math.floor(100 + Math.random() * 99999));
  };

  const handleApply = () => {
    onApplyTerrain(draft);
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0b0e14]/86 p-4">
      <div className="w-full max-w-[680px] max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0f141e] p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Pause className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-2xl font-bold text-white tracking-tight leading-none">
                Menu de Configurações
              </h2>
              <p className="mt-1 text-xs font-mono text-slate-400">
                Jogo pausado · Pressione ESC para voltar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onResume}
            className="flex items-center gap-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] px-4 py-2 text-xs font-semibold text-[#0b0e14] cursor-pointer transition-colors"
          >
            <Play className="h-3.5 w-3.5" />
            Continuar
          </button>
        </div>

        {/* Tab Bar */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#0b0e14] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('config')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'config'
                ? 'bg-[#1e2636] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
            Configurações &amp; Terreno
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('controls')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'controls'
                ? 'bg-[#1e2636] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5 text-amber-400" />
            Controles
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audio')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'audio'
                ? 'bg-[#1e2636] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5 text-sky-400" />
            Áudio &amp; Sons
          </button>
        </div>

        {activeTab === 'audio' ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-white/10 bg-[#121824] p-3 text-xs text-slate-300 leading-relaxed">
              Os sons padrão foram reformulados (passos, disparo do gancho, impacto seco na parede sem apito, gás pressurizado, air dash, pouso e vento suave). Se quiser usar seus próprios arquivos <span className="font-mono text-sky-300">.wav / .mp3 / .ogg</span>, carregue em qualquer espaço abaixo para testar na hora:
            </div>
            {audioStatus && (
              <div className="text-[11px] font-mono text-emerald-300 px-1">{audioStatus}</div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(Object.keys(ODM_SOUND_SLOT_LABELS) as ODMSoundSlot[]).map((slot) => {
                const customName = customSoundNames[slot];
                return (
                  <div
                    key={slot}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#121824] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">
                        {ODM_SOUND_SLOT_LABELS[slot]}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {customName ? customName : 'Padrão (reformulado)'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onPreviewSound(slot)}
                        title="Ouvir"
                        className="rounded border border-white/12 bg-[#1a2232] hover:bg-[#243046] p-1.5 text-slate-200 cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                      <label
                        title="Carregar áudio"
                        className="rounded border border-white/12 bg-[#1a2232] hover:bg-[#243046] p-1.5 text-sky-300 cursor-pointer"
                      >
                        <Upload className="h-3 w-3" />
                        <input
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const promise = onUploadCustomSound(slot, file);
                            if (promise) {
                              void promise
                                .then(() => setAudioStatus(`Carregado: ${file.name}`))
                                .catch(() => setAudioStatus(`Falha ao decodificar ${file.name}`));
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {customName && (
                        <button
                          type="button"
                          onClick={() => {
                            onClearCustomSound(slot);
                            setAudioStatus(`Restaurado padrão: ${ODM_SOUND_SLOT_LABELS[slot]}`);
                          }}
                          title="Restaurar padrão"
                          className="rounded border border-white/12 bg-[#1a2232] hover:bg-rose-950/60 p-1.5 text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : activeTab === 'controls' ? (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {CONTROL_GROUPS.map((group) => (
              <div
                key={group.title}
                className="rounded-xl border border-white/10 bg-[#121824] p-3.5"
              >
                <div className={`text-xs font-mono uppercase tracking-wider mb-2.5 ${group.accent}`}>
                  {group.title}
                </div>
                <div className="space-y-2">
                  {group.items.map((item) => (
                    <div key={item.key} className="flex items-start justify-between gap-3 text-xs">
                      <span className="shrink-0 rounded border border-white/15 bg-[#0b0e14] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {item.key}
                      </span>
                      <span className="text-right text-slate-300 leading-snug">
                        {item.desc}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* World Mode Toggle */}
            <div className="mt-5">
              <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-2">
                Modo do Mundo
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => update('mode', 'arena')}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                    draft.mode === 'arena'
                      ? 'border-[#f59e0b] bg-[#211c12] text-white'
                      : 'border-white/10 bg-[#141a26] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-sm font-semibold">Vila Real Murada</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">Construções e muralhas originais</div>
                </button>
                <button
                  type="button"
                  onClick={() => update('mode', 'procedural')}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                    draft.mode === 'procedural'
                      ? 'border-emerald-400 bg-[#12241c] text-white'
                      : 'border-white/10 bg-[#141a26] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <Mountain className="h-4 w-4 text-emerald-400" />
                    Terreno Infinito
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">Noise, seed, casas e árvores</div>
                </button>
              </div>
            </div>

            {/* Procedural Terrain Noise & Seed Controls */}
            <div className="mt-5 rounded-xl border border-white/10 bg-[#121824] p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-mono uppercase tracking-wider text-emerald-300">
                  Geração Procedural (Perlin / Noise)
                </span>
                <button
                  type="button"
                  onClick={handleRandomSeed}
                  className="flex items-center gap-1.5 rounded-md border border-white/12 bg-[#1a2232] hover:bg-[#243046] px-2.5 py-1 text-[11px] font-mono text-slate-200 cursor-pointer"
                >
                  <Dices className="h-3.5 w-3.5 text-amber-400" />
                  Seed Aleatória
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center justify-between text-xs text-slate-300 font-mono mb-1">
                    <span>Seed</span>
                  </label>
                  <input
                    type="number"
                    value={draft.seed}
                    onChange={(e) => update('seed', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-white/12 bg-[#0b0e14] px-3 py-1.5 font-mono text-sm text-white outline-none focus:border-amber-400 tabular-nums"
                  />
                </div>

                <div>
                  <label className="flex items-center justify-between text-xs text-slate-300 font-mono mb-1 tabular-nums">
                    <span>Distância de Chunks</span>
                    <span className="text-amber-300">{draft.viewDistance}</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={4}
                    step={1}
                    value={draft.viewDistance}
                    onChange={(e) => update('viewDistance', Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="flex items-center justify-between text-xs text-slate-300 font-mono mb-1 tabular-nums">
                    <span>Altura do Relevo</span>
                    <span className="text-amber-300">{draft.heightAmplitude}m</span>
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={32}
                    step={1}
                    value={draft.heightAmplitude}
                    onChange={(e) => update('heightAmplitude', Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="flex items-center justify-between text-xs text-slate-300 font-mono mb-1 tabular-nums">
                    <span>Escala do Noise</span>
                    <span className="text-amber-300">{draft.noiseScale.toFixed(3)}</span>
                  </label>
                  <input
                    type="range"
                    min={0.008}
                    max={0.045}
                    step={0.002}
                    value={draft.noiseScale}
                    onChange={(e) => update('noiseScale', Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="flex items-center justify-between text-xs text-slate-300 font-mono mb-1 tabular-nums">
                    <span>Densidade de Árvores</span>
                    <span className="text-emerald-300">{Math.round(draft.treeDensity * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={draft.treeDensity}
                    onChange={(e) => update('treeDensity', Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="flex items-center justify-between text-xs text-slate-300 font-mono mb-1 tabular-nums">
                    <span>Densidade de Casas</span>
                    <span className="text-emerald-300">{Math.round(draft.houseDensity * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={draft.houseDensity}
                    onChange={(e) => update('houseDensity', Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleApply}
                className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 py-2 text-xs font-semibold text-[#0b0e14] cursor-pointer transition-colors"
              >
                Aplicar e Regenerar Mundo
              </button>
            </div>

            {/* Character 3D Model Selector (Real Assets) */}
            <div className="mt-4 rounded-xl border border-white/10 bg-[#121824] p-4">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300 mb-2.5">
                <User className="h-3.5 w-3.5" />
                <span>Personagem Real (player.prefab)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {REAL_CHARACTER_META.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeRealCharacter(opt.id)}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                      realCharacter === opt.id
                        ? 'border-amber-400 bg-[#2a2112] text-white'
                        : 'border-white/10 bg-[#0b0e14]/70 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] font-mono text-slate-400">{opt.role}</div>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                Meshes e texturas originais carregados de <span className="font-mono text-slate-200">Mesh/</span> e <span className="font-mono text-slate-200">Texture2D/</span>. Titãs (Colossal, Rogue, Smiling) possuem apenas <span className="font-mono">.meta</span> sem mesh no repositório; <span className="font-mono">Texture2D.zip</span> está via Git LFS.
              </p>
            </div>

            {/* Gameplay & Camera Settings */}
            <div className="mt-4 rounded-xl border border-white/10 bg-[#121824] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="flex items-center justify-between text-xs text-slate-300 font-mono mb-1 tabular-nums">
                  <span>Sensibilidade do Mouse</span>
                  <span className="text-sky-300">{sensitivity.toFixed(1)}</span>
                </label>
                <input
                  type="range"
                  min={0.6}
                  max={5.0}
                  step={0.2}
                  value={sensitivity}
                  onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs text-slate-300 font-mono mb-1 tabular-nums">
                  <span>Campo de Visão (FOV)</span>
                  <span className="text-sky-300">{Math.round(baseFov)}°</span>
                </label>
                <input
                  type="range"
                  min={55}
                  max={95}
                  step={1}
                  value={baseFov}
                  onChange={(e) => onChangeBaseFov(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            </div>
          </>
        )}

        {/* Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onToggleAudio}
            className="flex items-center gap-2 rounded-lg border border-white/12 bg-[#1a2232] hover:bg-[#243046] px-3.5 py-2 text-xs font-medium text-slate-200 cursor-pointer"
          >
            {audioEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
            Áudio: {audioEnabled ? 'Ligado' : 'Desligado'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRestartGame}
              className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1a2232] hover:bg-[#243046] px-3.5 py-2 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar Jogo
            </button>
            <button
              type="button"
              onClick={onResume}
              className="rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] px-4 py-2 text-xs font-semibold text-[#0b0e14] cursor-pointer"
            >
              Voltar ao Jogo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
