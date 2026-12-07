<div dir="rtl">

# شبیه‌سازی ۳۰ روز (P5-8)

## نقش

اثبات پایداری حلقه‌ی زندگی روی افق طولانی‌تر با mock: بدون GPU، بدون شبکه.

## فرمان / API

```ts
import { runSimulation } from "../src/nest/sim";

const result = await runSimulation({
  days: 30,
  beatsPerDay: 2,
  archiveDir: "/tmp/ray-sim",
  forceDeathOnDay: 8, // پیش‌فرض
});
```

هسته: `src/nest/sim.ts`. تست: `src/nest/sim.test.ts`.

## پیش‌فرض

| | |
| --- | --- |
| روزها | ۳۰ |
| ضربان در روز | ۲ (برای CI کوتاه) |
| صف | `crimson-reef`, `pale-shelf` |
| مرگ اجباری | روز ۸، ضربان ۱ |

## مرگ اجباری (فیکسچر)

داخل ضربان عادی، `self`/`breath` می‌تواند سرزندگی را از صفر کمی بالا ببرد قبل از `death_keeper`. برای همین شبیه‌ساز در روز هدف، `applyDeathKeeper` را مستقیم صدا می‌زند (vitality=۰) و رخداد را در بایگان ثبت می‌کند — نه این‌که فقط vitality را صفر کند و به `runHeartbeat` بسپارد.

## قبول تست

- بدون throw
- `deaths >= 1` و دست‌کم یک رخداد `death` در JSONL
- فاصله‌ی ژنوم ترکیبی نسبت به روز ۰ بالای آستانه‌ی کوچک (`> 0.01` در قله)
- تعداد رخدادهای `heartbeat` برابر کل ضربان‌ها

</div>
