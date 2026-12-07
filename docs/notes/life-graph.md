<div dir="rtl">

# گراف زندگی (P5-1 … P5-3)

## چه ساخته شد

| | |
| --- | --- |
| وابستگی | `@langchain/langgraph` + checkpointer SQLite |
| پوشه | `src/nest/` |
| حالت | `LifeState` / `Turn` مطابق §۲٫۱ |
| گراف خالی | `createEmptyLifeGraph` (`nest` identity) — P5-1 |
| چک‌پوینت | [`checkpointer.md`](checkpointer.md) — P5-2 |
| ضربان | [`heartbeat.md`](heartbeat.md) — P5-3 |

## بعد

- **P5-4:** راهبر نوبت / تازگی / سقف هفته / صف
- **P5-5:** نگهبان مرگ و time travel

</div>
