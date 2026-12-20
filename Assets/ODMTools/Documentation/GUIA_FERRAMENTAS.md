# Guia das Ferramentas — ODM Project Manager

Todas as ferramentas ficam centralizadas em **`Tools > ODM Tools`**.

> **Ação Direta Recomendada:** **`Tools > ODM Tools > Configurar Player com Modelo 3D Correto e Animações`** — detecta automaticamente os assets em `Assets/`, aplica as texturas humanas reais (`Repeat Wrap` + `Double-Sided`), remove componentes `Legacy Animation` antigos de `player.prefab`, fixa o `Animator` no pai direto de `mixamorig:Hips`, converte as 12 animações Mixamo (corrigindo o offset `+11m` de `Hips.y` para `0.86m`), gera os 4 prefabs e posiciona/seleciona o Player pronto na cena ativa.

## Aba 1: Visão Geral

- **Configurar Player com Modelo 3D Correto e Animações:** botão verde em destaque com todo o fluxo automático do personagem e animações.
- **Escanear Assets:** cataloga todos os `Mesh`, `Texture2D`, `AnimationClip`, `Prefab`, `Material`, `AudioClip`, `MonoScript`, `Scene`, `AnimatorController`, arquivos `.meta` órfãos e ponteiros Git LFS.
- **Executar Pipeline Completo:** roda em sequência:
  1. Geração de materiais PBR.
  2. Conversão de animações Legacy Mixamo para cópias Mecanim Generic + geração do `ODM_PlayerController.controller`.
  3. Criação/ligação do prefab `ODM_Player.prefab`.
  4. Criação dos prefabs ambientais (`Hookable` + `MeshCollider`) e preenchimento do `ProceduralTerrainConfig` (se existir).
  5. Organização da hierarquia da cena ativa.
  6. Execução do Validador com relatório completo.
- **Pastas de Saída:** por padrão tudo vai para `Assets/ODM_Generated/`, preservando os arquivos originais e seus `.meta`.

## Aba 2: Visual Asset Integration (Pré-Visualização e Montagem Real)

Nova aba dedicada à integração direta dos assets reais antes de gravar alterações:

1. **1. Gerar Pré-Visualização:** analisa dimensões (`WxH`), canais PBR, confiança (`Exato`/`Inferido`), `subMeshCount`, vértices, escala real (cm vs m) e os 4 personagens reais dentro de `player.prefab` (**Eren**, **Mikasa**, **Levi** e **Erwin**).
2. **Personagens Reais e ODM:** mostra a contagem real de peças ODM (`26_ODM Base`, `26_ODM Gas tank`, `26_ODM Handles`, `24_ODM Holders`, `5_+ODM Blade 1..4`, `26_Blade left/right`, etc.), confirma as âncoras `l_tip`, `r_tip`, `camFollow` e `mixamorig:Hips`, reseta a posição raiz `(-222, 2.68, -152)` → `(0, 0, 0)` e gera prefabs individuais (`ODM_Eren.prefab`, `ODM_Mikasa.prefab`, `ODM_Levi.prefab`, `ODM_Erwin.prefab`).
3. **Biblioteca Ambiental Multi-Submesh:** detecta construções em centímetros (`bakery`, `barrack`, `dom`, `ironworks`, `marketpace`, `quarry`, `sawmill`, `smith`, `warehouse`, `windmill`, `fan`, `detale.006`), preserva `Great_Wall_01` em escala real `1.0×` (~58,75 m de altura), aplica array `Material[]` por submesh, `MeshCollider`, layer `Hookable` e `LODGroup` de culling por distância (sem inventar meshes low-poly falsos), integrando ao `ProceduralTerrainConfig`.
4. **Alertas e Assets Ausentes:** reporta explicitamente que `titan_a/b/c.prefab` e `eren_rogue.prefab` referenciam meshes ausentes (`Smiling Titan [small]_mesh` e `Rogue Titan [big]_mesh`, onde só existem os `.meta`), além de `Texture2D.zip` (ponteiro Git LFS).
5. **2. Aplicar Integração Visual Completa:** executa o fluxo completo (Materiais PBR → Animações Mecanim → 4 Personagens c/ ODM → Biblioteca Ambiental Multi-Submesh → Procedural → Hierarquia → Validação).

