<div dir="rtl">

# Langfuse روی گراف زندگی (P9-1)

## هدف

هر `npm run day` (و ضربان‌های گراف) وقتی کلیدها تنظیم شده باشند، یک ردگیری در [Langfuse Cloud Hobby](https://cloud.langfuse.com) می‌گذارد: گره‌های LangGraph، و برای هر Contact یک span با زمان wall و ثانیهٔ رزرو GPU (P9-1 + P9-2).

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
| ماژول | `src/nest/langfuse.ts` · `src/nest/contact-metrics.ts` |
| روز | `runDay` یک `CallbackHandler` مشترک به همه‌ی ضربان‌ها می‌دهد و در پایان `flush` می‌کند |
| ضربان | `runHeartbeat({ langfuse, callbacks })` |
| Contact | هر تماس/روز آرام → span نام `ray.contact` (metadata زیر) |
| وابستگی | `@langfuse/langchain` + `@langfuse/otel` + OpenTelemetry |

خروجی CLI: `… langfuse=on|off contacts=… quiet=… gpuSec=… wallMs=…`.

## فیلدهای GPU روی span `ray.contact` (P9-2)

در UI Hobby: session روز → مشاهده‌ی `ray.contact`.

| کلید metadata | معنی |
| --- | --- |
| `wall_ms` | زمان wall کلاینت برای `respondWithBudget` |
| `gpu_reserve_sec` | ثانیه‌ی رزرو ZeroGPU که به بودجه‌ی روز خورده |
| `gpu_budget_spent_sec` / `remaining_sec` / `cap_sec` / `day` | اسنپ‌شات بودجه بعد از تماس |
| `contact_ok` | موفق بودن مسیر GeneShift |
| `quiet_reason` | در روز آرام: `quota` / `space_error` / `config` / `timeout` |
| `medium_id` | شناسه‌ی دنیا |
| `attempts` | تعداد `engine.respond` |

هزینه پولی صفر است (Hobby/ZeroGPU)؛ «هزینه» اینجا همان ثانیه‌ی رزرو GPU است. نمودار در Langfuse از همین metadata / output ساخته می‌شود.

## کاوه چطور روشن می‌کند

1. حساب Hobby در Langfuse بساز و یک پروژه بساز.
2. Public / Secret key را کپی کن.
3. محلی: در شل `export` کن یا فایل `.env` (gitignore شده).
4. Actions: GitHub → Settings → Secrets → سه نام بالا.
5. `npm run day` — در UI Langfuse یک session با تگ‌های `ray` و `day` ببین.

## تست

```bash
npm test -- src/nest/langfuse.test.ts src/nest/contact-metrics.test.ts
# بدون کلید: createDayTraceCallbacks → enabled=false
# metrics sink: interaction / quiet / runDay rollup بدون شبکه
```

</div>
