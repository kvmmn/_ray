<div dir="rtl">

# بازبینی کاوه روی آزمایش هفت‌روزه (P10-2)

قبل از روز ۱ رسمی، کاوه این بسته را نگاه می‌کند و می‌گوید برو جلو / این را عوض کن.

## وضعیت بسته

| | |
| --- | --- |
| آزمایش P10-1 | `npm run trial-7d` — مسیر mock، بدون Secret |
| فیکسچر commitشده | [`docs/fixtures/trial-7d/`](../fixtures/trial-7d/) |
| گزارش | [`trial-report.md`](../fixtures/trial-7d/trial-report.md) · [`trial-report.json`](../fixtures/trial-7d/trial-report.json) |
| برگه‌ی هفتگی نمونه | [`docs/fixtures/weekly-sheet/sheet.md`](../fixtures/weekly-sheet/sheet.md) |
| واکنش نمونه | [`reactions.jsonl`](../fixtures/weekly-sheet/reactions.jsonl) |
| تأیید کاوه | **تأیید** — ۲۰۲۶-۱۲-۰۷ (چت: شروع روز ۱ + بیداری خودکار + تجهیز Nest) |

## اجرای دوباره (لوکال)

```bash
npm run trial-7d -- --trial-dir tmp/trial-7d --beats 2
# گزارش: tmp/trial-7d/trial-report.md
# جزئیات harness: seven-day-trial.md
```

فیکسچر ریپو با `--beats 2` روی `crimson-reef` ساخته شده؛ انتظار: `trial-7d ok 7/7`.

## چک‌لیست بازبینی

کاوه لطفاً هر مورد را با ✅ / ❌ / ؟ علامت بزن (همین فایل یا کامنت PR):

- [x] گزارش هفت‌روزه خواناست و ۷ از ۷ قبول است
- [x] آرشیو روزها (`days/day-01` … `day-07`) برای ادامه کافی به نظر می‌رسد
- [x] صفحه‌ی برگه‌ی هفتگی + برچسب واکنش (`kawe-react`) قابل‌فهم است
- [x] خروجی mock برای شروع روز ۱ کافی است (بدون نیاز به GPU زنده در همین لحظه)
- [x] اجازهٔ رفتن به **P10-3** (پاک کردن شاخه‌ی life آزمایشی و شروع روز ۱) داده می‌شود

## تصمیم

| فیلد | مقدار |
| --- | --- |
| تصمیم | **تأیید** |
| تاریخ | ۲۰۲۶-۱۲-۰۷ |
| یادداشت | شروع روز ۱؛ بیداری روزانه و نگهبان خودکار؛ Nest/Vercel برای رصد کامل تجهیز شود |

P10-3 پس از این تأیید اجرا می‌شود. جزئیات تولد: [`formal-birth.md`](formal-birth.md).

</div>
