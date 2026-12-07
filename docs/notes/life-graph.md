<div dir="rtl">

# گراف زندگی (P5-1 / P5-2)

## چه ساخته شد

| | |
| --- | --- |
| وابستگی | `@langchain/langgraph` + `@langchain/core` + `@langchain/langgraph-checkpoint-sqlite` |
| پوشه | `src/nest/` |
| حالت | `LifeState` / `Turn` مطابق قرارداد §۲٫۱ |
| گراف | `START → nest (identity) → END` |
| اسنپ‌شات JSON | `serializeLifeState` / `parseLifeState` (کمک‌ی P5-1) |
| چک‌پوینت | SQLite فایل — ببین [`checkpointer.md`](checkpointer.md) |

## اجرا

```bash
npm test -- src/nest/graph.test.ts src/nest/checkpointer.test.ts
```

`runEmptyLifeGraph(seed, { checkpointer, threadId })` گراف را با پایداری دیسک اجرا می‌کند؛ `loadLifeThread` همان thread را بعد از باز کردن دوباره‌ی DB می‌خواند.

## بعد

- **P5-3:** گره‌های ضربان با موتور mock
- **P5-4:** راهبر نوبت / تازگی / صف

</div>
