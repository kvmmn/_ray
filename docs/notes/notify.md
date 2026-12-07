<div dir="rtl">

# خبر روزانه به کاوه (P6-7)

## تصمیم کانال (Q-03)

**اعلان GitHub** از طریق کامنت روی یک Issue ثابت با عنوان `Ray — daily life`.

دلیل: بدون Secret اضافه کار می‌کند (`GITHUB_TOKEN` در Actions)، کاوه با Watch روی Issue اعلان می‌گیرد، و تاریخچه‌ی پینگ‌ها در همان Issue می‌ماند. ایمیل/تلگرام بعداً اگر کاوه بخواهد عوض می‌شود.

## فرمان

```bash
npm run notify-day -- --life-dir ../life --date 2026-12-07 --dry-run
npm run notify-day -- --life-dir ../life --repo kvmmn/_ray
```

هسته: `src/nest/notify.ts`؛ CLI: `scripts/notify-day.mjs`.

## محتوا

یک جمله (medium، نتیجه‌ی دروازه، مرگ‌ها، علامت روز آرام) + لینک تصویر/ویدیو روی شاخه‌ی `life` + لینک گزارش کیفیت.

اگر رسانه بعد از دروازه حذف شده باشد، صریحاً «منتشر نشد» نوشته می‌شود.

کپی همان متن در `life/journal/YYYY-MM-DD.notify.md` ذخیره و با commit روزانه push می‌شود.

## در `life.yml`

بعد از quality-gates، قبل از commit: `npm run notify-day` با `issues: write`.

## قبول واقعی

یک بار **Actions → Life → Run workflow**؛ Issue `Ray — daily life` باید کامنت تازه بگیرد (و در اعلان‌های GitHub کاوه دیده شود).

</div>
