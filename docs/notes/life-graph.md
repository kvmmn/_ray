<div dir="rtl">

# گراف زندگی (P5-1 … P5-8)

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
| شبیه‌سازی ۳۰ روز | [`sim-30d.md`](sim-30d.md) — P5-8 |

## بعد

- **P6-1:** شاخه‌ی `life` — [`life-branch.md`](life-branch.md)
- **P6-2:** `life.yml` — [`life-yml.md`](life-yml.md)
- **P6-3:** رندر روزانه‌ی دنیا + ری — [`daily-render.md`](daily-render.md)
- **P6-4:** ویدیوی کوتاه روزانه — [`daily-video.md`](daily-video.md)
- **P6-5:** دروازه‌های کیفیت روزانه — [`quality-gates.md`](quality-gates.md)
- **P6-6:** تلاش دوباره و روز آرام — [`quiet-day.md`](quiet-day.md)
- **P6-7:** خبر روزانه به کاوه — [`notify.md`](notify.md)
- **P6-8:** زنده نگه‌داشتن زمان‌بند — [`scheduler-keepalive.md`](scheduler-keepalive.md)
- **P6-9:** ممیزی اسرار — [`secrets-audit.md`](secrets-audit.md)
- **فاز ۷:** ناظر — [`observer.md`](observer.md)؛ auto — [`auto-journal.md`](auto-journal.md)؛ واقعیت / قالب / کاوه
- **فاز ۸:** آشیانه — [`nest-vercel.md`](nest-vercel.md) (تمام)
- **فاز ۹:** مانیتورینگ — [`langfuse.md`](langfuse.md)؛ برگه‌ی هفتگی — [`weekly-sheet.md`](weekly-sheet.md)؛ واکنش کاوه — [`kawe-reaction.md`](kawe-reaction.md) (تمام)
- **فاز ۱۰:** تولد رسمی — [`seven-day-trial.md`](seven-day-trial.md)؛ بازبینی — [`kawe-trial-review.md`](kawe-trial-review.md) (P10-2…؛ تأیید کاوه باز)

</div>
