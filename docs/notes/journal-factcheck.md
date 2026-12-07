<div dir="rtl">

# بررسی واقعیت اعداد دفترچه (P7-2)

## هدف

هر عددی که در صفحه‌ی دفترچه آمده باید با رخدادهای همان روز یکی باشد. ناظر حق اختراع شمارش ندارد.

## چه چیزهایی چک می‌شود

از بلوک `## اعداد (منبع رخداد)` و `## شمارش kind`:

| کلید | منبع |
| --- | --- |
| `eventCount` / `heartbeats` / `contacts` / `geneShifts` / `deaths` / `quietDays` | `DayBrief` از `summarizeDay` |
| شمارش هر `kind` | همان brief |
| `mediums` | فهرست `mediumId`های روز |
| تاریخ عنوان | باید با `--date` یکی باشد |

کلید جاافتاده = شکست.

## فرمان

```bash
# صفحه‌ی خوب
npm run journal-factcheck -- \
  --date 2026-12-07 \
  --archive-dir path/to/events \
  --page path/to/journal/2026-12-07.md

# همراه نوشتن صفحه
npm run observe-day -- --archive-dir … --out-dir … --mock --factcheck
```

کد: `src/agents/observer/factcheck.ts`.

## قبول

تست واحد: صفحه‌ی تولیدشده قبول؛ صفحه‌ی عمداً خراب (`deaths: 99` یا `contacts` غلط) رد.

روایت آزاد (متن خلاصه) هنوز عددسازی روایی را اسکن نمی‌کند — P7-3/کیفیت بعدی می‌تواند سخت‌گیرتر شود؛ منبع حقیقت همان بلوک اعداد است.

</div>
