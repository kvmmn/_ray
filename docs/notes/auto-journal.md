<div dir="rtl">

# دفترچه‌ی جایگزین خودکار (P7-5)

اگر مدل ناظر (Gemini/Gemma) در دسترس نباشد، روز بدون صفحه نمی‌ماند: یک گزارش **فقط از روی رخدادها** نوشته می‌شود.

## رفتار

| شرط | مدل |
| --- | --- |
| `--mock` | `mock-observer` (تست) |
| `--auto` | `auto-observer` (اجبار) |
| بدون `GEMINI_API_KEY` | `auto-observer` (پیش‌فرض) |
| با کلید | Gemini/Gemma زنده |

روایت auto فقط اعداد و برجستگی‌های `DayBrief` را بازمی‌گوید؛ عدد تازه‌ای نمی‌سازد. `journal-factcheck` باید قبول شود.

```bash
# بدون کلید — خودکار
npm run observe-day -- \
  --archive-dir path/to/events \
  --out-dir path/to/journal \
  --date 2026-12-07 \
  --factcheck

# اجبار auto حتی با کلید
npm run observe-day -- … --auto
```

کد: `src/agents/observer/auto.ts`.

معماری: اگر مدل جواب نداد، فردا می‌توان با کلید روایت را غنی کرد — [`05-daily-life.md`](../architecture/05-daily-life.md).

</div>
