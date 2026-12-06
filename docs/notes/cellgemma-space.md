<div dir="rtl">

# Space صفر‌جی‌پی‌یو برای CellGemma (P4-3) — وضعیت فعلی

تاریخ: ۲۰۲۶-۱۲-۰۶ · **هنوز کامل نیست:** زمان واقعی generate روی Space اندازه‌گیری نشده.

## URL شناخته‌شدهٔ Space (کاوه)

| فیلد | مقدار |
| --- | --- |
| Space id | `kvmmn/CELLGEMMA_SPACE` |
| URL | https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE |
| Clone | `git clone https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE` |

کاوه این آدرس را اعلام کرد. منبع اپ همچنان در ریپو: `spaces/cellgemma-ray/`.

## آنچه در ریپو آماده است

| مسیر | نقش |
| --- | --- |
| `spaces/cellgemma-ray/app.py` | Gradio + `@spaces.GPU(duration=180)`؛ بار `google/cellgemma-e4b`؛ `respond` → JSON با `text` و `wall_sec` |
| `spaces/cellgemma-ray/requirements.txt` | torch / transformers / gradio / spaces |
| `spaces/cellgemma-ray/README.md` | راهنمای Deploy روی HF (YAML Space) |
| `tools/call_cellgemma_space.py` | یک تماس از ماشین محلی با `CELLGEMMA_SPACE` + `HF_TOKEN` |

Stage 1 فقط (`+/-GENE`). ExpressionDecoder نیست (P4-6).

## پروب این Agent (۲۰۲۶-۱۲-۰۶)

| چک | نتیجه |
| --- | --- |
| `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN` در env | **unset** (مقدار چاپ نشد؛ فقط حضور) |
| `CELLGEMMA_SPACE` در Cursor Secrets | unset؛ برای همین نشست دستی set شد به URL بالا |
| HTTP صفحهٔ Space بدون توکن | **401** |
| `huggingface_hub.space_info("kvmmn/CELLGEMMA_SPACE")` | **401** / RepositoryNotFound (معمولاً یعنی خصوصی یا نیاز به توکن) |
| هاست Gradio عمومی `*.hf.space` | 404 بدون توکن |
| `git clone` بدون توکن | ناموفق (prompt غیرفعال) |
| cold/warm `call_cellgemma_space.py` | **اجرا نشد** — بدون `HF_TOKEN` |

نتیجه: Space وجود دارد و URL معلوم است، ولی از این Cloud Agent بدون توکن قابل خواندن/صدا زدن نیست (احتمالاً private). هیچ `wall_sec` جعلی نوشته نمی‌شود.

## چرا P4-3 هنوز بدون تیک است

1. `HF_TOKEN` باید در **Runtime secrets همین محیط Cursor** تزریق شود (نه فقط GitHub / Vercel / HF Space secrets).
2. Agent فعلی توکن تازه‌اضافه‌شده را نمی‌بیند → کاوه باید Secret را Save کند و یک **Agent جدید** روی `_ray` شروع کند.
3. آن Agent با `CELLGEMMA_SPACE=https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE` (یا id `kvmmn/CELLGEMMA_SPACE`) cold سپس warm را اجرا می‌کند و اعداد را اینجا می‌نویسد.

چیدمان اسرار: [`secrets-layout.md`](secrets-layout.md).

## کار کاوه (باقی‌مانده)

1. **Q-02:** حساب HF ≥ ۳۰ روز + ایمیل تأییدشده؟
2. در داشبورد Cursor → Runtime secrets همین محیط: نام دقیق `HF_TOKEN` را بگذار (هرگز در چت).
3. اختیاری ولی مفید: `CELLGEMMA_SPACE` = `https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE`.
4. Agent **جدید** شروع کن (این run env قدیمی را نگه می‌دارد).
5. Agent بعدی: `python3 tools/call_cellgemma_space.py` (cold + warm) و پر کردن جدول زمان‌ها.

## جدول زمان‌ها (خالی تا تماس موفق)

| اجرا | `wall_sec` | یادداشت |
| --- | --- | --- |
| cold | — | منتظر توکن + تماس |
| warm | — | منتظر توکن + تماس |
| برآورد GPU-sec | — | از خروجی Space / لاگ |
| تماس امن / روز (≤۵ دقیقه) | — | بعد از اندازه‌گیری |

## بودجهٔ روزانه (برآورد تا قبل از اندازه‌گیری)

| فرض | نتیجه |
| --- | --- |
| سهمیه رایگان | ۵ دقیقه GPU / روز |
| `duration=180` در decorator | سقف رزرو هر تماس؛ مصرف واقعی معمولاً کمتر است اگر generate زود تمام شود |
| هدف ری | چند تماس کم در هر روز (نه ده‌ها) |

## پیوندها

- Space: [kvmmn/CELLGEMMA_SPACE](https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE)
- کارت مدل: [google/cellgemma-e4b](https://huggingface.co/google/cellgemma-e4b)
- ZeroGPU: [Spaces ZeroGPU docs](https://huggingface.co/docs/hub/spaces-zerogpu)
- پروب محلی: `docs/notes/cellgemma-load.md` (P4-2)

</div>
