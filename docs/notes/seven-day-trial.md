<div dir="rtl">

# آزمایش هفت‌روزه روی crimson-reef (P10-1)

## هدف

قبل از روز ۱ رسمی، ری باید **۷ روز متوالی** روی دنیای `crimson-reef` بدون Secret زنده بماند (مسیر mock): آرشیو، حالت، دروازه‌های بدن/ژنوم.

## فرمان

```bash
npm run trial-7d -- --trial-dir tmp/trial-7d --beats 6
# سریع‌تر برای CI/لوکال:
npm run trial-7d -- --trial-dir tmp/trial-7d --beats 2
```

خروجی:

```
tmp/trial-7d/
  trial-report.json
  trial-report.md
  days/day-01/ … day-07/
    events.jsonl
    lineage.json
    life-state.json
```

کد: `src/nest/trial-7d.ts` · تست: `src/nest/trial-7d.test.ts` (۷ از ۷ در Vitest/CI).

## چه پوشش داده می‌شود

| | |
| --- | --- |
| صف دنیا | فقط `crimson-reef` |
| روز | `runDay` زنجیره‌ای با `seed` از روز قبل |
| دروازه | `runQualityGatesFromLifeState` بدون فریم (بدن + ژنوم) |
| Langfuse | خاموش (`langfuse: false`) |

رندر فریم/ویدیو و notify روی شاخه‌ی `life` همان `life.yml` است؛ این آزمایش harness لوکال/CI است نه جایگزین کرون.

## قبول

`trial-7d ok 7/7` و تست واحد بدون throw. اگر روزی fail شود، روزهای بعدی `skipped` می‌شوند و exit code ناصفر است.

## بازبینی کاوه (P10-2)

فیکسچر commitشده: [`docs/fixtures/trial-7d/`](../fixtures/trial-7d/) · چک‌لیست: [`kawe-trial-review.md`](kawe-trial-review.md).

</div>
