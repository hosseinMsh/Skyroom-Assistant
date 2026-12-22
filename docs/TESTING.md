# برنامه و چک‌لیست تست (Testing Plan)

> **وضعیت فعلی:** پروژه فاقد تست خودکار و ابزار بیلد است. این سند چک‌لیست تست دستی (QA) قبل از هر ریلیز و راهبرد افزودن تست واحد سبک در فاز ۴ را مشخص می‌کند.

---

## ۱. محیط و پیش‌نیازها
- مرورگر Google Chrome (آخرین نسخه پایدار) یا Chromium.
- بارگذاری پوشه پروژه با **Developer mode → Load unpacked** از مسیر `chrome://extensions`.
- باز کردن هم‌زمان DevTools در ۳ بافت اجرایی:
  - صفحه کلاس (`vc.sharif.edu` یا `*.skyroom.online`) ← خطاهای `content.js`
  - **Service worker** افزونه از `chrome://extensions` ← خطاهای `background.js`
  - Popup (راست‌کلیک ← Inspect) ← خطاهای `popup.js`

---

## ۲. چک‌لیست تست دستی (مرتبط با FR / NFR)

### الف) نصب و تطبیق دامنه‌ها (`FR-001`, `FR-015`, `NFR-003`)
- [ ] افزونه بدون خطا یا warning قرمز در `chrome://extensions` بارگذاری می‌شود.
- [ ] در تب `https://vc.sharif.edu/...` پنل `#sca-hud` ظاهر می‌شود و دکمه‌های ضبط و ارسال سریع از Popup بدون خطای دامنه کار می‌کنند.
- [ ] در تب `https://*.skyroom.online/...` پنل `#sca-hud` ظاهر می‌شود و دکمه‌های ضبط و ارسال سریع از Popup کار می‌کنند.
- [ ] در تب نامرتبط (مثل `https://example.com`)، Popup پیام راهنمای واضح می‌دهد و `content.js` تزریق نمی‌شود.

### ب) ضبط صدا و تصویر (`FR-002`, `FR-003`, `NFR-001`)
- [ ] ضبط صدا+تصویر از Popup شروع می‌شود، badge `REC` ظاهر می‌شود، تایمر می‌شمارد و صدای کلاس همچنان شنیده می‌شود.
- [ ] توقف ضبط باعث دانلود فایل `Skyroom_Class_<timestamp>.webm` سالم و قابل پخش می‌شود و badge پاک می‌شود.
- [ ] ضبط حالت `audioOnly` فایل صوتی `.webm` کم‌حجم و قابل پخش تولید می‌کند.
- [ ] توقف ضبط پس از sleep/restart شدن Service Worker (یا انتظار >۳۰ ثانیه / کلیک روی Stop/Reload) همچنان وضعیت واقعی ضبط را بازیابی می‌کند (`TASK-102`).
- [ ] بستن تب در حال ضبط، ضبط را خودکار متوقف و منابع را آزاد می‌کند.

### پ) مانیتور چت، تاریخچه و خروجی (`FR-004`, `FR-005`, `NFR-004`, `NFR-009`)
- [ ] پیام جدید از کاربر دیگر با `sender` و `text` صحیح استخراج و در شمارنده Popup اضافه می‌شود.
- [ ] پیام‌های خود دانشجو (مطابق `studentName`) هشدار یا پاسخ خودکار ایجاد نمی‌کنند.
- [ ] با بستن و بازکردن پنل چت یا بازسازی DOM در SPA، `chatObserver` دوباره متصل می‌شود (`TASK-202`).
- [ ] دانلود `TXT` با کاراکترهای فارسی و ایموجی بدون خطا و با UTF-8 صحیح باز می‌شود.
- [ ] پاک کردن تاریخچه چت از Options شمارنده را به `0 پیام` برمی‌گرداند.

### ت) هشدارها و تلگرام (`FR-006`, `NFR-004`, `NFR-008`)
- [ ] با دریافت یکی از `alertKeywords` یا `studentName`، صدای هشدار پخش می‌شود و نوتیفیکیشن دسکتاپ نمایش داده می‌شود.
- [ ] ارسال ۱۰ هشدار پیاپی خطای سقف `AudioContext` ایجاد نمی‌کند (`TASK-205`).
- [ ] در صورت فعال بودن تلگرام با توکن معتبر، پیام تحویل داده می‌شود؛ با توکن نامعتبر خطا در لاگ/وضعیت مشخص می‌شود (`TASK-304`).

