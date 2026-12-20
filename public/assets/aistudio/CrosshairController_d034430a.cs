using UnityEngine;
using UnityEngine.UI;

public class CrosshairController : MonoBehaviour
{
    [SerializeField] private Image crosshairImage;
    [SerializeField] private Color crosshairColor = Color.white;
    [SerializeField] private Vector2 size = new Vector2(12f, 12f);

    private void Awake()
    {
        if (crosshairImage == null)
            crosshairImage = GetComponent<Image>();

        if (crosshairImage != null)
        {
            crosshairImage.color = crosshairColor;
            crosshairImage.rectTransform.sizeDelta = size;
        }
    }

    private void OnValidate()
    {
        if (crosshairImage == null) return;
        crosshairImage.color = crosshairColor;
        crosshairImage.rectTransform.sizeDelta = size;
    }
}
