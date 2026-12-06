<div dir="rtl">

# دنیاها (Medium)

هر دنیا یک پوشه است. سه ماه اول، دنیاها حدود ۵ اثر کاوه‌اند. اولین دنیای مدل `crimson-reef` است؛ `pale-shelf` یک Medium تصویریِ کوچک برای تست CI است (بدون مانیفست).

## ساختار پوشه

```
worlds/
└── <id>/
    ├── medium.json      مشخصات دنیا و قواعد اثر (همیشه)
    ├── surface.png      تصویری که ری می‌بیند (همیشه)
    ├── manifest.json    فقط دنیای «مدل»: توصیف مفهومی برای موتور دنیا
    ├── world.json       فقط دنیای «مدل»: خروجی کامپایل manifest، ورودی موتور رندر
    └── original.*       فقط دنیای «تصویر»: فایل اصلی، پیش از یکسان‌سازی
```

## medium.json

```json
{
  "id": "crimson-reef",
  "title": "Crimson Reef — The Tectonic Bloom",
  "artist": "Kawe",
  "kind": "model",
  "addedAt": "2026-11-19",
  "status": "queued",
  "rules": {
    "auto": true,
    "overrides": {}
  }
}
```

- `kind`: `image` یا `model`.
- `status`: `draft` (هنوز تأیید نشده)، `queued` (در صف)، `visited` (ری در آن زندگی کرده).
- `rules`: قواعد اثر. با `auto: true` دربان و پیمایشگر آن‌ها را خودکار می‌سازند (برای دنیای مدل از نیروهای `manifest.json`). هر قاعده‌ای که کاوه بخواهد عوض کند در `overrides` می‌آید. فهرست دقیق سیگنال‌ها در پیاده‌سازی تعریف می‌شود.

## دنیای مدل

موتور دنیا (`engine/`، C++) و لایه‌ی معنایی (`manifest/`، Python) یک `manifest.json` را به تصویر تبدیل می‌کنند:

```bash
make -C engine                                   # یک بار
python3 tools/render.py crimson-reef -o out.png  # رندر
python3 tools/render.py crimson-reef --vitality 0.3 --warmth 0.4 -o dormant.png  # با نیروهای دیگر
```

نیروها (`vitality`، `warmth`، `tension`، `erosion`، `coherence`) همان زبانی‌اند که بدن ری هم دارد. برای همین دنیای مدل برای ری «خواناتر» است و بعدها ری می‌تواند با تغییر همین نیروها روی دنیا اثر بگذارد.

## افزودن دنیا

ساده‌ترین راه، صفحه‌ی «دنیای تازه» در آشیانه است (از گوشی هم). تا ساخته شود، یک پوشه با ساختار بالا بسازید و PR بدهید. ← [ورود دنیای تازه](../docs/architecture/06-world-intake.md)

</div>
