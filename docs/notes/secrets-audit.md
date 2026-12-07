<div dir="rtl">

# ممیزی اسرار در ریپو (P6-9)

تاریخ ممیزی: ۲۰۲۶-۱۲-۰۷ · **هیچ مقداری اینجا چاپ نشده.**

## نتیجه

**هیچ Secret واقعی در درخت کد commit نشده.** نام متغیرها، ارجاع به `secrets.GITHUB_TOKEN` در Actions، و مثال‌های مستند با `…` مجازند.

چیدمان انبارها: [`secrets-layout.md`](secrets-layout.md).

## فرمان‌های جستجو (قابل تکرار)

از ریشه‌ی ریپو، با نادیده گرفتن `.git` / `node_modules` / `dist` / باینری:

```bash
# فایل‌های خطرناک tracked
git ls-files | rg -i '(^|/)\.env($|\.)|credentials|\.pem$|id_rsa|secrets\.json'

# الگوهای رایج نشت
rg -n --hidden -g '!.git' -g '!node_modules' -g '!dist' \
  -e 'HF_TOKEN\s*=' -e 'GEMINI_API_KEY\s*=' -e 'KAGGLE_KEY\s*=' \
  -e 'LANGFUSE_SECRET_KEY\s*=' -e 'OPENAI_API_KEY\s*=' \
  -e 'ghp_[A-Za-z0-9]{20,}' -e 'github_pat_[A-Za-z0-9_]{20,}' \
  -e 'hf_[A-Za-z0-9]{20,}' -e 'sk-[A-Za-z0-9]{20,}' \
  -e 'AKIA[0-9A-Z]{16}' -e 'AIza[0-9A-Za-z_-]{20,}' \
  -e 'xox[baprs]-[0-9A-Za-z-]{10,}' \
  -e '-----BEGIN (RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----' \
  -e 'password\s*[:=]\s*['\''\"][^'\''\"]{8,}' \
  -e 'api[_-]?key\s*[:=]\s*['\''\"][^'\''\"]{8,}' \
  -e 'Bearer [A-Za-z0-9_\-\.]{20,}'
```

`.env` و `.env.*` در `.gitignore` هستند و در این ممیزی نه tracked بودند نه روی دیسک workspace.

## یافته‌های غیرنشتی

| محل | چرا OK |
| --- | --- |
| `docs/NEXT.md` / این سند | فقط نام الگوهای جستجو |
| `docs/notes/cellgemma-load.md` | `HF_TOKEN=…` در توضیح CLI (بدون مقدار) |
| `src/engines/cellgemma.ts` و تست‌ها | خواندن `process.env.HF_TOKEN` |
| `src/nest/notify-cli.ts` | خواندن `GITHUB_TOKEN` / `GH_TOKEN` |
| `.github/workflows/life.yml` | `${{ secrets.GITHUB_TOKEN }}` — توکن runtime Actions، نه مقدار در ریپو |
| `docs/notes/secrets-layout.md` | فقط نام Secretها و محل نگهداری |

## هنوز فقط در انبارهای پایدار (نه در گیت)

| نام | برای چه | الان |
| --- | --- | --- |
| `HF_TOKEN` | تماس Space / Hub | Cursor Secrets (set)؛ **GitHub Secrets** برای Contact واقعی در Life هنوز باید توسط کاوه ست شود |
| `CELLGEMMA_SPACE` | URL Space | اختیاری در Cursor / GitHub Variable |
| `GEMINI_API_KEY` | ناظر (P7) | بعداً |
| `LANGFUSE_*` | مانیتورینگ (P9) | بعداً |
| `KAGGLE_*` | جایگزین معوق P4-5 | فقط اگر دوباره روشن شد |

`life.yml` فعلی مسیر mock را بدون Secret اضافه اجرا می‌کند؛ Contact واقعی GPU بعداً همان `HF_TOKEN` ریپو را می‌خواهد.

## چک‌لیست کاوه قبل از هر PR بزرگ

1. همین `rg` را دوباره بزن؛ خروجی فقط باید docs/placeholders باشد.
2. هرگز `.env` را `git add` نکن.
3. مقدار Secret را در Issue / PR / چت ننویس.
4. Secret تازه‌ی Cursor فقط در Agent **جدید** دیده می‌شود.

</div>
