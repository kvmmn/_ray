<div dir="rtl">

# تولد رسمی — روز ۱ (P10-3)

## تصمیم

کاوه در ۲۰۲۶-۱۲-۰۷ آزمایش هفت‌روزه را **تأیید** کرد ([`kawe-trial-review.md`](kawe-trial-review.md)). شاخه‌ی `life` از حافظه‌ی آزمایش پاک و برای روز ۱ آماده است (فقط اسکفولد پوشه‌ها).

## چه چیز خودکار است

| لایه | چه می‌کند | کجا ببین |
| --- | --- | --- |
| **Life** (Actions) | هر روز ~۰۵:۱۷ UTC کرون → روز mock، فریم، ویدیو، ناظر، دروازه، خبر | Actions → [Life](https://github.com/kvmmn/_ray/actions/workflows/life.yml) · شاخه‌ی [`life`](https://github.com/kvmmn/_ray/tree/life) |
| **نگهبان Nest** | هر روز ۰۸:۰۰ UTC اگر journal/frame همان روز نبود → کامنت Issue | Vercel Cron → `/api/guardian` · Issue `Ray — daily life` |
| **آشیانه** | دفترچه، ویدیو، دنیای تازه، **پنل وضعیت روز** | https://ray-nest-kercel274.vercel.app/home |
| **ردگیری Contact** | Langfuse (اگر کلیدها در GitHub Secrets باشند) | داشبورد Langfuse Hobby |

دستی (اولین بیدار شدن بعد از ادغام P10-3): Actions → **Life** → **Run workflow**.

## شاخه‌ی `life`

- هرگز در `main` ادغام نشود.
- پس از P10-3: فقط `events/` · `frames/` · `journal/` · `state/` (+ `.gitkeep`) و README تولد.
- هر روز موفق یک commit با پیشوند `life: day …`.

## Nest / Vercel — Env لازم برای رصد کامل

پروژه: `ray-nest` · Root=`nest`.

| نام | نقش | وضعیت ممیزی P10-3 |
| --- | --- | --- |
| `BLOB_READ_WRITE_TOKEN` | intake | **ست شده** |
| `LIFE_REPO` | پیش‌فرض `kvmmn/_ray` | در P10-3 به‌صورت plain ست می‌شود |
| `LIFE_BRANCH` | پیش‌فرض `life` | در P10-3 به‌صورت plain ست می‌شود |
| `NEST_PASSWORD` | ورود آشیانه | **کاوه باید در Vercel Env بگذارد** |
| `GITHUB_TOKEN` | خواندن life + کامنت نگهبان | **کاوه باید PAT با `contents:read` + `issues:write` بگذارد** |
| `CRON_SECRET` | Bearer نگهبان | معمولاً خودکار توسط Vercel Cron |

بدون `NEST_PASSWORD` ورود کار نمی‌کند؛ بدون `GITHUB_TOKEN` نگهبان نمی‌تواند روی Issue بنویسد و خلاصه‌ی خصوصی ممکن است محدود شود.

پنل وضعیت روی `/home` از `/api/status` می‌خواند: آخرین دفترچه/رسانه، پرچم Env (فقط بود/نبود)، لینک Actions و شاخه‌ی life.

## قدم کاوه بعد از ادغام

1. Vercel → `ray-nest` → Env: `NEST_PASSWORD` و `GITHUB_TOKEN` را بگذار → Redeploy.
2. Actions → Life → Run workflow (روز ۱ واقعی روی `life`).
3. Nest `/home` را باز کن و پنل وضعیت را چک کن؛ Issue `Ray — daily life` را Watch کن.

ارزیابی سه‌ماهه: [`quarterly-review.md`](quarterly-review.md) — **۲۰۲۷-۰۳-۰۷** Europe/Berlin.

</div>
