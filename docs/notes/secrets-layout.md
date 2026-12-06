<div dir="rtl">

# چیدمان پایدار اسرار ری (Cursor / GitHub / Vercel / HF Space)

تاریخ: ۲۰۲۶-۱۲-۰۶ · **هیچ مقداری اینجا یا در گیت نیست.** فقط نام‌ها و محل نگهداری.

هدف: ری همیشه کار کند بدون پیست توکن در چت و بدون «دسترسی گم‌شده» در هر Agent جدید.

## اصل‌ها

1. **هرگز commit نکن** — نه `.env`، نه مقدار در کد، نه در PR، نه در چت.
2. **هر مصرف‌کننده یک انبار پایدار دارد** — Agentها → Cursor Secrets؛ Actions → GitHub Secrets؛ Nest وب → Vercel Env؛ خود Space → تنظیمات HF Space در صورت نیاز.
3. **همان نام در همه‌جا** مگر سرویس قرارداد دیگری بخواهد (مثلاً `HUGGING_FACE_HUB_TOKEN` فقط به‌عنوان alias خوانده می‌شود؛ canonical = `HF_TOKEN`).
4. Nest هنوز ساخته نشده (**P8-1**). نام‌های Vercel برای آینده‌اند؛ پروژه‌ی Vercel ری هنوز در حساب کاوه نیست.

## جدول اصلی

| نام | کجا زندگی می‌کند | کی به آن نیاز دارد | الان؟ | یادداشت |
| --- | --- | --- | --- | --- |
| `HF_TOKEN` | **Cursor Secrets** (الزامی برای Agent) | Agentها، `tools/call_cellgemma_space.py`، بعداً Actions روزانه | **الان بگذار** | توکن HF با دسترسی خواندن؛ هرگز در چت |
| `CELLGEMMA_SPACE` | **Cursor Secrets** (یا Env غیرسری؛ می‌تواند URL عمومی باشد) | همان اسکریپت تماس Space | **URL معلوم** — هنوز در env این Agent unset | مقدار شناخته‌شده: `https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE` (id: `kvmmn/CELLGEMMA_SPACE`) |
| `HF_TOKEN` | **GitHub Secrets** (ریپو) | Workflow زندگی روزانه (فاز ۶+) که Space را صدا می‌زند | بعداً، پیش از P6 | همان مقدار منطقی؛ Actions جدا از Cursor است |
| `CELLGEMMA_SPACE` | **GitHub Secrets** یا متغیر Actions | همان | بعداً | URL ثابت است؛ Secret یا Variable هر دو OK |
| `HF_TOKEN` | **Vercel** Env (پروژه‌ی Nest، وقتی P8-1 ساخته شد) | فقط اگر Nest خودش Space/Hub را صدا بزند | نه هنوز | Nest سبک است؛ تماس سنگین CellGemma در Actions است — فقط اگر API نگهبان نیاز داشت |
| `CELLGEMMA_SPACE` | **Vercel** Env | همان شرط | نه هنوز | — |
| `GEMINI_API_KEY` | GitHub Secrets (+ در صورت نیاز Vercel) | ناظر دفترچه (P7) | بعداً | لایه‌ی رایگان Gemini |
| `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` / `LANGFUSE_HOST` | GitHub Secrets (+ Vercel اگر UI ردگیری ببیند) | مانیتورینگ (P9) | بعداً | Hobby Cloud |
| `KAGGLE_USERNAME` / `KAGGLE_KEY` | GitHub Secrets (+ Cursor اگر Agent تست کند) | جایگزین CellGemma (P4-5) | بعداً | فقط اگر ZeroGPU کافی نبود |
| (Space runtime) | **Hugging Face Space Secrets** | خود `spaces/cellgemma-ray` روی ZeroGPU | فقط در صورت نیاز | مدل `google/cellgemma-e4b` عمومی است؛ معمولاً Secret روی Space لازم نیست. توکن تماس‌گیرنده جداست |

## کی کجا تنظیم می‌کند (کاوه)

### ۱) Cursor Cloud Agent — همین الان (مسدودکنندهٔ P4-3)

