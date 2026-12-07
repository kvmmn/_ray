<div dir="rtl">

# قالب صفحه‌ی دفترچه (P7-3)

نسخه‌ی قفل‌شده: **`p7-3`** · رندر: `src/agents/observer/page.ts` · ثابت‌ها: `template.ts`.

هر روز دو پرونده در `life/journal/` (یا `--out-dir`):

| پرونده | نقش |
| --- | --- |
| `YYYY-MM-DD.md` | صفحه‌ی روایی ناظر (انسان‌خوان) |
| `YYYY-MM-DD.tech.md` | دفترچه‌ی فنی روز (جدول اعداد + پیوند به gates/notify/فریم) |

## صفحه‌ی روایی — بخش‌های الزامی (به ترتیب)

1. **عنوان:** `# دفترچه — YYYY-MM-DD`
2. **متا:** نویسنده، مدل، زمان نوشته، `قالب: p7-3`
3. **`## خلاصه`** — یک روایت کوتاه از مدل (یا mock)
4. **`## اعداد (منبع رخداد)`** — کلیدهای ثابت factcheck:
   - `eventCount`, `heartbeats`, `contacts`, `geneShifts`, `deaths`, `quietDays`, `mediums`
5. **`## شمارش kind`** — `- \`kind\`: n`
6. **`## برجستگی‌ها`** — بولت‌های خلاصه‌شده از رخدادها
7. **`## یادداشت کاوه`** — بلوک‌های تگ‌دار کاوه؛ ابزار: [`kawe-notes.md`](kawe-notes.md) / `npm run kawe-note`
8. **پاورقی** — اشاره به نسخه و `journal-factcheck`

تغییر عنوان بخش‌ها یا نام کلیدهای اعداد بدون به‌روز کردن factcheck و این سند ممنوع است.

## دفترچه‌ی فنی

`## خلاصه‌ی کمی` (جدول)، `## kind`، `## پیوندهای روز` (narrative / gates / notify / still / video)، `## برجستگی‌های خام`.

حقیقت اعداد همان `DayBrief` است؛ فنی فقط نمای مانیتورینگ است.

## نمونه اسکلت روایی

```markdown
# دفترچه — 2026-12-07

نویسنده: ناظر (ایجنت)
مدل: `mock-observer` · نوشته‌شده: … · قالب: `p7-3`

## خلاصه

…

## اعداد (منبع رخداد)

- eventCount: …
- heartbeats: …
- contacts: …
- geneShifts: …
- deaths: …
- quietDays: …
- mediums: …

## شمارش kind

- `heartbeat`: …

## برجستگی‌ها

- …

## یادداشت کاوه

_(خالی — …)_

---

_قالب دفترچه `p7-3` · اعداد با `journal-factcheck` سنجیده می‌شوند._
```

## پیوندها

- ناظر: [`observer.md`](observer.md)
- واقعیت اعداد: [`journal-factcheck.md`](journal-factcheck.md)

</div>
