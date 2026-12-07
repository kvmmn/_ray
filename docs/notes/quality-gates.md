<div dir="rtl">

# دروازه‌های کیفیت روزانه (P6-5)

## نقش

قبل از انتشار تصویر/ویدیوی روز، خروجی از جدول معماری §۴ می‌گذرد. اگر رد شود، رسانهٔ publishable حذف می‌شود و فقط گزارش فنی + رخدادها/حالت روی شاخه‌ی `life` می‌ماند.

## فرمان

```bash
npm run day -- --state-out tmp/life-state.json --archive-dir tmp/day
npm run quality-gates -- \
  --state tmp/life-state.json \
  --frames-dir tmp/frames \
  --date 2026-12-07 \
  --report tmp/journal/2026-12-07.gates.json \
  --unpublish-on-fail
```

هسته: `src/nest/quality-gates.ts`؛ CLI: `scripts/quality-gates.mjs`.

## بررسی‌های سخت (fail → بدون انتشار رسانه)

| id | محتوا |
| --- | --- |
| `body.*` | اعداد بدن در بازه؛ form طول ۱۲ |
| `inner.vocab` | همه‌ی ژن‌ها در واژگان CellGemma |
| `inner.length` | طول جمله در باند mock `[1,200]` |
| `outer.gate` | برای NCA کامل ۳۲×۳۲: نه خالی نه منفجر (`evaluateOuterGate`) |
| `still.*` | وجود PNG و میانگین luma ≥ ۱۲ |
| `video.*` | وجود mp4 و طول نزدیک به هدف |

## هشدار (انتشار مجاز)

| id | محتوا |
| --- | --- |
| `outer.gate` روی stub | شکل کوچک mock — gate رد نمی‌شود |
| `genome.distance` | جهش بزرگ فقط علامت (`large`) |

دفترچه و بودجه‌ی GPU در این تسک پوشش داده نشده‌اند (P7 / بعد).

## در `life.yml`

بعد از frame/video: `quality-gates` با `--unpublish-on-fail --allow-fail`؛ گزارش در `journal/YYYY-MM-DD.gates.json`. commit همچنان state/events/journal را می‌نویسد حتی اگر رسانه حذف شده باشد.

</div>
