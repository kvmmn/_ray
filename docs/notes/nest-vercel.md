<div dir="rtl">

# آشیانه روی Vercel (P8-1 / P8-2)

## پروژه

| | |
| --- | --- |
| نام | `ray-nest` |
| Team | `kercel274` (Hobby) |
| Project ID | `prj_rZDHF2mgh8iPPYkgu00FWz6SBhm7` |
| Root Directory | `nest` (برای deploy از گیت) |
| آدرس production | https://ray-nest-kercel274.vercel.app |

کد: پوشه‌ی [`nest/`](../../nest/) — HTML/CSS/JS سبک + API ورود.

زندگی روزانه و GPU همچنان در GitHub Actions + شاخه‌ی `life` است. Nest فقط خانهٔ وب است.

## ورود با رمز (P8-2)

بدون نشست معتبر فقط صفحه‌ی ورود (`/`) دیده می‌شود. `/home` با middleware به `/` برمی‌گردد.

| نام Env | کجا | نقش |
| --- | --- | --- |
| `NEST_PASSWORD` | Vercel Env · Production (+ Preview اگر خواستی) | رمز ورود اپ؛ **هرگز در گیت نیست** |

کوکی نشست: `ray_nest_session` (HttpOnly، از هش رمز؛ ۷ روز).

### تنظیم رمز (کاوه)

1. Vercel → `ray-nest` → Settings → Environment Variables.
2. `NEST_PASSWORD` را با نوع Sensitive برای Production بگذار (مقدار را فقط آنجا وارد کن).
3. Redeploy تا Function/Middleware Env را بگیرند.

بدون این Env، `/api/login` پاسخ `503` با `gate_not_configured` می‌دهد و خانه باز نمی‌شود.

### لایه‌ی اختیاری: Vercel Password Protection

اگر پلن اجازه دهد: Project → Deployment Protection → Password Protection. این لایه‌ی پلتفرم جدا از فرم ورود Nest است و ممکن است برای Hobby هزینه داشته باشد. برای P8-2 **لازم نیست**؛ گیت اپ کافی است. اگر روشن کردی، مقدار رمز پلتفرم را هم در گیت نگذار.

## بازآرایی / redeploy

1. تغییر در `nest/` را در PR بگذار و به `main` ادغام کن.
2. اگر پروژه به گیت وصل است و Root = `nest`، push به `main` خودش deploy می‌کند.
3. دستی: از داشبورد Vercel → ray-nest → Deploy، یا MCP/`create_deployment`.

ساخت محلی:

```bash
cd nest && npm ci && npm test && npm run build   # خروجی استاتیک در nest/dist
```

## بعداً

- آپلود دنیا (**P8-3+**)
- Envهای دیگر فقط وقتی Nest واقعاً Secret لازم دارد (`secrets-layout.md`)

</div>
