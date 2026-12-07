<div dir="rtl">

# ناظر دفترچه (P7-1)

## نقش

ناظر از رخدادهای بایگان یک روز، یک صفحه‌ی Markdown می‌نویسد: خلاصه‌ی روایی + بلوک اعداد (برای بررسی واقعیت در P7-2).

## فرمان

```bash
# CI / بدون کلید — مدل mock
npm run observe-day -- \
  --archive-dir path/to/events-dir \
  --out-dir path/to/journal \
  --date 2026-12-07 \
  --mock

# زنده — نیاز به GEMINI_API_KEY در env / GitHub Secrets (هرگز در گیت)
GEMINI_API_KEY=… npm run observe-day -- \
  --archive-dir ../life/events \
  --out-dir ../life/journal \
  --date 2026-12-07
```

خروجی: `journal/YYYY-MM-DD.md`.

## مدل

| مسیر | کی |
| --- | --- |
| `createMockObserverModel` | تست و CI؛ بدون شبکه |
| `createGeminiObserverModel` | Google AI Studio / Gemini API؛ پیش‌فرض مدل باز `gemma-3-4b-it` (`GEMINI_MODEL` برای عوض کردن) |

**Q-05:** سقف لایه‌ی رایگان و در دسترس بودن Gemma در AI Studio را کاوه باید در داشبورد تأیید کند؛ اگر `gemma-3-4b-it` در حساب نبود، `GEMINI_MODEL=gemini-2.0-flash` (یا مدل رایگان موجود) را بگذار.

**جایگزین Space:** هنوز سیم‌کشی نشده؛ اگر Gemini کافی نبود، همان الگوی CellGemma Space می‌تواند مدل روایی جدا بگیرد (بعد از تصمیم کاوه). تا آن موقع mock + Gemini کافی است؛ P7-5 دفترچه‌ی خودکار بدون مدل را می‌پوشاند.

## کد

- `src/agents/observer/` — خلاصه، صفحه، mock، Gemini، CLI
- اسرار: فقط `GEMINI_API_KEY` (نام در [`secrets-layout.md`](secrets-layout.md))

## بررسی واقعیت

اعداد بلوک حقایق با آرشیو سنجیده می‌شوند: [`journal-factcheck.md`](journal-factcheck.md) · `npm run journal-factcheck` · پرچم `--factcheck` روی `observe-day`.

## قالب

قفل P7-3: [`journal-template.md`](journal-template.md) (`p7-3` + صفحه‌ی `.tech.md`).

## یادداشت کاوه

[`kawe-notes.md`](kawe-notes.md) · `npm run kawe-note`.

## خارج از این تسک

دفترچه‌ی جایگزین بدون مدل (P7-5)، اتصال به `life.yml`.

</div>
