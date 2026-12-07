<div dir="rtl">

# ناظر دفترچه (P7-1)

## نقش

ناظر از رخدادهای بایگان یک روز، یک صفحه‌ی Markdown می‌نویسد: خلاصه‌ی روایی + بلوک اعداد (برای بررسی واقعیت در P7-2).

## فرمان

```bash
# CI — مدل mock
npm run observe-day -- \
  --archive-dir path/to/events-dir \
  --out-dir path/to/journal \
  --date 2026-12-07 \
  --mock

# بدون کلید — گزارش خودکار (P7-5)
npm run observe-day -- \
  --archive-dir path/to/events-dir \
  --out-dir path/to/journal \
  --date 2026-12-07

# زنده — نیاز به GEMINI_API_KEY در env / GitHub Secrets (هرگز در گیت)
GEMINI_API_KEY=… npm run observe-day -- \
  --archive-dir ../life/events \
  --out-dir ../life/journal \
  --date 2026-12-07
```

خروجی: `journal/YYYY-MM-DD.md` (+ `.tech.md`).

## مدل

| مسیر | کی |
| --- | --- |
| `createMockObserverModel` | تست و CI؛ `--mock` |
| `createAutoObserverModel` | بدون کلید یا `--auto` — [`auto-journal.md`](auto-journal.md) |
| `createGeminiObserverModel` | با `GEMINI_API_KEY`؛ پیش‌فرض `gemma-3-4b-it` |

**Q-05:** سقف لایه‌ی رایگان و در دسترس بودن Gemma در AI Studio را کاوه باید تأیید کند؛ در صورت نیاز `GEMINI_MODEL`.

## کد

- `src/agents/observer/` — خلاصه، صفحه، mock، auto، Gemini، CLI
- اسرار: فقط `GEMINI_API_KEY` (نام در [`secrets-layout.md`](secrets-layout.md))

## بررسی واقعیت

[`journal-factcheck.md`](journal-factcheck.md) · `npm run journal-factcheck` · `--factcheck`.

## قالب

[`journal-template.md`](journal-template.md)

## یادداشت کاوه

[`kawe-notes.md`](kawe-notes.md) · `npm run kawe-note`.

## خارج از این تسک

اتصال به `life.yml`؛ آشیانه‌ی وب (**P8**).

</div>
