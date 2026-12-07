<div dir="rtl">

# رندر روزانه‌ی دنیا + ری (P6-3)

## نقش

هر بیداری یک تصویر ثابت می‌سازد: سطح Medium امروز با بیان ری روی آن. فایل‌ها روی شاخه‌ی `life` در `frames/` ذخیره می‌شوند.

## فرمان

```bash
npm run daily-frame -- --out-dir tmp/frames --archive-dir tmp/day
npm run daily-frame -- --medium pale-shelf --out-dir tmp/frames --no-engine
```

هسته: `src/render/daily-frame.ts`؛ CLI: `scripts/daily-frame.mjs`.

## خروجی

| فایل | نقش |
| --- | --- |
| `frames/YYYY-MM-DD.png` | تصویر همان روز (UTC) |
| `frames/latest.png` | کپی آخرین فریم |

## دنیا

1. `mediumId` از آرشیو روز (`events.jsonl`) یا `--medium`.
2. اگر موتور C++ ساخته شده باشد و Medium از نوع model باشد: `tools/render.py` با نیروهای فعلی (manifest / بدن).
3. در غیر این صورت: `surface.png` متعهدشده در `worlds/<id>/`.
4. ری با `renderFrame(..., { background })` روی همان بافر کشیده می‌شود.

## در `life.yml`

بعد از `npm run day`: ساخت موتور، سپس `npm run daily-frame` به `life/frames/`؛ ویدیو در [`daily-video.md`](daily-video.md).

</div>
