<div dir="rtl">

# واژگان ژن CellGemma (P2-2)

## منبع

- کارت مدل: [google/cellgemma-e4b](https://huggingface.co/google/cellgemma-e4b) و [Gemma docs](https://gemma.ai/models/cellgemma/model-card/)
- استخراج از `tokenizer.json` → `added_tokens` با الگوی HGNCی `^[A-Z][A-Z0-9-]*$`
- شمار گزارش‌شده در کارت مدل حدود ۱۹٬۸۸۱؛ شمار استخراج‌شده در `vocab.meta.json`

## فایل‌ها

| فایل | نقش |
| --- | --- |
| `src/genome/vocab.genes.txt` | یک ژن در هر خط (مرتب‌شده‌ی tokenizer) |
| `src/genome/vocab.meta.json` | منبع، لینک کارت مدل، شمارها |
| `src/genome/vocab.ts` | بارگذاری، `isKnownGene`، `unknownGenes` |

## قواعد

- نمادها حروف بزرگ HGNC هستند؛ `tp53` شناخته نمی‌شود، `TP53` شناخته می‌شود.
- ژن بیرون از این فهرست برای CellGemma ناشناخته است و نباید در جمله‌ی سلولی آغازین بیاید (P2-3).

</div>