## Aba 3: Scene Assembly (Montagem Visual da Vila Jogável)

Permite montar a primeira versão visualmente completa da cena ativa com confirmação antes de substituir grupos existentes:

- **Personagem Principal:** escolhe entre `Eren`, `Mikasa`, `Levi` ou `Erwin` (com ODM real e `ODMVisualRigHelper` para inclinação sutil em voo sem interferir na física).
- **Cenário / Layout:** `Shiganshina_District` (ruas em cruz + praça central + anéis residenciais + `windmill` + muralhas `Great_Wall_01`), `Training_Plaza` (praça ampla cercada por estruturas `Hookable`) ou `Compact_Outpost`.
- **Aterramento e Anti-Sobreposição:** usa `Terrain.activeTerrain.SampleHeight` / `Physics.Raycast` (com `Physics.SyncTransforms()`) e `Bounds.min.y` para apoiar cada prédio exatamente no chão sem flutuar ou enterrar, descartando sobreposições acidentais.
- **Iluminação e Aparência:** presets `Clear_Afternoon`, `Golden_Hour` e `Overcast_Battle` configurando `Directional Light`, `AmbientMode.Trilight`, `Fog`, `ReflectionProbe`, `QualitySettings.shadowDistance`, HDR na `MainCamera` e `Post-Processing`/`Global Volume` via reflexão (sem exigir pacotes URP/HDRP para compilar).
- **Fluxo:** `1. Pré-Visualizar Composição` → `2. Montar Cena Agora (com confirmação)` → auditoria automática pré-salvamento.

## Aba 4: Materiais

- **Detectar Sets PBR:** agrupa automaticamente texturas Albedo, Normal, Metallic/Smoothness/Roughness e AO (incluindo os nomes reais `body`, `clothes`, `face`, `hair`, `survey`, `blade`, `buildings`, `buildings_2`, `buildings_3`, `bricks`, `planks`, `plaster`, `roof_2`, `thatch`, `wood`, `beam`).
- **Gerar Materiais PBR:** corrige o `TextureImporter` dos Normal Maps e cria os `.mat` compatíveis com o Render Pipeline ativo (URP, HDRP ou Built-in).
- **Corrigir Shaders Rosas:** troca automaticamente qualquer shader inválido (`Hidden/InternalErrorShader`) para o shader Lit do pipeline ativo.
- **Aplicar Materiais ao GameObject Selecionado:** atribui materiais correspondentes aos renderers de qualquer objeto selecionado na Hierarchy.

## Atalho Rápido: `Tools > ODM Tools > Personagem e Animações (Configurador)`

Janela focada exclusivamente nos **4 personagens reais (Eren, Mikasa, Levi e Erwin)** e nas **12 animações reais Mixamo** (também embutida nas abas **Personagem & ODM** e **Animações** do `ODM Project Manager`):

- **Texturas Humanas Reais (verificadas — nunca usa texturas de Titã):**
  - Eren: `0698_1.png` + `0698_11.png`
  - Mikasa: `0703_1.png` + `0703_11.png` (cachecol vermelho)
  - Levi: `0843_1.png` + `0843_11.png` (ascot branco)
  - Erwin: `0853_1_highlight.png` + `0853_11.png` (colar)
  - Comuns: `clothes.png`, `survey.png`, `blade.png`, `908_0.png` (ODM), `0908_5.png` (lâminas reservas)
  - Força `TextureWrapMode.Repeat` (UVs fora de `[0..1]`) e opção `Double-Sided`.
