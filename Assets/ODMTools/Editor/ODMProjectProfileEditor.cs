#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;

namespace ODMTools.Editor
{
    [CustomEditor(typeof(ODMProjectProfile))]
    public class ODMProjectProfileEditor : UnityEditor.Editor
    {
        public override void OnInspectorGUI()
        {
            ODMProjectProfile profile = (ODMProjectProfile)target;

            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("ODM Project Manager — Perfil de Automação", EditorStyles.boldLabel);
            EditorGUILayout.HelpBox(
                "Este ScriptableObject guarda as regras e pastas de saída da automação. " +
                "Use o painel visual para escanear assets, criar materiais PBR, converter animações, " +
                "configurar prefabs e organizar cenários.",
                MessageType.Info);

            GUI.backgroundColor = new Color(0.20f, 0.72f, 0.36f);
            if (GUILayout.Button("Configurar Player com Modelo 3D Correto e Animações", GUILayout.Height(32)))
            {
                ODMCharacterAnimToolsWindow.ConfigurePlayerWithModelAndAnimations(
                    preferredCharKey: "eren",
                    placeInActiveScene: true,
                    showDialog: true,
                    externalLog: null);
            }
            GUI.backgroundColor = Color.white;
            if (GUILayout.Button("Abrir ODM Project Manager", GUILayout.Height(28)))
            {
                ODMProjectManagerWindow.OpenWindow();
            }
            if (GUILayout.Button("Abrir Configurador: Personagem e Animações", GUILayout.Height(26)))
            {
                ODMCharacterAnimToolsWindow.OpenWindow();
            }
            EditorGUILayout.EndVertical();

            EditorGUILayout.Space(6);
            DrawDefaultInspector();
        }
    }
}
#endif
