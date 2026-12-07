<div dir="rtl">

# جابه‌جایی ژن (P4-6)

## نقش

خروجی Stage-1 CellGemma (`+/-GENE`) را به `GeneShift[]` تبدیل می‌کند و روی رشته‌ی درونی اعمال می‌کند تا یک Contact ژنوم را عوض کند.

## پارس

`parseGeneShifts` در `src/engines/gene-shifts.ts`:

- متن ساده یا JSON اسپیس (`{"text":"..."}`)
- فقط توکن‌های `+GENE` / `-GENE`
- ژن باید در واژگان CellGemma باشد (`isKnownGene`)
- اولین ذکر هر ژن می‌ماند؛ رتبه = ترتیب ظاهر شدن

فیکسچرهای ذخیره‌شده: `src/engines/fixtures/stage1-sample.txt` و `.json`.

## اعمال

`applyGeneShiftsToInner` / `applyGeneShiftsToGenome` (خالص، بدون mutate):

1. ژن‌های up و down را از ترتیب فعلی جدا کن.
2. بساز: `[up به ترتیب rank] + [باقی‌مانده به ترتیب قبلی] + [downهای حاضر در رشته]`.
3. up برای ژن غایب → درج جدید؛ down برای غایب → نادیده.

## کلاینت

`createCellGemmaEngine` بعد از پاسخ Space از همین پارس استفاده می‌کند.

</div>
