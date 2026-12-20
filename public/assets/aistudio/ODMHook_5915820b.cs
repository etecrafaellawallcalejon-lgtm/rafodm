using UnityEngine;

[System.Serializable]
public class ODMHook
{
    [HideInInspector] public bool attached;
    [HideInInspector] public Vector3 hitPoint;
    [HideInInspector] public Vector3 localHitPoint;
    [HideInInspector] public Transform hitTransform;
    [HideInInspector] public float ropeLength;
    [HideInInspector] public LineRenderer line;

    [Header("Cable")]
    public Transform launchPoint;
    public LineRenderer linePrefab;
    public Color cableColor = Color.black;
    [Min(0.002f)] public float cableWidth = 0.025f;

    public void Initialize(Transform owner)
    {
        if (line == null)
        {
            if (linePrefab != null)
                line = Object.Instantiate(linePrefab, owner);
            else
            {
                GameObject cable = new GameObject("ODM Cable");
                cable.transform.SetParent(owner, false);
                line = cable.AddComponent<LineRenderer>();
                Shader shader = Shader.Find("Sprites/Default");
                if (shader != null)
                    line.material = new Material(shader);
            }
        }

        // Explicit world-space positions prevent parent transforms from offsetting the cable.
        line.useWorldSpace = true;
        line.positionCount = 2;
        line.startWidth = cableWidth;
        line.endWidth = cableWidth;
        line.startColor = cableColor;
        line.endColor = cableColor;
        line.alignment = LineAlignment.View;
        line.textureMode = LineTextureMode.Stretch;
        line.numCapVertices = 4;
        line.numCornerVertices = 2;
        line.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        line.receiveShadows = false;
        line.enabled = false;
    }

    public void Attach(RaycastHit hit, float initialRopeLength)
    {
        attached = true;
        hitPoint = hit.point;
        hitTransform = hit.transform;
        localHitPoint = hitTransform != null
            ? hitTransform.InverseTransformPoint(hit.point)
            : hit.point;
        ropeLength = Mathf.Max(0.1f, initialRopeLength);
        if (line != null)
        {
            line.enabled = true;
            line.positionCount = 2;
        }
    }

    public void Release()
    {
        attached = false;
        hitTransform = null;
        if (line != null) line.enabled = false;
    }

    public Vector3 GetCurrentPoint()
    {
        return hitTransform != null ? hitTransform.TransformPoint(localHitPoint) : hitPoint;
    }

    public void UpdateVisual(Vector3 fallbackOrigin)
    {
        if (line == null || !attached) return;

        Vector3 origin = launchPoint != null ? launchPoint.position : fallbackOrigin;
        Vector3 target = GetCurrentPoint();
        line.SetPosition(0, origin);
        line.SetPosition(1, target);
    }
}
