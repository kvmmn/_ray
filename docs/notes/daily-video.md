<div dir="rtl">

# ویدیوی کوتاه روزانه (P6-4)

## نقش

چند ثانیه حرکت ری روی Medium امروز؛ همان اثری که اعلان و آشیانه لینک می‌کنند.

## فرمان

```bash
npm run daily-video -- --out-dir tmp/frames --archive-dir tmp/day
npm run daily-video -- --medium pale-shelf --out-dir tmp/frames --no-engine --seconds 2
```

هسته: `src/render/daily-video.ts`؛ CLI: `scripts/daily-video.mjs`. نیاز به `ffmpeg` / `ffprobe` روی PATH.

## پیش‌فرض

| | |
| --- | --- |
| fps | ۱۲ |
| طول | ۴ ثانیه (~۴۸ فریم) |
| کدک | H.264 (`libx264`)، `yuv420p`، `+faststart` |
| خروجی | `frames/YYYY-MM-DD.mp4` و `latest.mp4` |

پس‌زمینه همان مسیر [`daily-render.md`](daily-render.md) است؛ بین فریم‌ها ری چند گام نرم شبیه‌سازی می‌شود.

## قبول

- طول نزدیک به هدف (±۰٫۳۵ ثانیه)
- میانگین luma فریم‌ها بالای ۱۲ (نه کلیپ تقریباً سیاه)
- pad به ابعاد زوج برای yuv420

## در `life.yml`

بعد از `daily-frame`، `ffmpeg` نصب می‌شود و `npm run daily-video` به `life/frames/` می‌نویسد.

</div>
