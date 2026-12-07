<div dir="rtl">

# زنده نگه‌داشتن زمان‌بند روزانه (P6-8)

## چرا این سند؟

GitHub Actions روی ریپوهای **عمومی** اگر مدتی بی‌فعالیت به نظر برسند، کرون‌ها را خاموش می‌کند. زندگی ری به همان کرون وابسته است (`life.yml` هر روز ~۰۶:۱۷ برلین). بدون بیداری خودکار، نه تصویر روز می‌آید، نه کامنت خبر.

**قبول P6-8:** همین سند + چک‌لیست کاوه.

## نبض زنده: commit روی شاخه‌ی `life`

هر اجرای موفق Life یک commit با پیام شبیه `life: day YYYY-MM-DDTHH:MMZ` روی شاخه‌ی [`life`](life-branch.md) می‌گذارد (رویدادها، حالت، فریم، journal، notify).

همین commit روزانه‌ی حافظه همان «فعالیت» است که زمان‌بند را از خواب GitHub بیرون نگه می‌دارد — نه commit روی `main`.

| چیز | نقش |
| --- | --- |
| کرون `17 5 * * *` UTC | شروع بیداری |
| `workflow_dispatch` | بیدار کردن دستی اگر کرون جا افتاد |
| commit روی `life` | اثبات فعالیت ریپو برای GitHub |
| Issue [`Ray — daily life`](notify.md) | اعلان به کاوه که روز اجرا شد |
| نگهبان آشیانه (**P8-7**) | cron Vercel `/api/guardian` اگر روز UTC ثبت نشد، روی Issue خبر می‌دهد — [`nest-guardian.md`](nest-guardian.md) |

جزئیات کرون و گام‌ها: [`life-yml.md`](life-yml.md). معماری: [`05-daily-life.md`](../architecture/05-daily-life.md). سؤال باز/کنترل‌شده: **Q-07** در `DEVELOPMENT.md`.

## اگر یک صبح اجرا نیامد

1. **Actions → Life** را باز کن. آخرین run کی بوده؟ شکست خورده یا اصلاً نبوده؟
2. اگر workflow با برچسب *This scheduled workflow is disabled because …* خاموش شده:
   - دکمه‌ی **Enable workflow** را بزن
   - یک بار **Run workflow** بزن تا commit تازه‌ی `life` ثبت شود
3. اگر run قرمز است: لاگ همان job را بخوان (معمولاً رندر/دروازه/notify)؛ بعد از رفع، دوباره دستی اجرا کن.
4. اگر Issue خبر روز کامنت تازه ندارد ولی `life` commit دارد: فقط notify گیر کرده — [`notify.md`](notify.md).
5. اگر چند روز متوالی هیچ چیزی نیست: نگهبان Vercel (**P8-7**) هم باید کامنت زده باشد — [`nest-guardian.md`](nest-guardian.md)؛ باز هم Enable workflow + Run دستی را بزن.

## چک‌لیست کوتاه کاوه

- [ ] تب Actions → Life هنوز **Enabled** است
- [ ] روی شاخه‌ی `life` در ۲۴ ساعت گذشته (تقریباً) یک commit `life: day …` هست
- [ ] Issue `Ray — daily life` کامنت امروز را دارد
- [ ] اگر شک داری: یک `workflow_dispatch` بزن — نیازی به Secret اضافه برای مسیر mock نیست

## عمداً اینجا نیست

- ممیزی اسرار در ریپو (**P6-9**، انجام شده)
- تغییر ساعت کرون (مگر کاوه بخواهد)

</div>
