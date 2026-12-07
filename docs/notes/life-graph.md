<div dir="rtl">

# گراف زندگی خالی (P5-1)

## چه ساخته شد

| | |
| --- | --- |
| وابستگی | `@langchain/langgraph` + `@langchain/core` |
| پوشه | `src/nest/` |
| حالت | `LifeState` / `Turn` مطابق قرارداد §۲٫۱ |
| گراف | `START → nest (identity) → END` |
| ذخیره | JSON اسنپ‌شات (`serializeLifeState` / `parseLifeState`) — نه SQLite |

## اجرا

```bash
npm test -- src/nest/graph.test.ts
```

`runEmptyLifeGraph(seed)` یک بار گراف را `invoke` می‌کند و همان `LifeState` را برمی‌گرداند. برای پایداری موقت، خروجی را با `serializeLifeState` روی فایل می‌نویسیم.

## بعد

- **P5-2:** checkpointer فایل SQLite و بازیابی از هر گره
- **P5-3:** گره‌های واقعی (هماهنگ‌کننده، راهبر نوبت، …)

</div>
