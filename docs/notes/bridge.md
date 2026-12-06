<div dir="rtl">

# پل ژنوم → بدن (P2-4)

## نقش

`Bridge` می‌گوید هر کدام از شش برنامه‌ی ژنی (`proliferation`, `stress`, `motility`, `metabolism`, `apoptosis`, `differentiation`) کدام ویژگی‌های بدن را لمس می‌کنند. توابع `programScores` و `bridgeBody` جملهٔ سلولی را به اعداد پیوسته در `[0, 1]` تبدیل می‌کنند تا بعداً جابه‌جایی ژن‌های CellGemma بتواند بدن را عوض کند.

## نگاشت پیش‌فرض (`DEFAULT_BRIDGE`)

| برنامه | ویژگی‌های بدن |
| --- | --- |
| proliferation | vitality، curiosity |
| stress | tension، warmth |
| motility | curiosity، warmth |
| metabolism | vitality، warmth، coherence |
| apoptosis | tension، vitality |
| differentiation | coherence، curiosity، vitality |

`hue` و `scale` فعلاً از پل خارج‌اند (برای P2-5 / بیان بیرونی).

## امتیاز برنامه

برای هر برنامه یک فهرست نشان‌گر (`PROGRAM_MARKER_GENES`) داریم. اگر ژن نشان‌گر در رتبهٔ `i` از `n` باشد، وزنش `(n - i) / n` است (بالای فهرست قوی‌تر). امتیاز برنامه میانگین وزن نشان‌گرهای حاضر است و به `[0, 1]` محدود می‌شود.

## تبدیل به بدن

`bridgeBody` ترکیب خطی ثابت و مستند از امتیاز برنامه‌هاست (کالیبره‌شده روی جمله‌ی آغازین P2-3 در برابر `birthBody()`):

- سرزندگی ← متابولیسم + تکثیر + تمایز − آپوپتوز  
- گرما ← متابولیسم + حرکت + استرس − آپوپتوز  
- تنش ← استرس + آپوپتوز + حرکت − تمایز  
- کنجکاوی ← حرکت + تکثیر + تمایز + متابولیسم  
- انسجام ← متابولیسم + تمایز − استرس − آپوپتوز  

## بودجه خطا

برای `createInitialInnerStrand()`، قدرمطلق اختلاف هر ویژگی واحد با `birthBody()` باید **≤ ۰٫۰۸** باشد (`BRIDGE_BODY_ERROR_BUDGET`). روی کالیبراسیون فعلی خطا حدود ۰٫۰۰۳ است.

## فایل‌ها

| فایل | نقش |
| --- | --- |
| `src/genome/bridge.ts` | `DEFAULT_BRIDGE`, `programScores`, `bridgeBody` |
| `src/genome/bridge.test.ts` | اعتبارسنجی، بودجه خطا، حساسیت به جهش رتبه |
| `docs/notes/bridge.md` | همین سند |

</div>
