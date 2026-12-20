# Instalação na Unity 6 — ODM Tools

Guia objetivo para importar e executar o conjunto de ferramentas **ODM Project Manager** no seu projeto **Unity 6 (6000.x)** sem perder GUIDs ou arquivos `.meta`.

## 1. Pacote ZIP Atualizado (Pronto para Unity 6)

Para evitar que os modelos, texturas e animações fiquem fora de `Assets/` (ou sem `.meta`), utilize o pacote atualizado:

- **`public/downloads/ODM_Player_Unity6_Complete.zip`** (extraia direto na raiz do seu projeto Unity 6).

Ele já posiciona tudo dentro de **`Assets/`** preservando **100% dos arquivos `.meta`/GUIDs**:

```text
Assets/
├── ODMTools/
│   ├── Runtime/
│   │   ├── ODMProjectProfile.cs
│   │   ├── ODMVisualRigHelper.cs
│   │   └── ODMCharacterAnimationBridge.cs
│   ├── Editor/
│   │   ├── ODMAssetCatalog.cs
│   │   ├── ODMMaterialAutomation.cs
│   │   ├── ODMAnimationAutomation.cs
│   │   ├── ODMCharacterAnimToolsWindow.cs
│   │   ├── ODMCharacterPrefabTool.cs
│   │   ├── ODMEnvironmentAutomation.cs
│   │   ├── ODMVisualIntegrationEngine.cs
│   │   ├── ODMSceneAssembler.cs
│   │   ├── ODMProjectValidator.cs
│   │   ├── ODMProjectProfileEditor.cs
│   │   └── ODMProjectManagerWindow.cs
│   └── Documentation/
│       ├── INSTALACAO_UNITY6.md
│       └── GUIA_FERRAMENTAS.md
└── ImportedAssets/
    ├── PrefabInstance/   (player.prefab + dependências e .meta)
    ├── Mesh/             (todos os 108 meshes de personagem/ODM e .meta)
    ├── Texture2D/        (13 texturas humanas/ODM reais e .meta)
    └── AnimationClip/    (todas as 29 animações .anim e .meta)
```

> **Separação Runtime × Editor:** apenas os arquivos em `Runtime/` são incluídos em builds finais. Tudo dentro de `Editor/` é exclusivo do Unity Editor e está protegido com `#if UNITY_EDITOR`.

## 2. Passo a Passo Rápido

1. Extraia **`ODM_Player_Unity6_Complete.zip`** na pasta raiz do seu projeto Unity 6 (mesclando com a pasta `Assets/` existente).
2. Aguarde a Unity importar e compilar os scripts.
3. No menu superior da Unity, clique em:
   - **`Tools > ODM Tools > Configurar Player com Modelo 3D Correto e Animações`**
4. Esse único comando faz automaticamente:
   - Aplica as texturas humanas reais (com `Repeat Wrap` e `Double-Sided`, sem texturas de Titã).
   - Remove os componentes `Legacy Animation` antigos de `player.prefab` e posiciona o `Animator` no pai direto de `mixamorig:Hips` (100% de compatibilidade com os 12 clips Mixamo).
   - Converte os 12 clips Mixamo para Mecanim (corrigindo o offset `+11m` de `idle_1`/`walk` para `0.86m`).
   - Fixa todas as peças rígidas e espadas nos ossos Mixamo e ativa `updateWhenOffscreen` nos `SkinnedMeshRenderer`s.
   - Gera `ODM_Eren.prefab`, `ODM_Mikasa.prefab`, `ODM_Levi.prefab`, `ODM_Erwin.prefab` e já posiciona e seleciona o Player na cena ativa.

> **Dica:** `Texture2D.zip` na raiz do repositório é um ponteiro Git LFS antigo de 134 bytes; prefira o pacote atualizado `ODM_Player_Unity6_Complete.zip`.

## 3. Configurações Recomendadas na Unity 6

1. **Input Handling** (para os scripts de movimento/ODM que usam `Input.GetAxis`/`Input.GetKeyDown`):
   - `Edit > Project Settings > Player > Other Settings > Active Input Handling` → **Both** ou **Input Manager (Old)**.
2. **Layers**:
   - A ferramenta cria automaticamente as layers `Hookable` e `Player` no `TagManager.asset` se houver slots livres.
3. **Render Pipeline**:
   - Suporte automático a **URP**, **HDRP** e **Built-in** (detectado em `GraphicsSettings`).
   - Não há dependência obrigatória de pacotes URP/HDRP para compilar os scripts de Editor.

## 4. Menus Disponíveis na Unity

Após a compilação da Unity:

- Atalho principal (1 clique): **`Tools > ODM Tools > Configurar Player com Modelo 3D Correto e Animações`**
- Configurador de personagem/animações: **`Tools > ODM Tools > Personagem e Animações (Configurador)`**
- Painel completo: **`Tools > ODM Tools > ODM Project Manager`**
- Pipeline completo (inclui cenários): **`Tools > ODM Tools > Executar Pipeline Completo`**

Na primeira abertura, será criado automaticamente o perfil `Assets/ODMTools/ODMProjectProfile.asset`.

## 5. Notas Importantes do Repositório Original

Durante a análise estática dos arquivos do repositório, foram identificados os seguintes pontos (já tratados ou reportados pelo Validador):

- **29 `.anim` originais estão com `m_Legacy: 1`:** 25 são animações de esqueleto Mixamo (`mixamorig:Hips`) e 4 são de UI/Câmera (`damage`, `fadeInOut`, `gasCamera`, `startUI`).
- **Variações de nome de textura já tratadas pelo pareador PBR:** `buildings_3_metallness_smoothness.png` (`metallness` com dois `l`), `buildings_3__normals.png` (dois `_`), `wood_metalness_roughness.png` e `thatch_ao.png`.
- **`.meta` órfãos conhecidos:** `Colossal Titan [big]_mesh.asset.meta`, `Rogue Titan [big]_mesh.asset.meta`, `Smiling Titan [small]_mesh.asset.meta` e `24 Panorama.png.meta` não possuem o arquivo de asset correspondente no repositório.
- **Aviso no `ODMStarterPrefabBuilder` antigo:** o arquivo em `public/assets/aistudio/ODMStarterPrefabBuilder_a375d9d9.cs` referencia `AnimationController`, que só existe na suíte completa (`src/data/unitySystemScripts.ts`). Se não usar a suíte completa, remova ou comente aquela linha ao importar o builder antigo — ou prefira usar o **ODM Project Manager** desta pasta `Assets/ODMTools/`.
