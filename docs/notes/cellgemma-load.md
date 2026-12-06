<div dir="rtl">

# آزمایش بار CellGemma (P4-2)

تاریخ اندازه‌گیری: ۲۰۲۶-۱۲-۰۶ (UTC) · محیط: Cloud Agent بدون GPU · مدل: [`google/cellgemma-e4b`](https://huggingface.co/google/cellgemma-e4b)

## خلاصهٔ حکم (Q-01)

| پرسش | حکم این آزمایش |
| --- | --- |
| آیا وزن‌ها روی ZeroGPU (۴۸ گیگ) جا می‌شوند؟ | **بله، بدون کوانتیزه.** سه شارد ≈ ۱۵٫۶۱ گیگابایت؛ bf16 روی ۴۸ گیگ با حاشیهٔ KV معقول است. |
| آیا یک پیش‌بینی واقعی اینجا اندازه‌گیری شد؟ | **خیر.** این VM نه CUDA دارد، نه `torch`، نه `HF_TOKEN`؛ بار کامل وزن‌ها عمداً انجام نشد (۱۵٫۶۱ گیگ ≈ RAM مهمان). |
| بودجهٔ ۵ دقیقه/روز کافی است؟ | **هنوز باز برای زمان wall-clock.** حافظه سبز است؛ زمان load + یک generate باید در **P4-3** روی Space اندازه‌گیری شود. |

وضعیت Q-01 در `DEVELOPMENT.md`: **نیمه‌پاسخ** (حافظه/کوانتیزه)، زمان پاسخ → P4-3.

## کارت مدل (آنچه خواندیم)

- معماری Gemma 4 E4B؛ ۸B با embedding / ۴٫۵B مؤثر؛ ۴۲ لایه؛ vocab ≈ ۲۸۲K (شامل ~۲۰K ژن HGNC).
- غیرمکالمه‌ای؛ خروجی رتبهٔ DEG باقی‌مانده: `+GENE` / `-GENE`.
- قالب ثابت: preamble → توضیح perturbation → `Source:` → `Mean Global prediction:` → `Target:` داخل turnهای Gemma 4.
- مجوز Apache 2.0؛ **gated نیست** (دانلود عمومی بدون پذیرش جداگانه).
- مسیر توصیه‌شدهٔ کارت: `transformers` + `torch` + `device_map="auto"` + `bfloat16`.

## مسیرهای امتحان‌شده

| مسیر | نتیجه |
| --- | --- |
| `HfApi.model_info(..., files_metadata=True)` | موفق؛ وزن‌ها ۱۵٫۶۱ گیگ در ۳ شارد |
| دانلود/بار `tokenizer.json` (~۴۰٫۶ مگ) | موفق |
| `AutoTokenizer` + tokenize یک پرامپت هنری | موفق |
| Inference Router بدون توکن | `401 Unauthorized` |
| `api-inference.huggingface.co` | DNS این محیط resolve نشد |
| `AutoModelForCausalLM` / CUDA | مسدود: بدون `torch`، بدون GPU، وزن ≈ RAM |

اسکریپت تکرارپذیر (بدون راز در گیت): `tools/cellgemma_probe.py`.

```bash
pip install -U huggingface_hub transformers tokenizers   # اختیاری؛ torch لازم نیست برای حالت پیش‌فرض
python3 tools/cellgemma_probe.py --json
# بار کامل فقط با GPU/رم کافی:
# CELLGEMMA_LOAD=1 HF_TOKEN=… python3 tools/cellgemma_probe.py --json
```

## اندازه‌های این اجرا

| سنجه | مقدار |
| --- | --- |
| `model_info` | ≈ ۰٫۲ ثانیه |
| دانلود tokenizer (کش‌شده) | ≈ ۰٫۰۲ ثانیه (اولین بار ≈ ۰٫۵ ثانیه) |
| بار tokenizer | ≈ ۲٫۲ ثانیه |
| tokenize پرامپت | ≈ ۰٫۰۰۱ ثانیه |
| RSS پس از tokenizer | ≈ ۵۱۲ مگابایت |
| تعداد ژن `Source` | ۱۹۰ (جمله‌ی آغازین ری) |
| تعداد توکن پرامپت بسته‌بندی‌شده | ۸۶۴ |
| نمونه‌ی توکن ژن | `VIM`→۲۸۰۷۶۷، `COL1A1`→۲۷۶۷۴۲ (تک‌توکن، نه UNK) |

### پرامپت آزمایشی (پروکسی هنری)

نام perturbation: `tectonic_edge` با کلاس `artistic_signal_proxy` و شدت ۰٫۷۶ — برچسب glossary-safe برای سیگنال Medium، **نه** ادعای دارویی. برای ارزیابی علمی کارت مدل از نام دارو/CRISPR کارت استفاده شود؛ برای ری نگاشت هنری در P4-3/P4-6 مستند می‌شود.

`Mean Global prediction:` در این پروب برابر `Source` گذاشته شد (جایگزین موقت؛ در مسیر واقعی از `decoders/<dataset>/mean_delta_global.json` می‌آید).

## استنتاج برای ZeroGPU

1. **کوانتیزه برای جا شدن لازم نیست** (۱۵٫۶۱ گیگ ≪ ۴۸ گیگ). اگر load یا cold-start کند بود، int4 فقط برای سرعت/سهمیه است نه ظرفیت.
2. هر تماس روزانه باید load را amortize کند (Space گرم، یا چند generate پشت‌سرهم در یک جلسه‌ی GPU).
3. خروجی Stage 1 (`+/-GENE`) برای قرارداد `GeneShift` کافی است؛ ExpressionDecoder اختیاری است و می‌تواند در P4-6 عقب بیفتد.
4. بدون `HF_TOKEN` نمی‌توان از Router اندازه‌گیری کرد؛ توکن فقط در Secrets.

## باز برای P4-3

- ساخت Space با ZeroGPU و تابع `respond(genome_genes, perturbation) -> ranked +/- genes`.
- اندازه‌گیری: cold load، warm generate، ثانیه‌ی GPU مصرفی per request.
- نگاشت سیگنال‌های Medium به متن perturbation (هنری، مستند).
- تأیید Q-02 (سن حساب HF ≥ ۳۰ روز).

</div>
