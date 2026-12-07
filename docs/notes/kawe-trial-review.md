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
| تأیید کاوه | **در انتظار** — این سند را تیک بزن یا در PR/چت بنویس |

## اجرای دوباره (لوکال)

```bash
npm run trial-7d -- --trial-dir tmp/trial-7d --beats 2
# گزارش: tmp/trial-7d/trial-report.md
# جزئیات harness: seven-day-trial.md
```

فیکسچر ریپو با `--beats 2` روی `crimson-reef` ساخته شده؛ انتظار: `trial-7d ok 7/7`.

## چک‌لیست بازبینی

کاوه لطفاً هر مورد را با ✅ / ❌ / ؟ علامت بزن (همین فایل یا کامنت PR):

- [ ] گزارش هفت‌روزه خواناست و ۷ از ۷ قبول است
- [ ] آرشیو روزها (`days/day-01` … `day-07`) برای ادامه کافی به نظر می‌رسد
- [ ] صفحه‌ی برگه‌ی هفتگی + برچسب واکنش (`kawe-react`) قابل‌فهم است
- [ ] خروجی mock برای شروع روز ۱ کافی است (بدون نیاز به GPU زنده در همین لحظه)
- [ ] اجازهٔ رفتن به **P10-3** (پاک کردن شاخه‌ی life آزمایشی و شروع روز ۱) داده می‌شود

## تصمیم

| فیلد | مقدار |
| --- | --- |
| تصمیم | _خالی — کاوه پر می‌کند: تأیید / نیاز به تنظیم_ |
| تاریخ | |
| یادداشت | |

تا وقتی ردیف تصمیم خالی است، **P10-3 را اجرا نکن** مگر کاوه صریحاً بگوید.

</div>
