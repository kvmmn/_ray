<div dir="rtl">

# کُنام‌ها (P3-5)

## نقش

کُنام (`Niche`) ناحیه‌ای داخل یک Medium است تا برنامه‌ریز نوبت بتواند بگوید «این کران» در برابر «آن پشته»، نه اینکه همه‌ی دنیا یک سطح یکنواخت باشد.

## الگوریتم

1. Survey کلاسیک (`surveyWorld`) سیگنال‌های Medium را می‌سازد.
2. دنیا به شبکه‌ی درشت (پیش‌فرض ۴×۳ کاشی) تقسیم می‌شود.
3. در هر کاشی، `SignalKind` غالب از میانگین قدرت×تازگی سیگنال‌های داخل همان کاشی انتخاب می‌شود (در صورت تساوی، ترتیب ثابت `SIGNAL_KINDS`).
4. کاشی‌های همسایه با همان نوع غالب ادغام می‌شوند (flood-fill چهارجهته).
5. اگر ادغام فقط یک کُنام بدهد، دنیا به دو نیمه‌ی غرب/شرق شکسته می‌شود تا دست‌کم دو کُنام بماند.
6. اگر `manifest.seams` باشد و مرکز کُنام نزدیک لبه‌ی نام‌دار باشد، `seamHint` (`west` / `east` / `horizon` / `foreground`) اضافه می‌شود.

برچسب‌ها جایی‌اند (`edge-ridge`, `warm-field`, `calm-pool`, …) — نه نام زیستی.

## خروجی

`NicheMap`: `mediumId`, `cols`, `rows`, `niches[]`, `coverage` (≈۱ برای افراز کاشی‌ها).

هر `Niche`: جعبه‌ی بهنجار `[x,y,width,height]`، `dominantSignal`, `strength`, `id`, `label`.

## فایل‌ها

| فایل | نقش |
| --- | --- |
| `src/world/niches.ts` | `partitionNiches` |
| `src/world/niches.test.ts` | crimson-reef، قطعیت، مرزها، seamHint |
| `docs/notes/niches.md` | همین سند |

</div>
