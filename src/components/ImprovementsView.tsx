import { Download } from 'lucide-react';
import { UNITY_FILES } from '../data/unitySuite';

interface ImprovementsViewProps {
  onDownloadZip: () => void;
  downloading: boolean;
}

const COMPARISON_ROWS = [
  {
    module: 'Física do Gancho (ODMController)',
    before: 'Raycast linear simples e scripts misturados com ataques de lâmina.',
    after: 'Motor híbrido Pêndulo + Carretel Ativo + Impulso Tangencial (A/D) + Gancho duplo (R) + eventos desacoplados, 100% livre de combate.',
  },
  {
    module: 'Cabos Visuais (ODMHook)',
    before: 'Linha reta estática de 2 vértices pretos sem movimento ou reação.',
    after: 'Cabo multi-segmento com viagem de disparo, chicote harmônico amortecido, cor por tensão e garra ancorada (correção de SetVisualVisible aplicada).',
  },
  {
    module: 'Movimentação (PlayerMovement)',
    before: 'Deslizamento excessivo após voo e sem controles aéreos responsivos.',
    after: 'Parada seca no solo (sem escorregar), Coyote Time, Jump Buffer, Dash aéreo (Espaço no ar), Wall-Run com Wall-Kick e checagem de teto.',
  },
  {
    module: 'Câmera & Modelo 3D (PlayerCamera / CharacterModelSwitcher)',
    before: 'Lerp dependente de FPS, FOV fixo e referência de scroll de hotbar.',
    after: 'Damping exponencial, FOV dinâmico por velocidade, Dutch Angle, câmera 1ª/3ª pessoa limpa e seletor de modelo 3D no Inspector.',
  },
  {
    module: 'Gás Pressurizado (ODMGasSystem)',
    before: 'Módulo ODMGasAndBladeSystem misturava gás com lâminas, durabilidade e cortes.',
    after: 'Separado exclusivamente para gás pressurizado (burst, jato contínuo, recarga automática com delay e eventos).',
  },
  {
    module: 'Sistema de Vida (PlayerHealth)',
    before: 'Acoplado à pasta Combat junto com armas, inimigos e IDamageable.',
    after: 'Script independente e simples (maxHealth, currentHealth, TakeDamage, Heal, ResetHealth e eventos) pronto para futuras expansões.',
  },
  {
    module: 'UI Básica (CrosshairController / ODMHUDController)',
    before: 'HUD poluído com munição, armas, lâminas, hotbar, crafting e inventário.',
    after: 'Apenas barra de vida, indicador numérico de HP, mira central dinâmica do ODM, velocidade, estado e barra de gás.',
  },
  {
    module: 'Geração Procedural de Mapas (ProceduralTerrain)',
    before: 'Controles do menu ESC citavam ferramentas, crafting, inventário e combate.',
    after: 'Terreno infinito com Noise Perlin, chunks dinâmicos, ProceduralTextureFactory (ruído + normal map), Editor customizado e Menu ESC limpo.',
  },
  {
    module: 'Módulos Removidos',
    before: 'Pastas Combat, Inventory e Survival com armas, lâminas, granadas, inimigos, coleta, crafting e blocos.',
    after: 'Completamente removidos da base (arquivos, referências em builders, menus e simulador web), sem deixar referências quebradas.',
  },
];

const INSTALL_STEPS = [
  { step: '01', title: 'Baixar e extrair o ZIP', detail: 'Clique em "Baixar Pacote ZIP" no topo e copie a pasta Assets/ODMStarter para dentro do seu projeto Unity 6.0.' },
  { step: '02', title: 'Verificar Input Manager', detail: 'Em Edit > Project Settings > Player > Other Settings > Active Input Handling, selecione "Both" ou "Input Manager (Old)".' },
  { step: '03', title: 'Configurar a base em 1 clique', detail: 'No menu superior da Unity, clique em Tools > ODM > 0. Configurar TUDO (1 Clique) para criar ODM_Player, Vida (HP), HUD básico, Terreno Procedural e Menus.' },
  { step: '04', title: 'Ou escolher módulos no Studio', detail: 'Abra Tools > ODM Complete Studio para configurar separadamente Personagem, ODM & Câmera, Vida (HP), Terreno e Menus & HUD.' },
  { step: '05', title: 'Trocar Prefabs, Texturas e Modelo 3D', detail: 'Use CharacterModelSwitcher no jogador para trocar o modelo 3D e InfiniteTerrainManager para ajustar noise, seed, prefabs e texturas.' },
  { step: '06', title: 'Testar em Play Mode', detail: 'Use WASD, Espaço (pulo / dash no ar), Q/E/R (ganchos), Shift (correr / gás boost), V/Scroll (câmera 1P/3P) e ESC (menu do terreno).' },
];

