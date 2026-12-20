import { useCallback, useState } from 'react';
import { Check, Download } from 'lucide-react';
import { ODMSimulator3D } from './components/ODMSimulator3D';
import { CodeExplorerView } from './components/CodeExplorerView';
import { ParameterTunerView } from './components/ParameterTunerView';
import { ImprovementsView } from './components/ImprovementsView';
import { downloadUnityPackageZip } from './data/unitySuite';
import { DEFAULT_ODM_PARAMS, ODM_PRESETS, type AppTab, type ODMParams } from './types/odm';

const NAV_TABS: { id: AppTab; label: string }[] = [
  { id: 'simulator', label: 'Simulador 3D' },
  { id: 'code', label: 'Código Unity' },
  { id: 'parameters', label: 'Parâmetros' },
  { id: 'improvements', label: 'Melhorias' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('simulator');
  const [params, setParams] = useState<ODMParams>(() => ({ ...DEFAULT_ODM_PARAMS }));
  const [activePresetId, setActivePresetId] = useState<string>('balanced');
  const [downloading, setDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);

  const handleSelectPreset = useCallback((presetId: string) => {
    const preset = ODM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setParams({ ...preset.params });
  }, []);

  const handleChangeParams = useCallback((next: ODMParams) => {
    setActivePresetId('custom');
    setParams(next);
  }, []);

  const handleDownloadZip = useCallback(async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadUnityPackageZip(params);
      setDownloadDone(true);
      window.setTimeout(() => setDownloadDone(false), 2200);
    } finally {
      setDownloading(false);
    }
  }, [downloading, params]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0b0e14] text-[#e8edf5]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#1e2636] bg-[#0e131d] px-5 z-30">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('simulator')}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          ODM Gear Studio
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#f59e0b]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={downloading}
            className="flex items-center gap-2 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-65 px-4 py-2 text-xs font-semibold text-[#0b0e14] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {downloadDone ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {downloading ? 'Gerando...' : downloadDone ? 'ZIP Baixado' : 'Baixar Pacote ZIP'}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative flex-1 min-h-0 w-full overflow-hidden">
        {activeTab === 'simulator' && (
          <ODMSimulator3D
            params={params}
            activePresetId={activePresetId}
            onSelectPreset={handleSelectPreset}
          />
        )}
        {activeTab === 'code' && <CodeExplorerView params={params} />}
        {activeTab === 'parameters' && (
          <ParameterTunerView
            params={params}
            activePresetId={activePresetId}
            onChangeParams={handleChangeParams}
            onSelectPreset={handleSelectPreset}
          />
        )}
        {activeTab === 'improvements' && (
          <ImprovementsView
            onDownloadZip={handleDownloadZip}
            downloading={downloading}
          />
        )}
      </main>
    </div>
  );
}
