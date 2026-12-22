# AGENTS.md — راهنمای عامل‌های هوش مصنوعی و توسعه‌دهندگان

این فایل مرجع اصلی قوانین، ساختار و جریان کار برای هر ایجنت یا توسعه‌دهنده‌ای است که روی مخزن `skyroom-class-assistant` کار می‌کند.

---

## ۱. معرفی کوتاه پروژه
افزونه کروم (**Chrome Extension — Manifest V3**) با نام **دستیار هوشمند اسکای‌روم** برای کلاس‌های آنلاین `vc.sharif.edu` و `*.skyroom.online`:
- ضبط صدا و تصویر تب کلاس (`.webm`) از طریق Offscreen Document
- مانیتور چت، ذخیره تاریخچه (حداکثر ۲٬۰۰۰ پیام)، خروجی `TXT`/`JSON`
- هشدار صوتی، نوتیفیکیشن دسکتاپ و تلگرام
- پاسخ خودکار کلیدواژه‌ای و هوشمند (Gemini / OpenAI-compatible) همراه با `safeMode`
- حفظ اتصال، تلاش مجدد خودکار و DOM Picker بصری سه‌مرحله‌ای

---

## ۲. نقشه فایل‌ها و مستندات
- [manifest.json](manifest.json): پیکربندی MV3، مجوزها، Service Worker، Popup، Options و Content Script.
- [defaults.js](defaults.js): منبع واحد تنظیمات پیش‌فرض (`DEFAULT_SETTINGS` به صورت ES Module، با re-export از `shared/`).
- [shared/constants.js](shared/constants.js) / [shared/logic.js](shared/logic.js): ثابت‌ها و توابع خالص مشترک (ES Module).
- [tests/logic.test.mjs](tests/logic.test.mjs): تست‌های واحد سبک با `node --test`.
- [background.js](background.js): Service Worker (`type: "module"`) — پیام‌رسانی، ضبط، AI، تلگرام، نوتیفیکیشن، دانلود و چت‌لاگ.
- [offscreen.html](offscreen.html) / [offscreen.js](offscreen.js): ضبط `MediaRecorder` و بازپخش صدا با `AudioContext`.
- [content.js](content.js) / [content.css](content.css): پنل شناور `#sca-hud`، `MutationObserver`، ارسال پیام، Keep-Alive/Reconnect، DOM Picker.
- [popup.html](popup.html) / [popup.js](popup.js) / [popup.css](popup.css): UI کنترل سریع (ES Module).
- [options.html](options.html) / [options.js](options.js) / [options.css](options.css): UI تنظیمات پیشرفته (ES Module).
- مستندات مهندسی:
  - [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md): نیازمندی‌های `FR-*` و `NFR-*` و ماتریس ردیابی.
  - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): دیاگرام‌های Mermaid، پروتکل پیام‌ها، جدول مجوزها و بدهی فنی.
  - [docs/TESTING.md](docs/TESTING.md): چک‌لیست تست دستی و برنامه تست واحد سبک.
  - [docs/decisions/0001-mv3-architecture.md](docs/decisions/0001-mv3-architecture.md): ADR معماری MV3 و Zero-Build.
  - [TASKS.md](TASKS.md): بک‌لاگ فازبندی‌شده تعمیرات و بهبودها.
  - [CHANGELOG.md](CHANGELOG.md): تاریخچه تغییرات بر اساس Keep a Changelog.

---

## ۳. قوانین قطعی (Hard Constraints)
1. **Zero-Build:** هیچ ابزار بیلد/باندلر (Webpack/Vite/TS) یا `node_modules` اضافه نکن مگر با درخواست صریح کاربر. پروژه باید مستقیماً با `Load Unpacked` اجرا شود.
2. **سازگاری MV3:**
   - `background.js`، `popup.js` و `options.js` از ES Module پشتیبانی می‌کنند، اما `content.js` اسکریپت کلاسیک است و **نباید** `import` سطح بالا داشته باشد.
   - به `recordingState` یا state طولانی‌مدت در متغیر RAM درون `background.js` تکیه نکن (Service Worker موقتی است).
3. **ایمنی پیش‌فرض (`NFR-011`):** مقادیر پیش‌فرض `autoReplyEnabled: false`، `aiReplyEnabled: false` و `safeMode: true` را هرگز برعکس نکن.
4. **امنیت (`NFR-002`, `NFR-003`):**
   - هیچ کلید API، توکن ربات یا داده شخصی را در کد هاردکد یا کامیت نکن.
   - مجوز جدید به `manifest.json` اضافه نکن مگر واقعاً مصرف شود و در `docs/ARCHITECTURE.md` مستند گردد.
   - کلیدهای API نباید در URL query string ارسال شوند.
5. **بومی‌سازی و UI (`NFR-005`):** تمام متون کاربری، وضعیت‌ها و پیام خطاها فارسی و RTL باشند؛ ورودی‌های فنی (URL، JSON، CSS selector، توکن) `dir="ltr"` بمانند.
6. **تغییرات حداقلی و سازگار با پروتکل:** قبل از تغییر نام هر `msg.type` یا کلید `chrome.storage.local`، همه فرستنده/گیرنده‌ها و جدول پروتکل در `docs/ARCHITECTURE.md` را بررسی و هم‌زمان به‌روز کن.

---

## ۴. جریان کار استاندارد (Workflow)
1. پیش از شروع هر تسک، [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)، [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) و بخش مربوط به تسک در [TASKS.md](TASKS.md) را بخوان.
2. فقط روی فایل‌های مرتبط با همان تسک تغییر اعمال کن؛ در صورت تغییر معماری یا API پیام‌ها، اسناد مربوطه را هم‌زمان آپدیت کن.
3. پس از اتمام هر تسک:
   - وضعیت تسک را در `TASKS.md` به‌روزرسانی کن (`[x]`).
   - خلاصه تغییر را زیر `[Unreleased]` در `CHANGELOG.md` ثبت کن.
   - بررسی‌های فنی زیر را انجام بده و هر تست دستی باقی‌مانده در مرورگر را شفاف گزارش کن.

---

## ۵. راستی‌آزمایی (Verification)
پس از تغییر کد، این موارد را چک کن:
- بررسی سینتکس JS (در صورت وجود `node` روی سیستم): `node --input-type=module --check` روی فایل‌های ES Module و `node --input-type=commonjs --check` روی `offscreen.js` و `content.js`
- اجرای تست‌های واحد سبک: `node --test tests/logic.test.mjs`
- اعتبارسنجی JSON فایل `manifest.json`
- مرور سناریوهای مرتبط در [docs/TESTING.md](docs/TESTING.md) و گزارش صریح مواردی که نیاز به تست زنده در کروم دارند.
