<div dir="rtl">

# معیار ناهنجاری / تازگی (P3-3)

الهام از گزارش [NASA Technosignatures (arXiv 1812.08681)](https://arxiv.org/abs/1812.08681) و ترجمه‌ی آن در [concept/04-perception.md](../concept/04-perception.md).

## ایده‌ی عملیاتی

یک نشانه وقتی **تازه** است که:

1. در چند بُعد ادراکی از پس‌زمینه‌ی طبیعی دنیا بیرون بزند (مکان، طیف/رنگ، توان، مدولاسیون/الگو، بافت).
2. با پس‌زمینه‌ی یادگرفته‌شده‌ی همان دنیا جور نباشد (`backgroundFit` پایین).
3. رد خودِ ری نباشد (`selfInterference` نزدیک صفر).

## فرمول

```
raw   = Σ weight_d * dimension_d
score = clamp01(raw * (1 - 0.7 * backgroundFit) * (1 - selfInterference))
novel = score >= 0.45
```

وزن‌ها در `NOVELTY_DIMENSION_WEIGHTS` و آستانه در `NOVELTY_THRESHOLD` (`src/agents/novelty.ts`).

## ارتباط با پیمایشگر

تا قبل از داشتن نقشه‌ی کامل ابعاد، `noveltyFromSignalFields({ strength, novelty })` از خروجی پیمایشگر کلاسیک (P3-2) پلی می‌سازد.

</div>
