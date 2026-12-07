<div dir="rtl">

# روز محلی با mock (P5-7)

## فرمان

```bash
npm run day
npm run day -- --beats 6 --archive-dir tmp/day
npm run day -- --checkpoint tmp/day/life.sqlite
```

بدون GPU و شبکه. هسته: `runDay` در `src/nest/day.ts`؛ CLI: `scripts/day.mjs` (Vite SSR مثل snapshot).

## پیش‌فرض

| | |
| --- | --- |
| ضربان‌ها | ۶ (`DEFAULT_DAY_BEATS`) |
| صف | `crimson-reef`, `pale-shelf` |
| آرشیو | `tmp/day/events.jsonl` + `lineage.json` |

خروجی یک خط: `day ok beats=… deaths=… events=… medium=… langfuse=on|off contacts=… quiet=… gpuSec=… wallMs=…`.

ردگیری Langfuse وقتی `LANGFUSE_*` تنظیم باشد: [`langfuse.md`](langfuse.md) (P9-1 + متریک GPU P9-2).

</div>
