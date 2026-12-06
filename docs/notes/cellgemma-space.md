<div dir="rtl">

# Space صفر‌جی‌پی‌یو برای CellGemma (P4-3) — وضعیت فعلی

تاریخ: ۲۰۲۶-۱۲-۰۶ · **هنوز کامل نیست:** زمان واقعی generate روی Space اندازه‌گیری نشده.

## آنچه در ریپو آماده است

| مسیر | نقش |
| --- | --- |
| `spaces/cellgemma-ray/app.py` | Gradio + `@spaces.GPU(duration=180)`؛ بار `google/cellgemma-e4b`؛ `respond` → JSON با `text` و `wall_sec` |
| `spaces/cellgemma-ray/requirements.txt` | torch / transformers / gradio / spaces |
| `spaces/cellgemma-ray/README.md` | راهنمای Deploy روی HF (YAML Space) |
| `tools/call_cellgemma_space.py` | یک تماس از ماشین محلی با `CELLGEMMA_SPACE` + `HF_TOKEN` |

Stage 1 فقط (`+/-GENE`). ExpressionDecoder نیست (P4-6).

## چرا زمان‌سنجی انجام نشد

Agent این محیط (۲۰۲۶-۱۲-۰۶، پس از ساخت توکن جدید توسط کاوه):

- `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN` هنوز در env نیست (باید در **Cursor Secrets** ذخیره شود — **هرگز در چت پیست نشود**).
- `CELLGEMMA_SPACE` هم نیست؛ URL اسپیس Deployشده هنوز نیامده.
- Agent نمی‌تواند به حساب HF کاوه Space بسازد یا ZeroGPU بگیرد.
- CUDA محلی هم نیست (P4-2).

بنابراین **P4-3 تیک نمی‌خورد** تا: (۱) توکن در Cursor Secrets باشد، (۲) Space صفر‌جی‌پی‌یو Deploy شود و URL برسد، (۳) یک `respond` موفق زمان‌دار ثبت شود.

## کار کاوه (کوتاه)

چیدمان کامل اسرار (Cursor / GitHub / Vercel / Space): [`secrets-layout.md`](secrets-layout.md).

1. **Q-02:** حساب HF ≥ ۳۰ روز + ایمیل تأییدشده؟
2. توکن HF را فقط در **Cursor Secrets** با نام `HF_TOKEN` ذخیره کن (نه چت، نه گیت). Agent از UI درخواست setup کرده.
3. از پوشه‌ی `spaces/cellgemma-ray/` یک Space با سخت‌افزار **ZeroGPU** بساز (حداکثر ۲ Space رایگان).
4. URL را در Secret/Env به نام `CELLGEMMA_SPACE` بگذار — شکل نمونه:

```text
https://huggingface.co/spaces/<user>/cellgemma-ray
```

5. بعد از آن Agent اجرا می‌کند: `python3 tools/call_cellgemma_space.py` و `client_wall_sec` / `response.wall_sec` را اینجا می‌نویسد تا Q-01 از نظر زمان بسته شود.

## بودجهٔ روزانه (برآورد تا قبل از اندازه‌گیری)

| فرض | نتیجه |
| --- | --- |
| سهمیه رایگان | ۵ دقیقه GPU / روز |
| `duration=180` در decorator | سقف رزرو هر تماس؛ مصرف واقعی معمولاً کمتر است اگر generate زود تمام شود |
| هدف ری | چند تماس کم در هر روز (نه ده‌ها) |

تا `wall_sec` واقعی نیاید، تعداد تماسِ امن در روز حدس است نه عدد.

## پیوندها

- کارت مدل: [google/cellgemma-e4b](https://huggingface.co/google/cellgemma-e4b)
- ZeroGPU: [Spaces ZeroGPU docs](https://huggingface.co/docs/hub/spaces-zerogpu)
- پروب محلی: `docs/notes/cellgemma-load.md` (P4-2)

</div>
