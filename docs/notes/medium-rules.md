<div dir="rtl">

# قواعد اثر خودکار دنیا (P3-4)

## نقش

وقتی ری وارد یک Medium می‌شود، باید بدون نوشتن دستیِ همه‌ی نگاشت‌ها، از داده‌ی دنیا به `MediumRules` / `Perturbation` (قرارداد بخش ۲٫۱) برسیم. نیروهای `manifest.json` برای دنیای مدل، آمار `surface.png` برای دنیای تصویری، و در پایان همیشه `medium.rules.overrides` کاوه برنده است.

## مسیر مدل (`kind: "model"` + `manifest.forces`)

| SignalKind | شدت از نیرو | نام پیش‌فرض Perturbation |
| --- | --- | --- |
| sharp_edge | tension | tectonic_edge |
| color_warmth | warmth | ember_warmth |
| calm_region | coherence | coherent_pool |
| contrast | ۰٫۵۵·tension + ۰٫۴۵·(۱−coherence) | strata_contrast |
| texture | erosion | eroded_grain |
| heterogeneity | ۰٫۵۵·vitality + ۰٫۴۵·erosion | vital_mosaic |

## مسیر تصویر / بدون نیرو

سطح به شبکه‌ی کوچک نمونه‌برداری می‌شود؛ میانگین گرمای رنگ، انرژی لبه (Sobel)، کنتراست، آرامش (`1 − edge`) و ناهمگونی ترکیبی به همان شش `SignalKind` نگاشته می‌شوند.

## Overrides و auto

- `rules.auto === true`: اول پر کردن خودکار، بعد اعمال `overrides`.
- `rules.auto === false`: فقط `overrides` (بدون پر کردن خودکار).
- کلیدهای ناشناخته در `overrides` نادیده گرفته می‌شوند (برای یادداشت‌های آینده امن است).
- کلیدهای `SignalKind` باید آبجکت با `name` و/یا `intensity` باشند.

## فایل‌ها

| فایل | نقش |
| --- | --- |
| `src/world/rules.ts` | `buildMediumRules`, `rulesFromForces`, `rulesFromSurface` |
| `src/world/rules.test.ts` | crimson-reef، دنیای تصویری موقت، override، auto:false |
| `docs/notes/medium-rules.md` | همین سند |

</div>
