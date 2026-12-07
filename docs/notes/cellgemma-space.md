<div dir="rtl">

# Space صفر‌جی‌پی‌یو برای CellGemma (P4-3) — زمان‌سنجی

تاریخ: ۲۰۲۶-۱۲-۰۶ · **تمام:** cold/warm با `HF_TOKEN` اندازه‌گیری شد.

## Space

| فیلد | مقدار |
| --- | --- |
| Space id | `kvmmn/CELLGEMMA_SPACE` |
| URL | https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE |
| سخت‌افزار | ZeroGPU (`zero-a10g`) |
| SDK | Gradio · خصوصی |
| دامنه | `kvmmn-cellgemma-space.hf.space` |
| منبع اپ | `spaces/cellgemma-ray/` (در ریپو) |

کاوه Space خالی ساخته بود (فقط README → `NO_APP_FILE`). با `HF_TOKEN` همین Agent فایل‌های `app.py` + `requirements.txt` + README را از اسکفولد ریپو آپلود کرد؛ runtime به `RUNNING` رسید.

## تماس از Agent (۲۰۲۶-۱۲-۰۶)

| چک | نتیجه |
| --- | --- |
| `HF_TOKEN` در Runtime secrets | **set** (مقدار چاپ نشد) |
| `HUGGING_FACE_HUB_TOKEN` | unset |
| `CELLGEMMA_SPACE` در secrets | unset؛ در نشست export شد به URL بالا |
| `space_info` با توکن | OK · private · Gradio |
| cold `call_cellgemma_space.py` | موفق |
| warm `call_cellgemma_space.py` | موفق |
| تماس سوم همان روز | **رد سهمیه** ZeroGPU (پایین) |

## جدول زمان‌ها (واقعی)

ورودی: ۱۹۰ ژن از `src/genome/initial-inner.genes.txt`، `max_new_tokens=256`، perturbation پروکسی هنری `tectonic_edge`.

| اجرا | `wall_sec` (داخل Space) | `client_wall_sec` | یادداشت |
| --- | --- | --- | --- |
| cold | **۱۴٫۹۴** | ۱۷٫۶۰ | پس از build/`APP_STARTING`؛ مدل در ماژول لود شده بود |
| warm | **۱۳٫۲۱** | ۱۸٫۰۵ | تماس دوم بلافاصله بعد از cold |
| برآورد GPU-sec واقعی | ≈۱۴–۱۵ در هر تماس | — | نزدیک `wall_sec` |
| تماس امن / روز | ببین بودجه زیر | — | سهمیه با `duration=` حساب می‌شود نه فقط wall |

نمونهٔ خروجی Stage-1: رشتهٔ رتبه‌بندی‌شده‌ی `+/-GENE` (ExpressionDecoder نیست — P4-6).

## بودجهٔ روزانه (مهم)

| فرض | نتیجه |
| --- | --- |
| سهمیه رایگان | ۵ دقیقه GPU / روز |
| `wall_sec` واقعی | ~۱۵ ثانیه |
| رزرو اولیه `@spaces.GPU(duration=180)` | بعد از دو تماس موفق، تماس سوم: *exceeded free ZeroGPU quota (270s requested vs. 267s left)* |
| درس | **سهمیه روزانه با عدد `duration` رزرو می‌شود**، نه فقط زمان generate |
| اصلاح | `GPU_DURATION_SEC` در اسکفولد/Space به **۶۰** کاهش یافت (حاشیه روی ~۱۵s) → حدود **۵ Contact/روز** زیر ۵ دقیقه |
| هدف ری | چند Contact کم در هر روز — با `duration=60` قابل قبول است |

**Q-01:** بله برای چند Contact روزانه، به‌شرطی که `duration` نزدیک wall واقعی بماند (~۶۰ نه ۱۸۰). با ۱۸۰ تقریباً ۱–۲ تماس در روز تمام می‌شود.

## کلاینت TypeScript (P4-4)

| | |
| --- | --- |
| ماژول | `src/engines/cellgemma.ts` → `createCellGemmaEngine()` |
| قرارداد | `InteractionEngine` (`respond` → `Promise<GeneShift[]>`) |
| پروتکل | Gradio 5 HTTP: `POST /gradio_api/call/respond` سپس SSE poll |
| میزبان | `https://kvmmn-cellgemma-space.hf.space` از id/URL |
| env | `HF_TOKEN` (یا `HUGGING_FACE_HUB_TOKEN`)، اختیاری `CELLGEMMA_SPACE` |
| timeout پیش‌فرض | ۱۸۰ ثانیه / تلاش |
| retry | ۲ بار اضافه‌تر روی ۵xx / شبکه / timeout؛ backoff دوبرابر |
| پارس | **P4-6:** `parseGeneShifts` / `applyGeneShiftsToInner` در `src/engines/gene-shifts.ts` (واژگان + رتبه) |

```bash
# واحد با mock fetch (همیشه)
npm test -- src/engines/cellgemma.test.ts
# زنده وقتی توکن در env است:
# CELLGEMMA_SPACE=https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE npm test -- src/engines/cellgemma.test.ts
```

اسکریپت پایتون زمان‌سنجی: `tools/call_cellgemma_space.py` (هنوز برای اندازه‌گیری دستی).

## پیوندها

- Space: [kvmmn/CELLGEMMA_SPACE](https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE)
- کارت مدل: [google/cellgemma-e4b](https://huggingface.co/google/cellgemma-e4b)
- ZeroGPU: [Spaces ZeroGPU docs](https://huggingface.co/docs/hub/spaces-zerogpu)
- پروب محلی بار مدل: `docs/notes/cellgemma-load.md` (P4-2)
- اسرار: [`secrets-layout.md`](secrets-layout.md)

</div>
