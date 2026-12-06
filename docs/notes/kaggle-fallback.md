<div dir="rtl">

# جایگزین Kaggle برای CellGemma (P4-5) — وضعیت

تاریخ: ۲۰۲۶-۱۲-۰۷ · **هنوز کامل نیست:** یک `kaggle kernels push` واقعی ثبت نشده (بدون `KAGGLE_USERNAME` / `KAGGLE_KEY` در این Agent).

## چرا

ZeroGPU حدود ۵ دقیقه GPU در روز دارد و با `duration` زود پر می‌شود. معماری می‌گوید اگر Space در دسترس نبود: یک‌بار تلاش دوباره → **Kaggle** → بعد «روز آرام» (**P4-7**).

## آنچه در ریپو است

| مسیر | نقش |
| --- | --- |
| `kaggle/ray-cellgemma-fallback/ray_cellgemma_fallback.py` | کرنل: پیش‌فرض **CPU stub** با خروجی `+/-GENE`؛ اختیاری GPU با `RAY_KAGGLE_LOAD_CELLGEMMA=1` |
| `kaggle/ray-cellgemma-fallback/kernel-metadata.json` | متادیتای Kaggle (id با username جایگزین می‌شود) |
| `tools/push_kaggle_kernel.py` | نوشتن موقت `~/.kaggle/kaggle.json` از env و `kaggle kernels push` |

خروجی کرنل در `/kaggle/working/`: `cellgemma_output.txt` + `run_meta.json` (مسیر اجرا، بدون راز).

## اسرار (هرگز در گیت / چت)

| نام | کجا |
| --- | --- |
| `KAGGLE_USERNAME` | Cursor Runtime secrets + بعداً GitHub Secrets |
| `KAGGLE_KEY` | همان |

ساخت توکن: [Kaggle Account → Create New API Token](https://www.kaggle.com/settings) → فایل `kaggle.json`؛ فقط مقادیر را در Secrets بگذار.

## کار کاوه

1. توکن Kaggle بساز و در Runtime secrets همین محیط Cloud Agent ذخیره کن.
2. Agent جدید بزن (یا همین‌جا بگو «انجام شد»).
3. Agent اجرا می‌کند:

```bash
pip install kaggle
python3 tools/push_kaggle_kernel.py
# وضعیت:
# kaggle kernels status <user>/ray-cellgemma-fallback
```

4. لینک کرنل یا خروجی status (بدون کلید) را در همین سند بچسبان → بعد **P4-5 تیک** می‌خورد.

## ارتباط با روز آرام (P4-7)

| وضعیت | رفتار برنامه‌ریزی‌شده |
| --- | --- |
| ZeroGPU OK | `createCellGemmaEngine` (P4-4) |
| ZeroGPU down / سهمیه تمام | تلاش Kaggle (این مسیر) |
| Kaggle هم شکست | روز آرام: فقط رشته‌ی بیرونی؛ ناظر دلیل را می‌نویسد |

## مسدودکننده

**Q-09:** این Agent فعلاً `KAGGLE_USERNAME` / `KAGGLE_KEY` ندارد → push واقعی انجام نشد → P4-5 بدون تیک.

</div>
