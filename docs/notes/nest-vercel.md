<div dir="rtl">

# آشیانه روی Vercel (P8-1)

## پروژه

| | |
| --- | --- |
| نام | `ray-nest` |
| Team | `kercel274` (Hobby) |
| Project ID | `prj_rZDHF2mgh8iPPYkgu00FWz6SBhm7` |
| Root Directory | `nest` (برای deploy از گیت) |
| آدرس production | https://ray-nest-kercel274.vercel.app |

کد: پوشه‌ی [`nest/`](../../nest/) — HTML/CSS/JS سبک؛ بدون Secret.

زندگی روزانه و GPU همچنان در GitHub Actions + شاخه‌ی `life` است. Nest فقط خانهٔ وب است.

## بازآرایی / redeploy

1. تغییر در `nest/` را در PR بگذار و به `main` ادغام کن.
2. اگر پروژه به گیت وصل است و Root = `nest`، push به `main` خودش deploy می‌کند.
3. دستی: از داشبورد Vercel → ray-nest → Deploy، یا MCP/`create_deployment`.

ساخت محلی:

```bash
cd nest && npm run build   # خروجی در nest/dist
```

## بعداً

- ورود با رمز (**P8-2**)
- آپلود دنیا (**P8-3+**)
- Env در Vercel فقط وقتی Nest واقعاً Secret لازم دارد (`secrets-layout.md`)

</div>
