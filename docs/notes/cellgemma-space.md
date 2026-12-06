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

## چرا زمان‌سنجی انجام نشد (بازبینی پس از «انجام شد»)

Agent این محیط (۲۰۲۶-۱۲-۰۶، پس از اعلام کاوه که کارها انجام شد):

- `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN` هنوز در env این Cloud Agent **نیست** (مقادیر چاپ نمی‌شوند؛ فقط حضور چک شد).
- `CELLGEMMA_SPACE` هم نیست؛ بدون توکن، جست‌وجوی عمومی HF برای `cellgemma-ray` هم Space متعلق به کاوه را نشان نداد.
- بدون این دو، نمی‌توان Space را لیست کرد یا `tools/call_cellgemma_space.py` را برای cold/warm اجرا کرد.
- CUDA محلی هم نیست (P4-2).

بنابراین **P4-3 تیک نمی‌خورد** و هیچ `wall_sec` جعلی نوشته نمی‌شود تا: (۱) `HF_TOKEN` واقعاً در Cursor Secrets این محیط تزریق شود، (۲) Space صفر‌جی‌پی‌یو Deploy شده و URL در `CELLGEMMA_SPACE` باشد، (۳) یک `respond` موفق زمان‌دار ثبت شود.

Setup-action دوباره برای هر دو Secret ثبت شد. چیدمان: [`secrets-layout.md`](secrets-layout.md).

## کار کاوه (کوتاه)

1. **Q-02:** حساب HF ≥ ۳۰ روز + ایمیل تأییدشده؟
2. در داشبورد Cursor Secrets همین محیط، `HF_TOKEN` را ذخیره کن (نه چت). اگر قبلاً گذاشتی ولی Agent نمی‌بیند، دوباره Save / bind کن.
3. از پوشه‌ی `spaces/cellgemma-ray/` یک Space با سخت‌افزار **ZeroGPU** بساز (اگر هنوز ساخته نشده).
4. URL را در Secret با نام `CELLGEMMA_SPACE` بگذار — شکل نمونه:

```text
https://huggingface.co/spaces/<user>/cellgemma-ray
```

5. Agent بعدی اجرا می‌کند: cold سپس warm با `python3 tools/call_cellgemma_space.py` و اعداد را اینجا می‌نویسد.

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
