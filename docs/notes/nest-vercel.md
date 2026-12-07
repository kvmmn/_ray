<div dir="rtl">

# آشیانه روی Vercel (P8-1 … P8-7)

## پروژه

| | |
| --- | --- |
| نام | `ray-nest` |
| Team | `kercel274` (Hobby) |
| Project ID | `prj_rZDHF2mgh8iPPYkgu00FWz6SBhm7` |
| Root Directory | `nest` (برای deploy از گیت) |
| آدرس production | https://ray-nest-kercel274.vercel.app |

کد: پوشه‌ی [`nest/`](../../nest/) — HTML/CSS/JS سبک + API ورود و intake.

زندگی روزانه و GPU همچنان در GitHub Actions + شاخه‌ی `life` است. Nest فقط خانهٔ وب است.

## ورود با رمز (P8-2)

بدون نشست معتبر فقط صفحه‌ی ورود (`/`) دیده می‌شود. `/home` و `/new` با middleware به `/` برمی‌گردند.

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

اگر پلن اجازه دهد: Project → Deployment Protection → Password Protection. این لایه‌ی پلتفرم جدا از فرم ورود Nest است و ممکن است برای Hobby هزینه داشته باشد. برای گیت اپ **لازم نیست**.

## دنیای تازه (P8-3) و دربان (P8-4)

- صفحهٔ موبایل‌محور: `/new` (پشت گیت)
- `POST /api/intake` با `multipart/form-data`: فیلد `title` + فایل `image`
- دربان: allow-list نوع (JPEG/PNG/WebP/GIF/HEIC)، سقف حجم، اثر انگشت SHA-256 برای جلوگیری از تکرار، HEIC→PNG، حذف EXIF/GPS، sRGB، ضلع بلند ≤ ۱۰۲۴؛ اصل فایل هم کنار `surface.png` نگه داشته می‌شود.
- سقف درخواست روی Hobby حدود **۴٫۵ مگ** (محدودیت بدنه‌ی Function). هدف معماری ۲۰ مگ است و در پیام خطا/سند آمده؛ وقتی پلتفرم اجازه داد می‌توان بالا برد.
- ذخیره‌ی stub + اثر انگشت: Blob خصوصی `ray-nest-intake`؛ بدون توکن، پوشه‌ی موقت فرایند.

| نام Env | کجا | نقش |
| --- | --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Vercel Env (از اتصال Blob Store به پروژه) | نوشتن stub تصویر دنیا و اثر انگشت؛ مقدار را در گیت نگذار |

Store: `ray-nest-intake` (`store_Oo88eraEQw2E5Ic0`) · private · iad1 · وصل به `ray-nest`.

## پیش‌نمایش و صف (P8-5)

- بعد از دربان، stub با وضعیت `awaiting-confirm` و دور خشک سیگنال/قواعد (`lib/preview.js`) ذخیره می‌شود.
- UI در `/new`: پیش‌نمایش + تأیید/رد؛ `POST /api/queue` با `action=confirm|discard|reorder`؛ `GET /api/queue` فهرست صف.
- صف پایدار در `intake/queue.json` روی همان Blob (یا tmp محلی).

## دفترچه و ویدیو (P8-6)

- صفحات پشت گیت: `/journal`، `/video`
- `GET /api/life?kind=summary|journal` محتوای شاخه‌ی `life` را از GitHub می‌خواند (`raw.githubusercontent.com` + Contents API).
- اگر هنوز فایلی نباشد، UI حالت خالی نشان می‌دهد (اسکفولد فعلی life فقط `.gitkeep` دارد).

| نام Env | کجا | نقش |
| --- | --- | --- |
| `LIFE_REPO` | Vercel Env (اختیاری) | پیش‌فرض `kvmmn/_ray` |
| `LIFE_BRANCH` | Vercel Env (اختیاری) | پیش‌فرض `life` |
| `GITHUB_TOKEN` | Vercel Env (اختیاری برای list؛ **لازم برای نگهبان**) | Contents API + کامنت Issue (`issues: write`) |
| `CRON_SECRET` | Vercel Env (معمولاً خودکار) | محافظ `/api/guardian` |

## نگهبان روز جاافتاده (P8-7)

- Cron: `0 8 * * *` UTC → `GET /api/guardian` (Bearer `CRON_SECRET`)
- اگر برای تاریخ UTC روز، نه journal و نه frame باشد → کامنت روی Issue `Ray — daily life`
- جزئیات: [`nest-guardian.md`](nest-guardian.md)

## پنل وضعیت روز (P10-3)

- روی `/home` بعد از ورود: خلاصه‌ی آخرین دفترچه/رسانه، پرچم Env (فقط بود/نبود)، لینک Actions و شاخه‌ی `life`
- API: `GET /api/status` (نشست لازم؛ هیچ مقدار Secret برنمی‌گردد)
- تولد رسمی: [`formal-birth.md`](formal-birth.md)

### ممیزی Env در P10-3

| نام | وضعیت |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | ست شده |
| `LIFE_REPO` / `LIFE_BRANCH` | plain روی پروژه ست می‌شود (`kvmmn/_ray` / `life`) |
| `NEST_PASSWORD` | **کاوه باید بگذارد** |
| `GITHUB_TOKEN` | **کاوه باید بگذارد** (contents + issues) |
| `CRON_SECRET` | معمولاً خودکار برای Cron |

## بازآرایی / redeploy

1. تغییر در `nest/` را در PR بگذار و به `main` ادغام کن.
2. اگر پروژه به گیت وصل است و Root = `nest`، push به `main` خودش deploy می‌کند.
3. دستی: از داشبورد Vercel → ray-nest → Deploy، یا MCP/`create_deployment`.

ساخت محلی:

```bash
cd nest && npm ci && npm test && npm run build   # خروجی استاتیک در nest/dist
```

## Playwright موبایل (P8-8)

```bash
cd nest && npm ci && npx playwright install chromium && npm run test:e2e
# یا از ریشه: npm run test:nest:e2e
```

- کانفیگ: `nest/playwright.config.mjs` — viewport آیفون ۱۲ / پیکسل ۵ روی Chromium
- مسیر: گالری → عنوان → پیش‌نمایش → تأیید → صف؛ APIها با `page.route` ماک می‌شوند (بدون رمز/Blob در CI)
- زمان‌ها با اهداف `docs/architecture/06-world-intake.md` مقایسه می‌شوند؛ خروجی JSON در `nest/e2e-results.json` (artifact در CI)

## بعداً

- Envهای دیگر فقط وقتی Nest واقعاً Secret لازم دارد (`secrets-layout.md`)

</div>
