<div dir="rtl">

# تولد رسمی — روز ۱ (P10-3)

## تصمیم

کاوه در ۲۰۲۶-۱۲-۰۷ آزمایش هفت‌روزه را **تأیید** کرد ([`kawe-trial-review.md`](kawe-trial-review.md)). شاخه‌ی `life` از حافظه‌ی آزمایش پاک و برای روز ۱ آماده شد.

## وضعیت زنده (به‌روز ۲۰۲۶-۱۲-۰۷)

| | |
| --- | --- |
| روز ۱ روی `life` | **انجام شد** — commit `life: day 2026-12-07…` (دفترچه، فریم، ویدیو، دروازه) |
| تقویم ارزیابی | **انجام شد** — رویداد تمام‌روز **۲۰۲۷-۰۳-۰۷** روی تقویم Kawe ([`quarterly-review.md`](quarterly-review.md)) |
| کرون Life | فعال (~۰۵:۱۷ UTC / ~۰۶:۱۷ برلین) — از فردا خودکار |
| نگهبان Nest | cron ۰۸:۰۰ UTC در `vercel.json` |
| Issue `Ray — daily life` | **باقی‌مانده برای کاوه** (بدون دسترسی نوشتن GitHub از Agent) |
| Env Nest | ببین پایین |

لینک‌های روز ۱:

- دفترچه: https://github.com/kvmmn/_ray/blob/life/journal/2026-12-07.md
- تصویر: https://github.com/kvmmn/_ray/blob/life/frames/2026-12-07.png
- ویدیو: https://github.com/kvmmn/_ray/blob/life/frames/2026-12-07.mp4
- درخت life: https://github.com/kvmmn/_ray/tree/life

## چه چیز خودکار است

| لایه | چه می‌کند | کجا ببین |
| --- | --- | --- |
| **Life** (Actions) | هر روز کرون → روز، فریم، ویدیو، ناظر، دروازه، خبر | Actions → [Life](https://github.com/kvmmn/_ray/actions/workflows/life.yml) |
| **نگهبان Nest** | اگر journal/frame همان روز نبود → کامنت Issue | `/api/guardian` |
| **آشیانه** | دفترچه، ویدیو، دنیای تازه، پنل وضعیت | https://ray-nest-kercel274.vercel.app/home |
| **ردگیری Contact** | Langfuse اگر کلیدها باشند | داشبورد Langfuse Hobby |

## Nest / Vercel — Env

| نام | نقش | وضعیت |
| --- | --- | --- |
| `BLOB_READ_WRITE_TOKEN` | intake | ست شده |
| `LIFE_REPO` / `LIFE_BRANCH` | منبع life | ست شده (`kvmmn/_ray` / `life`) |
| `NEST_PASSWORD` | ورود آشیانه | **کاوه** |
| `GITHUB_TOKEN` | Contents + کامنت نگهبان/خبر | **کاوه** (PAT: `contents:read` + `issues:write`) |
| `CRON_SECRET` | Bearer نگهبان | معمولاً خودکار Vercel |

## فقط این‌ها برای کاوه مانده

1. Vercel → `ray-nest` → Env: `NEST_PASSWORD` + `GITHUB_TOKEN` → **Redeploy**.
2. یک Issue با عنوان دقیق `Ray — daily life` بساز (یا اولین `life.yml` بعد از ست شدن توکن خودش می‌سازد) و Watch کن.
3. Nest `/home` را با رمز باز کن و پنل وضعیت روز را ببین.

اختیاری: `GEMINI_API_KEY` / Langfuse در GitHub Secrets برای ناظر زنده و ردگیری.

ارزیابی سه‌ماهه: [`quarterly-review.md`](quarterly-review.md) — **۲۰۲۷-۰۳-۰۷** Europe/Berlin (در تقویم ثبت شد).

</div>
