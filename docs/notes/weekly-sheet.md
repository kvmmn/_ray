<div dir="rtl">

# برگه‌ی تماس هفتگی (P9-3)

## هدف

یک برگه‌ی Markdown برای کاوه: تماس‌ها، روزهای آرام، ثانیه‌ی GPU، مرگ‌ها، دنیاها، و چند جمله از دفترچه — بدون باز کردن Langfuse یا JSONL.

نمونه‌ی واقعی (فیکسچر): [`docs/fixtures/weekly-sheet/sheet.md`](../fixtures/weekly-sheet/sheet.md)

## فرمان

```bash
npm run weekly-sheet -- \
  --end 2026-12-07 \
  --events docs/fixtures/weekly-sheet/events.jsonl \
  --metrics docs/fixtures/weekly-sheet/metrics.jsonl \
  --journal-dir docs/fixtures/weekly-sheet/journal \
  --out docs/fixtures/weekly-sheet/sheet.md
```

روی شاخه‌ی `life` (وقتی آرشیو روزانه هست):

```bash
npm run weekly-sheet -- \
  --end "$(date -u +%F)" \
  --events events \
  --journal-dir journal \
  --frames-dir frames \
  --out sheets/week-$(date -u +%F).md
```

| پرچم | نقش |
| --- | --- |
| `--end` | آخرین روز هفته (UTC) |
| `--start` | اختیاری؛ پیش‌فرض end−۶ |
| `--events` | فایل `events.jsonl` یا پوشه |
| `--metrics` | JSONL متریک Contact (P9-2)؛ اگر نباشد GPU از تماس×۶۰s تخمین زده می‌شود |
| `--journal-dir` | `YYYY-MM-DD.md` برای بخش خلاصه |
| `--frames-dir` | پیوند still/video اگر باشد |
| `--out` | مسیر خروجی؛ بدون آن Markdown روی stdout |

## قالب

نسخه: **`p9-3`** · RTL · جداول خلاصه + روزبه‌روز + جمله‌های دفترچه + جای یادداشت کاوه.

امتیاز و برچسب واکنش کاوه: [`kawe-reaction.md`](kawe-reaction.md) (`npm run kawe-react`, P9-4).

کد: `src/nest/weekly-sheet.ts` · CLI: `src/nest/weekly-sheet-cli.ts`.

</div>
