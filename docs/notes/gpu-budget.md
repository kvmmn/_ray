<div dir="rtl">

# بودجه‌ی روزانه‌ی GPU و روز آرام (P4-7)

## چرا

ZeroGPU رایگان حدود **۵ دقیقه (۳۰۰ ثانیه)** در روز می‌دهد. سهمیه با عدد `duration=` روی Space رزرو می‌شود (الان **۶۰ ثانیه** برای هر Contact)، نه فقط زمان واقعی generate (~۱۵ ثانیه). با `duration=60` حدود **۵ Contact در روز** جا می‌شود.

## ماژول

| | |
| --- | --- |
| بودجه | `src/engines/gpu-budget.ts` → `GpuBudget` |
| تماس با بودجه | `src/engines/respond-with-budget.ts` → `respondWithBudget` |
| مرز روز | تقویم **Europe/Berlin** (`YYYY-MM-DD`) |
| سقف پیش‌فرض | `GPU_DAILY_CAP_SEC = 300` |
| رزرو هر تماس | `GPU_CALL_RESERVE_SEC = 60` |

`canSpend` قبل از تماس؛ اگر جا نبود → روز آرام با دلیل `quota` و **بدون** صدا زدن موتور.
اگر موتور صدا زده شد (موفق یا ناموفق)، همان رزرو ثبت می‌شود چون HF همان `duration` را حساب می‌کند.

## روز آرام

وقتی Contact درونی ممکن نیست، ری همان روز را فقط با رشته‌ی بیرونی ادامه می‌دهد؛ `GeneShift` اعمال نمی‌شود. دلایل:

| دلیل | معنی |
| --- | --- |
| `quota` | سقف روزانه تمام شده یا پیام سهمیه ZeroGPU |
| `config` | تنظیمات/توکن (مثلاً `CellGemmaConfigError`) |
| `timeout` | مهلت تماس |
| `space_error` | خطای Space / شبکه بعد از تلاش دوباره |

**Kaggle فعلاً معوق است** (تصمیم کاوه، ۲۰۲۶-۱۲-۰۷). مسیر جایگزین: HF → (retry داخل کلاینت) → روز آرام. اسکفولد Kaggle در ریپو می‌ماند برای بعد.

گراف زندگی (`createInteractionNode` / `runHeartbeat`) این نتیجه را مصرف می‌کند؛ رخداد `quiet_day` در بایگان ثبت می‌شود — [`quiet-day.md`](quiet-day.md).

</div>
