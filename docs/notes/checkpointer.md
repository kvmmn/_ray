<div dir="rtl">

# چک‌پوینت SQLite (P5-2)

## نقش

هر اجرای گراف زندگی با `thread_id` بعد از گره روی فایل SQLite ذخیره می‌شود تا بیدار شدن روز بعد / برگشت بعد از مرگ از همان نقطه ممکن باشد.

## ماژول‌ها

| | |
| --- | --- |
| پکیج | `@langchain/langgraph-checkpoint-sqlite` (`SqliteSaver` + `better-sqlite3`) |
| باز کردن | `openLifeCheckpointer(dbPath)` در `src/nest/checkpointer.ts` |
| کامپایل | `createLifeGraph({ checkpointer })` |
| خواندن | `loadLifeThread(checkpointer, threadId)` + `hydrateLifeState` |
| مسیر روی شاخه‌ی `life` | `state/life-checkpoints.sqlite` (`LIFE_CHECKPOINT_RELPATH`) — اسکفولد در **P6-1**؛ نوشتن واقعی از Actions در P6-2+ |

تست‌ها از مسیر موقت استفاده می‌کنند، نه از شاخه‌ی `life`. جزئیات شاخه: [`life-branch.md`](life-branch.md).

## هیدرات

چک‌پوینت SQLite آرایه‌ی `Float32Array` ژنوم را به شیء `{0:…}` تبدیل می‌کند. `hydrateLifeState` دوباره `Float32Array` / `Uint8Array` می‌سازد تا قرارداد §۲٫۱ بماند.

## نمونه

```ts
const cp = openLifeCheckpointer("/tmp/ray-life.sqlite");
await runEmptyLifeGraph(seed, { checkpointer: cp, threadId: "ray-main" });
const again = await loadLifeThread(openLifeCheckpointer("/tmp/ray-life.sqlite"), "ray-main");
```

</div>
