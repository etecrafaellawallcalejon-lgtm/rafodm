import JSZip from 'jszip';
import type { ODMParams, UnityFileSpec } from '../types/odm';
import { UNITY_CORE_SCRIPTS } from './unityCoreScripts';
import { UNITY_SYSTEM_SCRIPTS } from './unitySystemScripts';
import { UNITY_TERRAIN_SCRIPTS } from './unityTerrainScripts';

export const UNITY_FILES: UnityFileSpec[] = [
  ...UNITY_CORE_SCRIPTS,
  ...UNITY_SYSTEM_SCRIPTS,
  ...UNITY_TERRAIN_SCRIPTS,
];

export function triggerFileDownload(fileName: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadUnityPackageZip(params: ODMParams): Promise<void> {
  const zip = new JSZip();

  for (const spec of UNITY_FILES) {
    zip.file(spec.path, spec.generate(params));
  }

  // Also include a ready-to-read manifest summary at the root of the archive.
  zip.file(
    'INSTALL_GUIDE.txt',
    [
      'ODM GEAR STARTER BASE (UNITY 6.0)',
      'Base enxuta contendo exclusivamente:',
      '  1. Equipamento ODM Gear (ganchos, cabos, física, gás, câmera 1P/3P e movimentação sem deslize).',
      '  2. Geração Procedural de Mapas (ruído Perlin, chunks, configurações e texturas procedurais).',
      '  3. Interface Básica (barra de vida, HP numérico, mira central e indicadores do ODM).',
      '  4. Sistema Simples de Vida (HP configurável, dano, cura e reinicialização).',
      '',
      'INSTALAÇÃO:',
      '1. Arraste a pasta "Assets/ODMStarter" para dentro de Assets/ no seu projeto Unity 6.',
      '2. Aguarde a compilação.',
      '3. ATALHO 1 CLIQUE: Menu superior > Tools > ODM > 0. Configurar TUDO (1 Clique).',
      '   (Ou use Tools > ODM Complete Studio para escolher apenas os módulos desejados:)',
      '   - Tools > ODM > 1. Create Configured Player Prefab.',
      '   - Tools > ODM > 2. Create Vertical Test Arena (opcional para testes).',
      '   - Tools > ODM > 3. Setup Infinite Procedural Terrain & ESC Menu.',
      '   - Tools > ODM > 4. Setup Simple Start Menu (Jogar / Sair).',
      '',
      `Total de arquivos incluídos: ${UNITY_FILES.length}`,
    ].join('\n'),
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ODMStarterPro_Unity6.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
