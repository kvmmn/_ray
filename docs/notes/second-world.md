<div dir="rtl">

# دنیای دوم: Pale Shelf (P3-6)

## چرا

`crimson-reef` یک Medium مدل است (با `manifest.json`). بارگذار، Surveyor، قواعد اثر، و کُنام‌ها نباید به یک دنیا قفل شوند. یک Medium تصویریِ کوچک و قطعی در `worlds/pale-shelf/` ثابت می‌کند که مسیر `kind: "image"` بدون مانیفست هم در CI کار می‌کند.

## چیست

| | |
| --- | --- |
| شناسه | `pale-shelf` |
| گونه | `image` |
| سطح | `surface.png`، ۶۴×۶۴، RGBA، بدون EXIF/GPS |
| مانیفست | ندارد (`manifest: null`) |
| قواعد | `rules.auto: true`، `overrides` خالی |

گرادیان غرب→شرق (سرد→گرم) و یک پشته‌ی نرم عمودی به Survey سیگنال می‌دهد؛ نام‌ها جایی‌اند، نه زیستی.

## تست‌ها

`src/world/worlds.test.ts` هر دو دنیا را برای `listWorlds` / `loadWorld` / `surveyWorld` / `buildMediumRules` / `partitionNiches` پوشش می‌دهد.

</div>
