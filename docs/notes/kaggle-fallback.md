<div dir="rtl">

# جایگزین Kaggle برای CellGemma (P4-5) — وضعیت

تاریخ: ۲۰۲۶-۱۲-۰۷ · **هنوز کامل نیست:** سه بار secrets؛ هر سه بار **401**. اثر انگشت key ثابت ماند (طول ۳۷، با `_`، غیرhex) → احتمالاً مقدار هنوز همان توکن نامعتبر است یا فیلد اشتباه.

## چرا

ZeroGPU حدود ۵ دقیقه GPU در روز دارد. اگر Space در دسترس نبود: تلاش دوباره → **Kaggle** → «روز آرام» (**P4-7**).

## آنچه در ریپو است

| مسیر | نقش |
| --- | --- |
| `kaggle/ray-cellgemma-fallback/ray_cellgemma_fallback.py` | کرنل CPU stub (+ GPU اختیاری) |
| `kaggle/ray-cellgemma-fallback/kernel-metadata.json` | متادیتا |
| `tools/push_kaggle_kernel.py` | push با `KaggleApi` از env |

## تلاش Agent

| چک | نتیجه |
| --- | --- |
| Secrets (بار اول و دوم) | **set** — مقدار چاپ نشد |
| `kernels_list` / push | هر دو بار **HTTP 401** |
| شکل key (بدون افشای مقدار) | طول ۳۷؛ نه hex خالص؛ کاراکتر غیرحرف‌عددی دارد → احتمالاً فیلد غلط کپی شده یا توکن کامل نیست |

کaggle.json معمولاً شبیه این است (مثال ساختگی):

```json
{"username":"yourname","key":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"}
```

فقط همان دو رشته را جداگانه در Secrets بگذار. اگر اکانت تازه است، گاهی باید تلفن/ایمیل Kaggle تأیید شود و یک‌بار با سایت لاگین کنی.

## کار کاوه (دوباره)

1. برو [Kaggle Settings → API](https://www.kaggle.com/settings) → **Create New Token** (فایل `kaggle.json` دانلود می‌شود).
2. از داخل JSON فقط:
   - `username` → Secret با نام دقیق `KAGGLE_USERNAME`
   - `key` → Secret با نام دقیق `KAGGLE_KEY`  
   نه کل فایل، نه فاصلهٔ اضافه.
3. Save → **Agent جدید** (یا بگو انجام شد).
4. Agent دوباره می‌زند: `python3 tools/push_kaggle_kernel.py`

وقتی status کرنل بدون 401 بیاید، لینک/`Complete` را اینجا می‌نویسیم و **P4-5 تیک** می‌خورد.

## ارتباط با روز آرام (P4-7)

ZeroGPU OK → کلاینت TS (P4-4) · سهمیه/قطع → Kaggle · شکست هر دو → روز آرام.

## مسدودکننده

**Q-09:** credentials تزریق شده‌اند ولی API هنوز 401 می‌دهد — توکن را دوباره بساز و در Secrets جایگزین کن.

</div>