- **Fixação Rígida nos Ossos Mixamo (0 peças soltas):**
  - `Hair`, `Bangs`, `Pupils`, `Eyebrows`, `Cheek` → `mixamorig:Head`
  - `Necklace`, `Ascot`, `Scarf` → `mixamorig:Neck`
  - `Blade left/right` → `mixamorig:LeftHand` / `mixamorig:RightHand`
  - `Holders`, `Gas tank`, `5_+ODM Blade 1..4`, `ODM nut`, `ODM Handles`, `Plate`, `Buckle` → `mixamorig:Hips`
  - Cria âncoras `l_nozzle` e `r_nozzle` em `mixamorig:Hips`.
- **12 Estados Reais de Animação Mixamo (`ODM_PlayerController` + `ODMCharacterAnimationBridge`):**
  - `idle` (`idle_1`), `walk`, `run`, `sprint` (`run2`), `fly`, `fall` (`fall2`), `salute` (**G**), `attack1` / `attack2` / `attack3` (combo em **F**), `reload` (`reloadGas`, **X**) e `hit` (quedas fortes).
  - Cada estado permite editar: `clip`, `loop`, `isOneShot`, `playbackSpeed`, `transitionDuration` (crossfade), `enableHipsBob` + limite, remoção do offset `Hips.y` de `+11m` (`idle_1`/`walk`) e hotkey.
  - Inclui validador **Rig × 12 Clips** e limiares de transição (`Walk`, `Run`, `Sprint`, `Fall`, `Hard Landing`).

## Aba 5: Personagem & ODM

Mesma interface configurável de `Tools > ODM Tools > Personagem e Animações (Configurador)` (aba **Personagens & ODM**): gera `ODM_Eren.prefab`, `ODM_Mikasa.prefab`, `ODM_Levi.prefab` e `ODM_Erwin.prefab` já com materiais humanos reais, peças rígidas presas aos ossos Mixamo, `ODMVisualRigHelper`, `ODMCharacterAnimationBridge` e scripts existentes conectados.

## Aba 6: Animações

Mesma interface configurável de `Tools > ODM Tools > Personagem e Animações (Configurador)` (aba **Animações (12 Estados)**): mapeia os 12 clips, converte cópias Mecanim corrigindo o offset `+11m` de `Hips.y`, gera `ODM_PlayerController.controller` e valida todos os clips contra o rig do personagem.

## Aba 7: Cenários

- **Gerar Prefabs Ambientais (Hookable):** converte os meshes reais (`bakery`, `barrack`, `dom`, `ironworks`, `marketpace`, `quarry`, `sawmill`, `smith`, `warehouse`, `windmill`, `Great_Wall_01`, `fan`) em prefabs reutilizáveis com material PBR, `MeshCollider`, layer `Hookable` e flags estáticas.
- **População Procedural Automática:** se houver assets `ProceduralTerrainConfig` no projeto, adiciona os prefabs criados em `spawnablePrefabs` sem duplicar entradas.
- **Organizar Hierarquia da Cena Ativa:** garante os grupos `Environment`, `Procedural Terrain`, `Lighting`, `Audio` e `UI` sem reparentar hierarquias críticas de `Player` ou `MainCamera`.

## Aba 8: Validador

Executa auditoria completa e permite clicar em **Ping** para localizar cada objeto/asset diretamente no Editor:
- Camadas/Tags ausentes.
- Ponteiros Git LFS não baixados.
- Arquivos `.meta` órfãos.
- AnimationClips Legacy ainda pendentes.
- `Missing Scripts` em prefabs e na cena ativa.
- Materiais ausentes ou com shaders quebrados (rosas).
- Campos serializados críticos nulos nos scripts de runtime.
- Escalas suspeitas e componentes duplicados (`PlayerMovement`, `ODMController`, `MainCamera`).

## Status de Verificação

Os arquivos em `Assets/ODMTools/` foram desenvolvidos externamente para **Unity 6 (6000.x)** e **não foram compilados nem executados em uma instância do Unity Editor neste ambiente**. Após importar no seu projeto, confira o Console da Unity e execute primeiro a aba **Visão Geral > Escanear Assets**.
