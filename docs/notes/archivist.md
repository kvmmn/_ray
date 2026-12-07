<div dir="rtl">

# بایگان (P5-6)

## نقش

ثبت append-only رخدادهای زندگی ری در JSONL + فهرست فشرده‌ی تبار (`lineage.json`). بدون توکن، بدون payload مدل.

## مسیرها

| | |
| --- | --- |
| کد | `src/archive/` |
| رویدادها | `events.jsonl` |
| تبار | `lineage.json` |
| قلاب | `runHeartbeat(seed, { archivist })` |

## انواع رخداد

`heartbeat` · `turn_enter` · `turn_leave` · `contact` · `gene_shift` · `death`

از اختلاف قبل/بعد یک ضربان ساخته می‌شوند (`eventsFromHeartbeatDiff`).

```bash
npm test -- src/archive/archivist.test.ts
```

</div>