export function ImprovementsView({ onDownloadZip, downloading }: ImprovementsViewProps) {
  return (
    <div className="odm-scroll h-full w-full overflow-y-auto bg-[#0b0e14] px-6 py-8">
      <div className="mx-auto max-w-5xl space-y-10 pb-12">
        {/* Hero Header */}
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#1e2636] pb-7">
          <div className="max-w-2xl">
            <h1 className="font-display text-3xl font-bold text-white tracking-tight">
              Base Enxuta — 4 Sistemas Essenciais
            </h1>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed">
              Projeto reestruturado e limpo com{' '}
              <span className="font-mono text-white tabular-nums">{UNITY_FILES.length}</span> arquivos prontos para Unity 6.0 (6000.0.82f1),
              mantendo exclusivamente ODM Gear, Geração Procedural de Mapas, UI básica e Sistema de Vida (HP).
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadZip}
            disabled={downloading}
            className="flex items-center gap-2 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-[#0b0e14] whitespace-nowrap cursor-pointer transition-colors"
          >
            <Download className="h-4 w-4" />
            {downloading ? 'Gerando ZIP...' : 'Baixar Pacote ZIP'}
          </button>
        </div>

        {/* Summary Numbers */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border-b border-[#1e2636] pb-8">
          <div>
            <div className="font-display text-3xl font-bold text-white tabular-nums">{UNITY_FILES.length}</div>
            <div className="mt-1 text-xs text-slate-400">Arquivos C# + Docs prontos</div>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-amber-400 tabular-nums">
              {UNITY_FILES.filter((f) => f.status === 'new').length}
            </div>
            <div className="mt-1 text-xs text-slate-400">Sistemas inéditos adicionados</div>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-emerald-400 tabular-nums">3</div>
            <div className="mt-1 text-xs text-slate-400">Perfis ScriptableObject inclusos</div>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-sky-400 tabular-nums">0</div>
            <div className="mt-1 text-xs text-slate-400">Dependências externas necessárias</div>
          </div>
        </div>

        {/* Before vs After Table */}
        <section>
          <h2 className="font-display text-xl font-semibold text-white mb-4">
            Comparativo Técnico: Original vs Versão Profissional
          </h2>
          <div className="overflow-x-auto rounded-xl border border-[#1e2636]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1e2636] bg-[#111620] text-slate-400">
                  <th className="px-4 py-3 font-medium w-[24%]">Módulo</th>
                  <th className="px-4 py-3 font-medium w-[33%]">Antes (Protótipo)</th>
                  <th className="px-4 py-3 font-medium w-[43%]">Depois (Suite Profissional)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2636] bg-[#0e131d]">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.module} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 font-medium text-white align-top">
                      {row.module}
                    </td>
                    <td className="px-4 py-3.5 text-slate-400 leading-relaxed align-top">
                      {row.before}
                    </td>
                    <td className="px-4 py-3.5 text-slate-200 leading-relaxed align-top">
                      {row.after}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Unity 6 Setup Steps */}
        <section>
          <h2 className="font-display text-xl font-semibold text-white mb-4">
            Guia Rápido de Instalação no Unity 6
          </h2>
          <div className="divide-y divide-[#1e2636] rounded-xl border border-[#1e2636] bg-[#111620]">
            {INSTALL_STEPS.map((item) => (
              <div key={item.step} className="flex items-start gap-4 px-5 py-4">
                <span className="font-mono text-sm font-semibold text-[#f59e0b] tabular-nums shrink-0 pt-0.5">
                  {item.step}
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
