<div dir="rtl">

# امتیاز و برچسب واکنش کاوه (P9-4)

روی برگه‌ی تماس هفتگی، کاوه یک امتیاز ۱–۵ و برچسب‌های قابل‌جستجو می‌گذارد تا بعداً تنظیم سیستم و ناظر همان سلیقه را پیدا کنند.

## ذخیره

فایل append-only: `reactions.jsonl` کنار برگه (روی `life`: `sheets/reactions.jsonl`).

نمونه‌ی فیکسچر: [`docs/fixtures/weekly-sheet/reactions.jsonl`](../fixtures/weekly-sheet/reactions.jsonl)

هر سطر JSON:

| فیلد | معنی |
| --- | --- |
| `id` | شناسه |
| `version` | `p9-4` |
| `at` | زمان ISO |
| `author` | پیش‌فرض `کاوه` |
| `weekStart` / `weekEnd` | بازه‌ی هفته |
| `sheet` | مسیر برگه |
| `score` | ۱…۵ |
| `note` | یادداشت اختیاری |
| `labels` | آرایه‌ی برچسب (مثلاً `رنگ`، `مرگ-تند`) |

همان واکنش به‌صورت بلوک HTML-comment داخل بخش `## یادداشت برای کاوه` برگه هم نوشته می‌شود (مگر `--no-embed`).

## فرمان

```bash
# ثبت
npm run kawe-react -- add \
  --end 2026-12-07 \
  --score 4 \
  --label رنگ --label گرما --label مرگ-تند \
  --note "قرمز این هفته قشنگ بود؛ مرگ روز پنجم تند بود." \
  --sheet docs/fixtures/weekly-sheet/sheet.md

# جستجو
npm run kawe-react -- search \
  --store docs/fixtures/weekly-sheet/reactions.jsonl \
  --label رنگ --min-score 4
```

کد: `src/nest/kawe-reaction.ts` · CLI: `scripts/kawe-react.mjs`.

</div>
