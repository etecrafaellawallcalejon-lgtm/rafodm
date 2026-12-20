import { RotateCcw } from 'lucide-react';
import { DEFAULT_ODM_PARAMS, ODM_PRESETS, type ODMParams } from '../types/odm';

interface ParameterTunerViewProps {
  params: ODMParams;
  activePresetId: string;
  onChangeParams: (next: ODMParams) => void;
  onSelectPreset: (presetId: string) => void;
}

interface SliderSpec {
  key: keyof ODMParams;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  desc: string;
}

const GROUPS: { title: string; subtitle: string; sliders: SliderSpec[] }[] = [
  {
    title: '01. Gancho & Física de Pêndulo',
    subtitle: 'Define alcance, tração radial, carretel ativo e liberdade de curva com WASD no ar.',
    sliders: [
      { key: 'maxRange', label: 'Alcance Máximo', unit: 'm', min: 30, max: 160, step: 1, desc: 'Distância máxima do raycast de ancoragem.' },
      { key: 'pullAcceleration', label: 'Aceleração de Tração', unit: 'm/s²', min: 20, max: 100, step: 1, desc: 'Força contínua de puxada em direção à âncora.' },
      { key: 'reelSpeed', label: 'Velocidade do Carretel', unit: 'm/s', min: 5, max: 55, step: 1, desc: 'Taxa em que a corda encurta enquanto segura Q/E.' },
      { key: 'maxHookSpeed', label: 'Velocidade Limite', unit: 'm/s', min: 20, max: 80, step: 1, desc: 'Teto físico de velocidade durante voos com gancho.' },
      { key: 'tensionStiffness', label: 'Rigidez do Pêndulo', unit: '', min: 0, max: 1, step: 0.05, desc: 'Quanto da velocidade radial externa é convertida em arco.' },
      { key: 'tangentialBoost', label: 'Curva Tangencial (A/D)', unit: 'm/s²', min: 0, max: 40, step: 1, desc: 'Controle lateral ao balançar em volta de torres.' },
      { key: 'attachDashImpulse', label: 'Impulso Inicial', unit: 'm/s', min: 0, max: 24, step: 0.5, desc: 'Chute imediato ao prender o primeiro gancho.' },
      { key: 'dualHookFanOffset', label: 'Abertura Gancho Duplo', unit: '', min: 0, max: 2, step: 0.05, desc: 'Separação lateral automática ao pressionar R.' },
    ],
  },
  {
    title: '02. Sistema de Gás Pressurizado',
    subtitle: 'Controla bursts aéreos com Shift, consumo contínuo e recarga automática.',
    sliders: [
      { key: 'maxGas', label: 'Capacidade do Cilindro', unit: '', min: 40, max: 200, step: 5, desc: 'Volume total de gás disponível nos dois tanques.' },
      { key: 'boostImpulse', label: 'Impulso de Burst', unit: 'm/s', min: 0, max: 32, step: 1, desc: 'Aceleração instantânea ao acionar o jato no ar.' },
      { key: 'continuousBoostForce', label: 'Empuxo Contínuo', unit: 'm/s²', min: 0, max: 75, step: 1, desc: 'Força aplicada enquanto mantém Shift pressionado.' },
      { key: 'gasBurnRate', label: 'Taxa de Consumo', unit: '/s', min: 5, max: 50, step: 1, desc: 'Gás consumido por segundo no jato contínuo.' },
      { key: 'gasRechargeRate', label: 'Taxa de Recarga', unit: '/s', min: 4, max: 40, step: 1, desc: 'Velocidade de repressurização após o delay.' },
    ],
  },
  {
    title: '03. Câmera & Sensação de Velocidade',
    subtitle: 'Distância confortável em 3ª pessoa, pullback dinâmico, FOV independente 1P/3P e efeito de vento.',
    sliders: [
      { key: 'thirdPersonDistance', label: 'Distância 3ª Pessoa', unit: 'm', min: 3, max: 9.5, step: 0.2, desc: 'Distância base confortável atrás do personagem.' },
      { key: 'odmSpeedExtraDistance', label: 'Recuo em Alta Velocidade', unit: 'm', min: 0, max: 4.5, step: 0.2, desc: 'Afastamento suave extra durante voos rápidos com ODM.' },
      { key: 'baseFov', label: 'FOV Base (3ª Pessoa)', unit: '°', min: 55, max: 88, step: 1, desc: 'Campo de visão em repouso na terceira pessoa.' },
      { key: 'maxFovBoost', label: 'Expansão FOV (3ª Pessoa)', unit: '°', min: 0, max: 30, step: 1, desc: 'Aumento progressivo em velocidade alta (3P).' },
      { key: 'firstPersonBaseFov', label: 'FOV Base (1ª Pessoa)', unit: '°', min: 65, max: 98, step: 1, desc: 'Campo de visão FPS em repouso na primeira pessoa.' },
      { key: 'firstPersonMaxFovBoost', label: 'Expansão FOV (1ª Pessoa)', unit: '°', min: 0, max: 28, step: 1, desc: 'Aumento progressivo em velocidade alta (1P).' },
      { key: 'bankAngleDeg', label: 'Inclinação (Roll)', unit: '°', min: 0, max: 14, step: 0.5, desc: 'Dutch angle sutil em curvas fechadas e wall-run.' },
      { key: 'shakeTrauma', label: 'Intensidade de Impacto', unit: '', min: 0, max: 1, step: 0.05, desc: 'Micro-tremor na ancoragem e disparo de gás.' },
      { key: 'sensitivity', label: 'Sensibilidade do Mouse', unit: '', min: 0.6, max: 5, step: 0.1, desc: 'Velocidade de rotação horizontal e vertical.' },
      { key: 'windMinSpeed', label: 'Velocidade Mín. Vento', unit: 'm/s', min: 4, max: 25, step: 0.5, desc: 'Velocidade mínima para exibir as linhas de vento.' },
      { key: 'windIntensity', label: 'Intensidade do Vento', unit: '', min: 0, max: 1.5, step: 0.05, desc: 'Opacidade e densidade das linhas estilizadas de velocidade.' },
    ],
  },
  {
    title: '04. Cabos & Movimentação Terrestre',
    subtitle: 'Aceleração/desaceleração suaves sem engasgos, chicote dos cabos e wall-run.',
    sliders: [
      { key: 'walkSpeed', label: 'Velocidade de Caminhada', unit: 'm/s', min: 3, max: 10, step: 0.2, desc: 'Velocidade padrão ao andar no chão.' },
      { key: 'runSpeed', label: 'Velocidade de Corrida', unit: 'm/s', min: 6, max: 18, step: 0.2, desc: 'Velocidade ao segurar Shift no chão.' },
      { key: 'groundAcceleration', label: 'Aceleração no Chão', unit: '', min: 6, max: 35, step: 1, desc: 'Resposta suave ao iniciar movimento ou mudar direção.' },
      { key: 'groundDeceleration', label: 'Desaceleração no Chão', unit: '', min: 8, max: 40, step: 1, desc: 'Frenagem natural e firme sem escorregar.' },
      { key: 'cableSegments', label: 'Segmentos do Cabo', unit: 'vtx', min: 2, max: 32, step: 1, desc: 'Mais vértices criam curvas suaves durante o disparo.' },
      { key: 'whipAmplitude', label: 'Amplitude do Chicote', unit: 'm', min: 0, max: 1.4, step: 0.05, desc: 'Ondulação inicial antes da corda esticar.' },
      { key: 'extendTime', label: 'Tempo de Disparo', unit: 's', min: 0.01, max: 0.28, step: 0.01, desc: 'Duração da viagem do cabo até a âncora.' },
      { key: 'jumpHeight', label: 'Altura do Pulo', unit: 'm', min: 0.8, max: 4, step: 0.1, desc: 'Altura máxima atingida com Espaço.' },
      { key: 'maxAirDashes', label: 'Dashes no Ar (Espaço)', unit: 'x', min: 0, max: 8, step: 1, desc: 'Quantidade de impulsos no ar permitidos antes de tocar o chão.' },
      { key: 'airDashCooldown', label: 'Cooldown do Dash', unit: 's', min: 0.08, max: 0.8, step: 0.02, desc: 'Intervalo mínimo entre um dash aéreo e o próximo.' },
      { key: 'coyoteTime', label: 'Coyote Time', unit: 's', min: 0, max: 0.3, step: 0.02, desc: 'Janela de pulo logo após deixar uma borda.' },
      { key: 'wallRunSpeed', label: 'Velocidade Wall-Run', unit: 'm/s', min: 0, max: 24, step: 0.5, desc: 'Velocidade mínima sustentada ao correr em paredes.' },
    ],
  },
];

