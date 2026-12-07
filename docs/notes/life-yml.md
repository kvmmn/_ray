<div dir="rtl">

# بیداری روزانه (`life.yml`) — P6-2

## نقش

هر روز Actions ری را بدون دخالت انسان بیدار می‌کند: یک روز mock اجرا می‌شود و خروجی روی شاخه‌ی [`life`](life-branch.md) commit می‌شود.

فایل: `.github/workflows/life.yml`

## زمان‌بندی

| | |
| --- | --- |
| کرون | `17 5 * * *` (UTC) |
| نیت | حدود ۰۶:۱۷ به وقت برلین در CET (زمستان) |
| دستی | `workflow_dispatch` از تب Actions → Life → Run workflow |

در CEST همان کرون حدود ۰۷:۱۷ برلین می‌شود؛ دقیقه‌ی غیررُند برای کم‌کردن صف سر ساعت است.

## چه می‌کند

1. کد را از شاخه‌ی پیش‌فرض در `code/` چک‌اوت می‌کند.
2. شاخه‌ی `life` را در `life/` چک‌اوت می‌کند.
3. `npm ci`، ساخت موتور دنیا، و `npm run day` (۶ ضربان mock، بدون GPU).
4. آرشیو → `life/events/` (`events.jsonl`، `lineage.json`).
5. چک‌پوینت → `life/state/life-checkpoints.sqlite` (`LIFE_CHECKPOINT_RELPATH`).
6. `npm run observe-day` → `life/journal/YYYY-MM-DD.md` (با `GEMINI_API_KEY` اگر Secret باشد؛ وگرنه auto-observer) ([جزئیات](observer.md)).
7. `npm run daily-frame` → `life/frames/YYYY-MM-DD.png` و `latest.png` ([جزئیات](daily-render.md)).
8. `npm run daily-video` → `life/frames/YYYY-MM-DD.mp4` و `latest.mp4` ([جزئیات](daily-video.md)).
9. `npm run quality-gates` → گزارش در `journal/`؛ روی fail رسانه حذف می‌شود ([جزئیات](quality-gates.md)).
10. `npm run notify-day` → کامنت روی Issue ثابت + `journal/YYYY-MM-DD.notify.md` ([جزئیات](notify.md)).
11. اگر تغییری بود، commit و push فقط به `life`.

تولد رسمی (P10-3): [`formal-birth.md`](formal-birth.md) · نگهبان Nest اگر روز ثبت نشد خبر می‌دهد.

## اجرای دستی (قبول P6-2)

بعد از ادغام در `main`:

1. GitHub → Actions → **Life**
2. **Run workflow**
3. منتظر موفقیت بمان؛ روی `life` یک commit جدید با پیشوند `life: day …` ببین

بدون نیاز به Secret اضافه برای مسیر mock.

اختیاری: `RAY_FORCE_QUIET=quota` (یا `1`) برای اجبار روز آرام در Actions — [`quiet-day.md`](quiet-day.md).

## زنده ماندن زمان‌بند

commit روزانه‌ی شاخه‌ی `life` همان نبض فعالیت برای GitHub است. چک‌لیست و بازیابی کرون خاموش‌شده: [`scheduler-keepalive.md`](scheduler-keepalive.md).

## اسرار

ممیزی P6-9: [`secrets-audit.md`](secrets-audit.md) · چیدمان: [`secrets-layout.md`](secrets-layout.md).

</div>
