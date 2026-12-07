<div dir="rtl">

# نگهبان روز جاافتاده (P8-7)

## نقش

اگر `life.yml` اصلاً اجرا نشود (کرون Actions خاموش/جاافتاده)، کاوه باید خبر بگیرد. نگهبان روی Vercel هر روز ساعت **۰۸:۰۰ UTC** مسیر `/api/guardian` را صدا می‌زند و برای تاریخ UTC همان روز، وجود `journal/YYYY-MM-DD.md` یا `frames/YYYY-MM-DD.png` روی شاخه‌ی `life` را می‌سنجد.

اگر هر دو نبودند → کامنت روی Issue ثابت `Ray — daily life` (همان کانال P6-7).

زمان life کرون: ~۰۵:۱۷ UTC؛ نگهبان بعد از آن است تا false positive کم شود.

## پیکربندی

در `nest/vercel.json`:

```json
"crons": [{ "path": "/api/guardian", "schedule": "0 8 * * *" }]
```

| Env | نقش |
| --- | --- |
| `CRON_SECRET` | Vercel معمولاً می‌سازد؛ درخواست باید `Authorization: Bearer …` داشته باشد |
| `GITHUB_TOKEN` | با `issues: write` برای کامنت؛ لازم برای notify واقعی |
| `LIFE_REPO` / `LIFE_BRANCH` | اختیاری؛ پیش‌فرض `kvmmn/_ray` / `life` |

دستی (dry-run بدون کامنت):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://ray-nest-kercel274.vercel.app/api/guardian?date=2026-12-07&dryRun=1"
```

## تست

`nest/lib/guardian.test.mjs` — فیکسچر روز جاافتاده + mock GitHub → `notified: true`.

</div>