export function ParameterTunerView({
  params,
  activePresetId,
  onChangeParams,
  onSelectPreset,
}: ParameterTunerViewProps) {
  const updateField = (key: keyof ODMParams, val: number) => {
    onChangeParams({ ...params, [key]: val });
  };

  return (
    <div className="odm-scroll h-full w-full overflow-y-auto bg-[#0b0e14] px-6 py-8">
      <div className="mx-auto max-w-5xl space-y-8 pb-12">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1e2636] pb-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              Ajuste Fino de Física e Sensação
            </h1>
            <p className="mt-1 text-sm text-slate-400 max-w-2xl">
              Qualquer ajuste aqui atualiza imediatamente o Simulador 3D e já é gravado como valor padrão
              dentro do <span className="font-mono text-amber-300">ODMGearProfile.cs</span> quando você baixar o ZIP.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeParams({ ...DEFAULT_ODM_PARAMS })}
            className="flex items-center gap-1.5 rounded-lg border border-[#1e2636] bg-[#141a26] hover:bg-[#1b2434] px-3.5 py-2 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Padrão
          </button>
        </div>

        {/* Presets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ODM_PRESETS.map((preset) => {
            const active = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#f59e0b]/70 bg-[#1a1814]'
                    : 'border-[#1e2636] bg-[#111620] hover:border-slate-600'
                }`}
              >
                <div className={`text-sm font-semibold ${active ? 'text-[#f59e0b]' : 'text-white'}`}>
                  {preset.label}
                </div>
                <div className="mt-1 text-xs text-slate-400 leading-relaxed">
                  {preset.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        {/* Slider Groups */}
        <div className="space-y-8">
          {GROUPS.map((group) => (
            <section key={group.title} className="rounded-xl border border-[#1e2636] bg-[#111620] p-6">
              <div className="mb-5">
                <h2 className="font-display text-lg font-semibold text-white">
                  {group.title}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">{group.subtitle}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
                {group.sliders.map((slider) => {
                  const value = Number(params[slider.key]);
                  return (
                    <div key={slider.key} className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <label
                          htmlFor={`slider-${slider.key}`}
                          className="text-xs font-medium text-slate-200"
                        >
                          {slider.label}
                        </label>
                        <span className="font-mono text-xs font-semibold text-[#f59e0b] tabular-nums">
                          {Number.isInteger(slider.step) ? Math.round(value) : value.toFixed(slider.step < 0.05 ? 2 : 1)}
                          {slider.unit ? ` ${slider.unit}` : ''}
                        </span>
                      </div>
                      <input
                        id={`slider-${slider.key}`}
                        type="range"
                        className="odm-slider"
                        min={slider.min}
                        max={slider.max}
                        step={slider.step}
                        value={value}
                        onChange={(e) => updateField(slider.key, Number(e.target.value))}
                      />
                      <p className="text-[11px] text-slate-500">{slider.desc}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
