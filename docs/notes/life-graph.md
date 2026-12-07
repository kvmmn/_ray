<div dir="rtl">

# گراف زندگی (P5-1 … P5-7)

## چه ساخته شد

| | |
| --- | --- |
| وابستگی | `@langchain/langgraph` + checkpointer SQLite |
| پوشه | `src/nest/` |
| حالت | `LifeState` / `Turn` مطابق §۲٫۱ |
| گراف خالی | `createEmptyLifeGraph` (`nest` identity) — P5-1 |
| چک‌پوینت | [`checkpointer.md`](checkpointer.md) — P5-2 |
| ضربان | [`heartbeat.md`](heartbeat.md) — P5-3 |
| راهبر نوبت | [`turn-guide.md`](turn-guide.md) — P5-4 |
| نگهبان مرگ | [`death-keeper.md`](death-keeper.md) — P5-5 |
| بایگان | [`archivist.md`](archivist.md) — P5-6 |
| روز محلی | [`run-day.md`](run-day.md) — P5-7 |

## بعد

- **P5-8:** شبیه‌سازی ۳۰ روز
- **P6-1:** شاخه‌ی `life`

</div>
