<div dir="rtl">

# روز آرام و تلاش دوباره (P6-6)

## نقش

اگر Contact درونی (CellGemma / GPU) ممکن نباشد، روز متوقف نمی‌شود: یک تلاش دوباره، بعد **روز آرام** — بدون `GeneShift` درونی؛ رشته‌ی بیرونی و `self` ادامه می‌دهند. دلیل در بایگان ثبت می‌شود تا ناظر بعداً توضیح دهد.

## مسیر

```
canSpend? ──no──► quiet(quota)
    │
   yes
    │
 engine.respond ──ok──► GeneShift
    │
  fail
    │
 retryable و تلاش باقی؟ ──yes──► دوباره
    │
   no
    │
 quiet(config|timeout|space_error|quota)
```

Kaggle همچنان معوق است؛ مسیر: HF → retry → روز آرام.

## ماژول‌ها

| | |
| --- | --- |
| بودجه + تماس | `respondWithBudget` (`retries` پیش‌فرض ۱) |
| گره تعامل | `createInteractionNode` در `src/nest/nodes.ts` |
| رخداد | `quiet_day` در JSONL بایگان |
| اجبار تست/Actions | `RAY_FORCE_QUIET=1\|quota\|space_error\|config\|timeout` |

## فرمان نمونه

```bash
RAY_FORCE_QUIET=quota npm run day -- --beats 2 --archive-dir tmp/quiet
# در events.jsonl: kind=quiet_day، بدون gene_shift
```

## قبول تست

- موتور خطادار retryable → دو attempt، بعد quiet، ژن‌ها عوض نمی‌شوند
- `forceQuiet` → quiet_day در آرشیو، age بدن جلو می‌رود

</div>
