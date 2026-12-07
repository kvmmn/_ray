<div dir="rtl">

# راهبر نوبت (P5-4)

## نقش

تصمیم ماندن یا ترک Medium در هر ضربان، بعد از `orchestrator` و قبل از پیمایش/تعامل.

## سیاست

| شرط | نتیجه |
| --- | --- |
| `Turn.day >= 7` (`TURN_MAX_DAYS`) | ترک — سقف یک هفته |
| آخرین ۳ نمونهٔ `Turn.novelty` همه `< NOVELTY_THRESHOLD` (۰٫۴۵) | ترک — رکود تازگی (معیار P3-3) |
| وگرنه | ماندن و `day += 1` |

روی ترک: Medium فعلی از سر صف برداشته می‌شود و به **انتهای صف** می‌رود تا بعداً برگشت ممکن باشد (قلاب return-to-previous). `turn = null`؛ ضربان بعد `orchestrator` Medium بعدی را باز می‌کند.

## کد

- خالص: `src/nest/turn-guide.ts` → `decideTurnGuide` / `isNoveltyStagnant` / `appendTurnNovelty`
- گره: `turnGuideNode` در `src/nest/nodes.ts`

تا Surveyor زنده به گراف وصل شود، تست‌ها novelty را با `appendTurnNovelty` روی Turn می‌گذارند.

```bash
npm test -- src/nest/turn-guide.test.ts
```

</div>
