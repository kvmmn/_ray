<div dir="rtl">

# Langfuse روی گراف زندگی (P9-1)

## هدف

هر `npm run day` (و ضربان‌های گراف) وقتی کلیدها تنظیم شده باشند، یک ردگیری در [Langfuse Cloud Hobby](https://cloud.langfuse.com) می‌گذارد: گره‌های LangGraph، زمان، و بعداً هزینهٔ GPU (P9-2).

بدون کلید → هیچ شبکه‌ای زده نمی‌شود؛ CI بدون Secret سبز می‌ماند.

## Env

| نام | نقش |
| --- | --- |
| `LANGFUSE_PUBLIC_KEY` | لازم |
| `LANGFUSE_SECRET_KEY` | لازم |
| `LANGFUSE_HOST` | اختیاری — پیش‌فرض `https://cloud.langfuse.com` (نام پروژه‌ی ری) |
| `LANGFUSE_BASE_URL` | همان host برای SDK رسمی؛ اگر خالی باشد از `LANGFUSE_HOST` کپی می‌شود |

مقدار را فقط در GitHub Secrets (Actions روزانه) یا `.env` محلی بگذار — هرگز در گیت. جزئیات انبارها: [`secrets-layout.md`](secrets-layout.md).

## کد

| | |
| --- | --- |
| ماژول | `src/nest/langfuse.ts` |
| روز | `runDay` یک `CallbackHandler` مشترک به همه‌ی ضربان‌ها می‌دهد و در پایان `flush` می‌کند |
| ضربان | `runHeartbeat({ langfuse, callbacks })` |
| وابستگی | `@langfuse/langchain` + `@langfuse/otel` + OpenTelemetry |

خروجی CLI: `… langfuse=on|off`.

## کاوه چطور روشن می‌کند

1. حساب Hobby در Langfuse بساز و یک پروژه بساز.
2. Public / Secret key را کپی کن.
3. محلی: در شل `export` کن یا فایل `.env` (gitignore شده).
4. Actions: GitHub → Settings → Secrets → سه نام بالا.
5. `npm run day` — در UI Langfuse یک session با تگ‌های `ray` و `day` ببین.

## تست

```bash
npm test -- src/nest/langfuse.test.ts
# بدون کلید: createDayTraceCallbacks → enabled=false
# با callbacks ماک: runDay / runHeartbeat مسیر wiring را ثبت می‌کنند
```

</div>