### ث) پاسخ خودکار، AI و حالت امن (`FR-007`, `FR-008`, `FR-009`, `FR-010`, `NFR-011`)
- [ ] پس از نصب تازه، `autoReplyEnabled=false`، `aiReplyEnabled=false` و `safeMode=true` هستند.
- [ ] با `autoReplyEnabled=true` و `safeMode=true`، تطبیق کلیدواژه پیش‌نویس در `#sca-draft-box` نشان می‌دهد و تا کلیک کاربر پیام ارسال نمی‌شود.
- [ ] با `safeMode=false`، تاخیر بین `replyDelayMinSec` و `replyDelayMaxSec` رعایت شده و تا پایان `cooldownSec` پاسخ دوم ارسال نمی‌شود.
- [ ] با `aiReplyEnabled=true`، ارسال پیام سوالی/استاد به Gemini و OpenAI-compatible کار می‌کند و کلید Gemini در URL query string دیده نمی‌شود (`TASK-302`).
- [ ] با >۲۰ پیام در `chatLogs`، خلاصه‌سازی با AI پیام‌های قدیمی‌تر (تا ۸۰ پیام) را هم شامل می‌شود (`TASK-201`).

### ج) Keep-Alive، Reconnect، HUD و DOM Picker (`FR-011`, `FR-012`, `FR-013`)
- [ ] پنل `#sca-hud` با کشیدن هدر جابه‌جا و با دکمه `−`/`+` جمع و باز می‌شود.
- [ ] ارسال سریع از Popup و دکمه «حاضر» در HUD داخل کادر چت نوشته و ارسال می‌شود.
- [ ] با اجرای DOM Picker، سه کلیک پیاپی سلکتورهای `chatContainer`، `chatInput` و `sendButton` را ذخیره و `attachChatObserver()` را اجرا می‌کند؛ `Esc` انتخاب را لغو می‌کند.

### چ) تنظیمات (`FR-014`, `NFR-002`, `NFR-005`)
- [ ] JSON نامعتبر در قوانین با پیام خطای قرمز رد می‌شود و تنظیمات قبلی خراب نمی‌شوند.
- [ ] ذخیره تنظیمات در Options باعث حذف سلکتورهای ذخیره‌شده توسط DOM Picker نمی‌شود.
- [ ] بازگردانی پیش‌فرض همه فیلدها را با مقادیر `DEFAULT_SETTINGS` پر می‌کند.

---

## ۳. تست‌های واحد سبک (`node --test`)
توابع خالص و ثابت‌های مشترک در `shared/constants.js` و `shared/logic.js` استخراج شده و بدون نیاز به bundler یا `node_modules` با test runner داخلی Node.js تست می‌شوند:

```bash
node --test tests/logic.test.mjs
```

> **نکته:** در صورت دریافت خطای `ERR_INVALID_PACKAGE_CONFIG` روی macOS/sandbox (به‌دلیل جستجوی `package.json` در پوشه والد)، می‌توان با بررسی سینتکس `node --input-type=module --check < file.js` و اجرای ماژول‌ها در محیط دارای دسترسی عادی فایل‌سیستم تست را اجرا کرد.

موارد تحت پوشش [tests/logic.test.mjs](../tests/logic.test.mjs):
- `isSupportedClassUrl` (تطبیق HTTPS، `vc.sharif.edu`، `*.skyroom.online` و رد URLهای نامعتبر)
- `DEFAULT_SETTINGS` و `mergeSettings` (حفظ پیش‌فرض‌های ایمن و ادغام عمیق `selectors`)
- `getDefaultModel`، `buildContextLines` (۱۲ پیام پاسخ / ۸۰ پیام و ۱۲٬۰۰۰ کاراکتر خلاصه)، `redactSecret`
- `parseBoundedNumber`، `validateRules` و `validateAndNormalizeBaseUrl`
