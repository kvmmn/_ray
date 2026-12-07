<div dir="rtl">

# نگهبان مرگ (P5-5)

## نقش

اگر `vitality <= 0` یا `coherence <= 0`، مرگ تشخیص داده می‌شود، شمارنده‌ی `deaths` یکی بالا می‌رود، و حالت به **چک‌پوینت پیش از ورود به Medium** برمی‌گردد. ری محتوای مرگ را فراموش می‌کند؛ بایگان بعداً (P5-6) ثبت می‌کند.

## زنجیره

`… → self → death_keeper → END`

## ورود و اسنپ‌شات

وقتی `orchestrator` Turn تازه‌ای باز می‌کند، یک کپی از `LifeState` (با `turn: null`) در `MemoryEntryCheckpointStore` ذخیره می‌شود و شناسه‌اش روی `Turn.checkpointId` می‌نشیند.

## سیاست

| وضعیت | رفتار |
| --- | --- |
| زنده | هیچ |
| مرگ + اسنپ‌شات موجود | برگرداندن body/genome/queue از اسنپ‌شات؛ `turn = null`؛ `deaths++` |
| مرگ بدون اسنپ‌شات | **soft revive**: vitality/coherence از `birthBody()`؛ `turn = null`؛ `deaths++` (ژنوم دست نمی‌خورد) |

Time travel کامل LangGraph روی thread بعداً می‌تواند همین شناسه را به `getStateHistory` وصل کند؛ برای P5-5 اسنپ‌شات ورود کافی و تست‌پذیر است.

```bash
npm test -- src/nest/death-keeper.test.ts
```

</div>