محیط Agent: [39551d7d-f198-11f1-b7dd-16e7ca6d3c6c](https://cursor.com/dashboard/cloud-agents/environments/e/39551d7d-f198-11f1-b7dd-16e7ca6d3c6c)

| نام | الزامی؟ | وضعیت ۲۰۲۶-۱۲-۰۶ |
| --- | --- | --- |
| `HF_TOKEN` | بله | هنوز در Runtime secrets این محیط دیده نشد → Agent جدید بعد از Save |
| `CELLGEMMA_SPACE` | توصیه می‌شود | URL از کاوه معلوم است؛ در Secrets بگذار تا Agent بعدی خودکار بگیرد |

Agent از طریق UIی Secrets درخواست می‌کند؛ **مقدار را در چت ننویس.** بعد از ذخیره، Agent بعدی (این run توکن تازه را نمی‌بیند) env را می‌بیند.

### ۲) Hugging Face Space — Deploy اسپیس (کار کاوه)

1. Space ساخته شده: **`kvmmn/CELLGEMMA_SPACE`** → https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE (کاوه اعلام کرد؛ بدون توکن پروب Agent = 401/خصوصی).
2. Q-02: حساب ≥ ۳۰ روز + ایمیل تأییدشده؟
3. `CELLGEMMA_SPACE` را در Cursor Secrets بگذار (همان URL بالا).
4. جزئیات: `docs/notes/cellgemma-space.md` و `spaces/cellgemma-ray/README.md`.

### ۳) GitHub Secrets — برای Actions / زندگی روزانه (بعداً)

Settings → Secrets and variables → Actions. نام‌های پیشنهادی وقتی workflow روزانه نوشته شد:

| نام | نقش |
| --- | --- |
| `HF_TOKEN` | تماس Space / Hub |
| `CELLGEMMA_SPACE` | آدرس Space |
| `GEMINI_API_KEY` | ناظر |
| `LANGFUSE_PUBLIC_KEY` | مانیتورینگ |
| `LANGFUSE_SECRET_KEY` | مانیتورینگ |
| `LANGFUSE_HOST` | معمولاً `https://cloud.langfuse.com` |
| `KAGGLE_USERNAME` / `KAGGLE_KEY` | فقط اگر مسیر Kaggle روشن شد |

CI فعلی (`.github/workflows/ci.yml`) **هیچ سری نیاز ندارد** — فقط build/test/golden.

### ۴) Vercel — Nest وب (P8-1 به‌بعد)

هنوز پروژه‌ی Vercel برای `_ray` ساخته نشده (در تیم Vercel کاوه پروژه‌ای با نام ray دیده نشد). وقتی Nest ساخته شد:

1. Project → Settings → Environment Variables.
2. برای Production / Preview همان نام‌های لازم Nest را بگذار (نه همه‌ی GPU secrets مگر Nest واقعاً بخواند).
3. نام‌های محتمل آینده: `GEMINI_API_KEY` (اگر ناظر از Nest صدا زده شود)، کلیدهای Langfuse اگر UI بخواهد، و در صورت تماس مستقیم `HF_TOKEN` + `CELLGEMMA_SPACE`.
4. **هرگز** مقدار را در ریپو یا چت نگذار؛ داشبورد Vercel یا `vercel env add`.

`bind-app-secrets` برای اپ publishشده‌ی Cursor جداست و نام‌های رزرو (`VERCEL_*`, `NEXT_PUBLIC_*`, …) را قبول نمی‌کند — برای Nest روی Vercel از Env خود Vercel استفاده کن.

## جریان تماس CellGemma (الان)

```text
Cursor Agent / local
    │  HF_TOKEN + CELLGEMMA_SPACE  (از Cursor Secrets یا env محلی)
    ▼
tools/call_cellgemma_space.py
    ▼
HF Space ZeroGPU  (spaces/cellgemma-ray)  ← runtime جدا؛ وزن مدل آنجا لود می‌شود
```

بعداً همان دو نام در GitHub Secrets برای cron روزانه تکرار می‌شوند.

## چه چیزی هنوز P4-3 را نگه داشته

| مورد | وضعیت |
| --- | --- |
| Scaffolding Space + اسکریپت تماس | آماده در ریپو |
| Deploy ZeroGPU + URL | **معلوم:** `kvmmn/CELLGEMMA_SPACE` |
| `HF_TOKEN` در Cursor Runtime secrets این محیط | **مسدودکنندهٔ اصلی باقی‌مانده** — unset در این Agent |
| یک `respond` زمان‌دار در `cellgemma-space.md` | بعد از تزریق توکن + Agent جدید |

**P4-3 تیک نمی‌خورد** تا یک تماس موفق با `wall_sec` واقعی ثبت شود.

## پیوندها

- وضعیت Space: `docs/notes/cellgemma-space.md`
- معماری روزانه (محل اجرا): `docs/architecture/05-daily-life.md`
- محدودیت‌ها: `docs/constraints.md`
- Q-08 در `docs/DEVELOPMENT.md` §۷

</div>
