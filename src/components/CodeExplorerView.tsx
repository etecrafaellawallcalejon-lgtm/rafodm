import { useMemo, useState, type ReactNode } from 'react';
import { Check, Copy, Download, FileCode2, FileText } from 'lucide-react';
import { ORIGINAL_FILES } from '../data/originalFiles';
import { triggerFileDownload, UNITY_FILES } from '../data/unitySuite';
import type { ODMParams, UnityFileCategory } from '../types/odm';

interface CodeExplorerViewProps {
  params: ODMParams;
}

const CATEGORIES: UnityFileCategory[] = ['Core', 'Systems', 'Terrain', 'UI', 'Editor', 'Docs'];

const CS_KEYWORDS = new Set([
  'using', 'namespace', 'public', 'private', 'protected', 'static', 'class', 'struct',
  'enum', 'void', 'return', 'if', 'else', 'for', 'foreach', 'in', 'new', 'null', 'true',
  'false', 'ref', 'out', 'this', 'readonly', 'const', 'get', 'set', 'var', 'params',
  'bool', 'int', 'float', 'string', 'default', 'override', 'sealed',
]);

const CS_TYPES = new Set([
  'MonoBehaviour', 'ScriptableObject', 'Transform', 'GameObject', 'Vector3', 'Vector2',
  'Quaternion', 'Ray', 'RaycastHit', 'LayerMask', 'LineRenderer', 'CharacterController',
  'Camera', 'Animator', 'AnimatorControllerParameter', 'AudioSource', 'AudioClip',
  'ParticleSystem', 'Image', 'Text', 'RectTransform', 'Canvas', 'CanvasScaler',
  'GraphicRaycaster', 'Material', 'Shader', 'Color', 'KeyCode', 'Action', 'HashSet',
  'SerializedObject', 'SerializedProperty', 'AssetDatabase', 'PrefabUtility',
  'EditorUtility', 'Selection', 'Object', 'Mathf', 'Physics', 'Time', 'Input', 'Gizmos',
  'Cursor', 'Random', 'Resources', 'Font', 'ODMHook', 'ODMController', 'PlayerMovement',
  'PlayerCamera', 'ODMGearProfile', 'ODMInputReader', 'ODMGasSystem', 'PlayerHealth', 'HookSide',
  'TargetPreview', 'AnimationController', 'CrosshairController', 'ODMHUDController',
  'ODMAudioFeedback', 'ODMVFXController', 'ODMDebugVisualizer',
]);

function highlightCSharpLine(line: string, lineIdx: number): ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//')) {
    return <span className="text-slate-500 italic">{line}</span>;
  }
  if (trimmed.startsWith('#')) {
    return <span className="text-amber-300/90">{line}</span>;
  }

  const tokens: ReactNode[] = [];
  const regex = /(\/\/.*$|\$?"(?:\\.|[^"\\])*"|\b\d+(?:\.\d+)?f?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(line.slice(lastIndex, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('//')) {
      tokens.push(<span key={`${lineIdx}-${k++}`} className="text-slate-500 italic">{tok}</span>);
    } else if (tok.startsWith('"') || tok.startsWith('$"')) {
      tokens.push(<span key={`${lineIdx}-${k++}`} className="text-emerald-300">{tok}</span>);
    } else if (/^\d/.test(tok)) {
      tokens.push(<span key={`${lineIdx}-${k++}`} className="text-amber-300">{tok}</span>);
    } else if (CS_KEYWORDS.has(tok)) {
      tokens.push(<span key={`${lineIdx}-${k++}`} className="text-sky-300">{tok}</span>);
    } else if (CS_TYPES.has(tok)) {
      tokens.push(<span key={`${lineIdx}-${k++}`} className="text-amber-200">{tok}</span>);
    } else {
      tokens.push(tok);
    }
    lastIndex = match.index + tok.length;
  }
  if (lastIndex < line.length) {
    tokens.push(line.slice(lastIndex));
  }
  return tokens;
}

function CodeBlock({ code, isCSharp }: { code: string; isCSharp: boolean }) {
  const lines = useMemo(() => code.split('\n'), [code]);
  return (
    <pre className="font-mono text-[12.5px] leading-[1.6] text-slate-200 p-4 m-0 min-w-max">
      <code>
        {lines.map((line, i) => (
          <div key={i} className="flex hover:bg-white/[0.03]">
            <span className="select-none pr-4 text-right text-slate-600 tabular-nums w-11 shrink-0">
              {i + 1}
            </span>
            <span className="whitespace-pre">
              {isCSharp ? highlightCSharpLine(line, i) : line}
            </span>
          </div>
        ))}
      </code>
    </pre>
  );
}

