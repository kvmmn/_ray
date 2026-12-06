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

Agent این محیط:

- `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN` ندارد (Secrets خالی).
- نمی‌تواند به حساب HF کاوه Space بسازد یا ZeroGPU بگیرد.
- CUDA محلی هم نیست (P4-2).

بنابراین **P4-3 تیک نمی‌خورد** تا کاوه Space را Deploy کند و یک `respond` موفق زمان‌دار ثبت شود.

## کار کاوه (کوتاه)

1. **Q-02:** حساب HF ≥ ۳۰ روز + ایمیل تأییدشده؟
2. از پوشه‌ی `spaces/cellgemma-ray/` یک Space با سخت‌افزار **ZeroGPU** بساز (حداکثر ۲ Space رایگان).
3. URL را بده؛ توکن را فقط در GitHub Secrets / تنظیمات محلی بگذار (`HF_TOKEN`)، نه در گیت.
4. اجرا:

```bash
export HF_TOKEN=…
export CELLGEMMA_SPACE=https://huggingface.co/spaces/<user>/cellgemma-ray
python3 tools/call_cellgemma_space.py
```

5. خروجی JSON (به‌ویژه `client_wall_sec` و `response.wall_sec`) را اینجا یا در جلسه‌ی بعد بچسبان تا Q-01 از نظر زمان بسته شود.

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
