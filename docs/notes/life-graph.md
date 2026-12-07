<div dir="rtl">

# گراف زندگی (P5-1 … P5-4)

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

## بعد

- **P5-5:** نگهبان مرگ و time travel
- **P5-6:** بایگان / JSONL

</div>