export function CodeExplorerView({ params }: CodeExplorerViewProps) {
  const [selectedId, setSelectedId] = useState<string>('ODMController');
  const [viewMode, setViewMode] = useState<'upgraded' | 'compare'>('upgraded');
  const [copied, setCopied] = useState(false);

  const selectedFile = useMemo(
    () => UNITY_FILES.find((f) => f.id === selectedId) ?? UNITY_FILES[0],
    [selectedId],
  );

  const upgradedCode = useMemo(
    () => selectedFile.generate(params),
    [selectedFile, params],
  );

  const originalCode = selectedFile.originalKey
    ? ORIGINAL_FILES[selectedFile.originalKey]
    : undefined;

  const isCSharp = selectedFile.fileName.endsWith('.cs');
  const lineCount = useMemo(() => upgradedCode.split('\n').length, [upgradedCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(upgradedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#0b0e14]">
      {/* Left Sidebar File Tree */}
      <aside className="hidden md:flex w-72 shrink-0 flex-col border-r border-[#1e2636] bg-[#0e131d]">
        <div className="border-b border-[#1e2636] px-4 py-3.5">
          <div className="text-sm font-semibold text-white font-display">
            Assets / ODMStarter
          </div>
          <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
            {UNITY_FILES.length} arquivos · Unity 6.0 (6000.0.82f1)
          </div>
        </div>

        <nav className="odm-scroll flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {CATEGORIES.map((category) => {
            const group = UNITY_FILES.filter((f) => f.category === category);
            return (
              <div key={category}>
                <div className="px-2 pb-1.5 text-[11px] font-medium text-slate-500">
                  {category}
                </div>
                <div className="space-y-0.5">
                  {group.map((file) => {
                    const active = file.id === selectedFile.id;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(file.id);
                          if (!file.originalKey) setViewMode('upgraded');
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1a2232] text-white'
                            : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {file.fileName.endsWith('.cs') ? (
                            <FileCode2 className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#f59e0b]' : 'text-slate-500'}`} />
                          ) : (
                            <FileText className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#f59e0b]' : 'text-slate-500'}`} />
                          )}
                          <span className="truncate font-mono">{file.fileName}</span>
                        </span>
                        <span
                          className={`shrink-0 text-[10px] ${
                            file.status === 'new' ? 'text-emerald-400' : 'text-amber-400/90'
                          }`}
                        >
                          {file.status === 'new' ? 'Novo' : 'Pro'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Main Code Viewport */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* File Header Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2636] bg-[#111620] px-5 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm text-white font-mono truncate">
              <span className="font-semibold">{selectedFile.fileName}</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-xs text-slate-400 tabular-nums">{lineCount} linhas</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className={`text-xs font-sans ${selectedFile.status === 'new' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {selectedFile.status === 'new' ? 'Arquivo Adicionado' : 'Refatorado'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400 max-w-3xl truncate">
              {selectedFile.summary}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {originalCode && (
              <div className="flex items-center gap-0.5 rounded-lg bg-[#0b0e14] p-0.5 border border-[#1e2636]">
                <button
                  type="button"
                  onClick={() => setViewMode('upgraded')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    viewMode === 'upgraded'
                      ? 'bg-[#1e2636] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Melhorado
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('compare')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    viewMode === 'compare'
                      ? 'bg-[#1e2636] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Comparar Original
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-lg border border-[#1e2636] bg-[#161c28] hover:bg-[#1d2535] px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>

            <button
              type="button"
              onClick={() => triggerFileDownload(selectedFile.fileName, upgradedCode)}
              className="flex items-center gap-1.5 rounded-lg border border-[#1e2636] bg-[#161c28] hover:bg-[#1d2535] px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar
            </button>
          </div>
        </div>

        {/* Highlights Strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#1e2636] bg-[#0e131d] px-5 py-2 text-xs text-slate-300">
          {selectedFile.highlights.map((h, idx) => (
            <span key={idx} className="whitespace-nowrap">
              <span className="text-[#f59e0b] mr-1.5">•</span>
              {h}
            </span>
          ))}
        </div>

        {/* Code Area */}
        {viewMode === 'compare' && originalCode ? (
          <div className="grid flex-1 grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#1e2636] overflow-hidden">
            <div className="flex flex-col overflow-hidden">
              <div className="bg-[#121620] px-4 py-2 text-xs font-medium text-slate-400 border-b border-[#1e2636]">
                Original enviado
              </div>
              <div className="odm-scroll flex-1 overflow-auto bg-[#0b0e14]">
                <CodeBlock code={originalCode} isCSharp={isCSharp} />
              </div>
            </div>
            <div className="flex flex-col overflow-hidden">
              <div className="bg-[#121620] px-4 py-2 text-xs font-medium text-amber-300 border-b border-[#1e2636]">
                Versão profissional atual
              </div>
              <div className="odm-scroll flex-1 overflow-auto bg-[#0b0e14]">
                <CodeBlock code={upgradedCode} isCSharp={isCSharp} />
              </div>
            </div>
          </div>
        ) : (
          <div className="odm-scroll flex-1 overflow-auto bg-[#0b0e14]">
            <CodeBlock code={upgradedCode} isCSharp={isCSharp} />
          </div>
        )}
      </div>
    </div>
  );
}
