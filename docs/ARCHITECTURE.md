# معماری سیستم و دیاگرام‌ها — دستیار هوشمند اسکای‌روم

> **نسخه سند:** 1.0.0  
> **مبنا:** بازتاب وضعیت واقعی کد نسخه `1.0.0` به همراه اشاره به نقاط نیازمند اصلاح

---

## ۱. نمای کلی معماری (Context Diagram)

افزونه از **۴ بافت اجرایی مجزای Chrome Manifest V3** تشکیل شده که با `chrome.runtime.sendMessage` / `chrome.tabs.sendMessage` و ذخیره‌سازی مشترک `chrome.storage.local` ارتباط دارند:

```mermaid
flowchart LR
    subgraph Browser["مرورگر کروم (Chrome MV3)"]
        subgraph Pages["صفحات UI افزونه"]
            Popup["popup.html / popup.js\n(کنترل سریع)"]
            Options["options.html / options.js\n(تنظیمات پیشرفته)"]
        end

        subgraph SW["پس‌زمینه"]
            BG["background.js\n(Service Worker - ES Module)"]
        end

        subgraph Off["Offscreen Document"]
            OffDoc["offscreen.html / offscreen.js\n(MediaRecorder + AudioContext)"]
        end

        subgraph Tab["تب کلاس"]
            Content["content.js / content.css\n(HUD + Observer + DOM Picker)"]
        end

        Storage[("chrome.storage.local\nsettings | chatLogs")]
        Downloads["chrome.downloads"]
        Notif["chrome.notifications"]
    end

    subgraph External["سرویس‌های خارجی"]
        Gemini["Google Gemini API"]
        OpenAI["OpenAI / Compatible API"]
        Telegram["Telegram Bot API"]
    end

    Popup <-->|"runtime.sendMessage"| BG
    Popup -->|"tabs.sendMessage\n(SEND_QUICK_CHAT)"| Content
    Options -->|"runtime.sendMessage\n(CLEAR_CHAT_LOGS)"| BG
    Content <-->|"runtime.sendMessage"| BG
    BG <-->|"tabs.sendMessage\n(RECORDING_STATUS)"| Content
    BG <-->|"runtime.sendMessage\n(target: offscreen)"| OffDoc
    BG --> Downloads
    BG --> Notif
    BG -->|"HTTPS fetch"| Gemini
    BG -->|"HTTPS fetch"| OpenAI
    BG -->|"HTTPS fetch"| Telegram

    Popup <--> Storage
    Options <--> Storage
    Content <--> Storage
    BG <--> Storage
```

---

## ۲. چرخه حیات ضبط تب (Sequence Diagram)

```mermaid
sequenceDiagram
    actor User as دانشجو
    participant UI as Popup / HUD
    participant BG as background.js
    participant Off as offscreen.js
    participant Tab as تب کلاس (tabCapture)
    participant DL as chrome.downloads

    User->>UI: کلیک روی «شروع ضبط»
    UI->>BG: START_RECORDING_REQUEST { tabId?, audioOnly? }
    BG->>BG: ensureOffscreenDocument()
    BG->>Tab: chrome.tabCapture.getMediaStreamId({ targetTabId })
    Tab-->>BG: streamId
    BG->>Off: START_RECORDING { target: "offscreen", streamId, audioOnly }
    Off->>Tab: navigator.mediaDevices.getUserMedia(constraints)
    Off->>Off: اتصال AudioContext به destination (بازپخش صدا)
    Off->>Off: mediaRecorder.start(2000)
    Off-->>BG: { ok: true }
    BG->>BG: به‌روزرسانی recordingState و badge = "REC"
    BG-->>UI: { ok: true, recordingState }
    BG->>UI: RECORDING_STATUS (به تب هدف)

    User->>UI: کلیک روی «توقف ضبط» (یا بسته شدن تب)
    UI->>BG: STOP_RECORDING_REQUEST
    BG->>Off: STOP_RECORDING { target: "offscreen" }
    Off->>Off: mediaRecorder.stop()
    Off-->>BG: { ok: true }
    BG->>BG: پاک کردن badge و ارسال RECORDING_STATUS
    Off->>Off: ساخت Blob و URL.createObjectURL(blob)
    Off->>BG: DOWNLOAD_RECORDING { url, audioOnly }
    BG->>DL: downloads.download(Skyroom_Class_<ts>.webm)
    DL-->>BG: callback
    BG->>Off: REVOKE_BLOB_URL { target: "offscreen", url }
    Off->>Off: URL.revokeObjectURL(url) & cleanupStreams()
```

---

## ۳. پایپ‌لاین پردازش پیام چت (Flowchart)

```mermaid
flowchart TD
    A["MutationObserver در chatContainer"] --> B["extractMessageData(node)"]
    B -->|"null یا کوتاه‌تر از ۲ کاراکتر"| Z["نادیده گرفتن"]
    B --> C["اثر انگشت: sender|text (حداکثر ۱۸۰ کاراکتر)"]
    C --> D{"در processedMessages هست؟"}
    D -->|"بله"| Z
    D -->|"خیر"| E["افزودن به recentMessages (سقف ۵۰)\nو APPEND_CHAT_LOG (سقف ۲۰۰۰)"]
    E --> F{"msg.isSelf یا نبود settings؟"}
    F -->|"بله"| Z
    F -->|"خیر"| G{"alertEnabled و تطبیق کلیدواژه/نام دانشجو؟"}
    G -->|"بله"| H["playAlertTone()\nSHOW_NOTIFICATION (با sendTelegram: true)"]
    G -->|"خیر"| I
    H --> I{"فاصله از lastReplyAt < cooldownSec؟"}
    I -->|"بله"| Z
    I -->|"خیر"| J{"autoReplyEnabled و تطبیق قوانین؟"}
    J -->|"بله"| K["scheduleReply(rule.reply)"]
    J -->|"خیر"| L{"aiReplyEnabled و aiApiKey موجود\nو سوال یا پیام استاد (>= ۶ کاراکتر)؟"}
    L -->|"بله"| M["background: AI_GENERATE_REPLY (mode: reply)"]
    M -->|"ok و text موجود"| N{"safeMode فعال است؟"}
    N -->|"بله"| O["showDraftReply() در HUD"]
    N -->|"خیر"| K
    K --> P{"safeMode فعال است؟"}
    P -->|"بله"| O
    P -->|"خیر"| Q["setTimeout(delay) -> sendChatMessage()"]
```

---

## ۴. جریان خلاصه‌سازی چت با هوش مصنوعی

```mermaid
sequenceDiagram
    actor User as دانشجو
    participant Popup as popup.js
    participant Store as chrome.storage.local
    participant BG as background.js
    participant AI as Gemini / OpenAI API

    User->>Popup: کلیک روی «خلاصه با AI»
    Popup->>Store: دریافت chatLogs
    Store-->>Popup: آرایه پیام‌ها
    Popup->>BG: AI_GENERATE_REPLY { recentMessages: chatLogs.slice(-80), mode: "summary" }
    Note over BG: حداکثر ۸۰ پیام و سقف ۱۲٬۰۰۰ کاراکتر ارسال می‌شود (TASK-201 حل شد)
    BG->>AI: POST generateContent / chat/completions
    AI-->>BG: پاسخ متنی
    BG-->>Popup: { ok: true, text }
    Popup->>Popup: نمایش در #summary-box
```

---

## ۵. ماشین‌های حالت (State Diagrams)

### ۵.۱. وضعیت ضبط (`recordingState`)

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Starting: START_RECORDING_REQUEST
    Starting --> Recording: offscreen ok + badge REC
    Starting --> Idle: خطا (مثلاً activeTab / getUserMedia)
    Recording --> Stopping: STOP_RECORDING_REQUEST یا tabs.onRemoved
    Stopping --> Downloading: mediaRecorder.onstop -> Blob URL
    Downloading --> Idle: download callback -> REVOKE_BLOB_URL
```

### ۵.۲. انتخابگر بصری DOM (`pickerStep`)

```mermaid
stateDiagram-v2
    [*] --> Inactive
    Inactive --> chatContainer: کلیک روی «تنظیم المان چت»
    chatContainer --> chatInput: کلیک روی لیست پیام‌ها (ذخیره selector)
    chatInput --> sendButton: کلیک روی کادر تایپ (ذخیره selector)
    sendButton --> Inactive: کلیک روی دکمه ارسال (ذخیره + attachChatObserver)
    chatContainer --> Inactive: Esc
    chatInput --> Inactive: Esc
    sendButton --> Inactive: Esc
```

---

## ۶. مدل داده (`chrome.storage.local`)

```mermaid
erDiagram
    STORAGE ||--|| SETTINGS : "key: settings"
    STORAGE ||--o{ CHAT_LOG_ENTRY : "key: chatLogs (max 2000)"
    SETTINGS ||--o{ REPLY_RULE : "rules[]"
    SETTINGS ||--|| SELECTORS : "selectors"

    SETTINGS {
        string studentName
        string[] professorKeywords
        boolean keepAliveEnabled
        boolean autoReconnectEnabled
        boolean autoReplyEnabled
        boolean aiReplyEnabled
        boolean safeMode
        number replyDelayMinSec
        number replyDelayMaxSec
        number cooldownSec
        boolean alertEnabled
        boolean alertSoundEnabled
        string[] alertKeywords
        boolean recordAudioOnly
        string aiProvider "gemini | openai"
        string aiApiKey
        string aiModel
        string aiBaseUrl
        string aiSystemPrompt
        boolean telegramEnabled
        string telegramBotToken
        string telegramChatId
    }

    REPLY_RULE {
        string id
        string name
        boolean enabled
        string[] keywords
        string reply
        boolean onlyProfessor
    }

    SELECTORS {
        string chatContainer
        string chatMessage "در collectMessageNodes (content.js) پشتیبانی و در Options حفظ می‌شود"
        string chatInput
        string sendButton
    }

    CHAT_LOG_ENTRY {
        string time "fa-IR local time"
        string sender
        string text
    }
```

---

> علاوه بر `chrome.storage.local`، وضعیت ضبط (`recordingState`) در `chrome.storage.session` (با fallback به `chrome.storage.local`) ذخیره می‌شود تا در برابر توقف موقت Service Worker مقاوم بماند (`TASK-102`).

## ۷. پروتکل پیام‌رسانی (Message Contract)

| `type` | فرستنده | گیرنده | فیلدهای ورودی | پاسخ |
| --- | --- | --- | --- | --- |
| `GET_SETTINGS` | Content | Background | — | `{ ok: true, settings }` |
| `GET_RECORDING_STATE` | Popup, Content | Background | — | `{ ok: true, recordingState }` |
| `START_RECORDING_REQUEST` | Popup, Content | Background | `tabId?`, `audioOnly?` | `{ ok, recordingState \| error }` |
| `STOP_RECORDING_REQUEST` | Popup, Content | Background | — | `{ ok, recordingState?, error? }` |
| `DOWNLOAD_RECORDING` | Offscreen | Background | `url`, `audioOnly` | `{ ok: true }` |
| `AI_GENERATE_REPLY` | Content, Popup | Background | `prompt?`, `recentMessages`, `mode` (`"reply" \| "summary"`) | `{ ok, text \| error }` |
| `SHOW_NOTIFICATION` | Content | Background | `title`, `message`, `sendTelegram` | `{ ok: true, telegramOk?, telegramError? }` |
| `APPEND_CHAT_LOG` | Content | Background | `entry: { time, sender, text }` | `{ ok: true, count }` |
| `EXPORT_CHAT_LOGS` | Popup | Background | `format` (`"txt" \| "json"`) | `{ ok: true, count }` |
| `CLEAR_CHAT_LOGS` | Options | Background | — | `{ ok: true }` |
| `START_RECORDING` | Background | Offscreen (`target: "offscreen"`) | `streamId`, `audioOnly` | `{ ok \| error }` |
| `STOP_RECORDING` | Background | Offscreen (`target: "offscreen"`) | — | `{ ok: true }` |
| `REVOKE_BLOB_URL` | Background | Offscreen (`target: "offscreen"`) | `url` | `{ ok: true }` |
| `RECORDING_STATUS` | Background | Content (`tabs.sendMessage`) | `recordingState` | `{ ok: true }` |
| `SEND_QUICK_CHAT` | Popup | Content (`tabs.sendMessage`) | `text` | `{ ok }` |
| `START_DOM_PICKER` | Popup | Content (`tabs.sendMessage`) | — | `{ ok: true }` |

---

## ۸. جدول مجوزهای `manifest.json`

| مجوز | کاربرد فعلی | وضعیت |
| --- | --- | --- |
| `storage` | ذخیره `settings` و `chatLogs` | لازم |
| `activeTab` | صدور `streamId` ضبط تب هنگام کلیک کاربر | لازم |
| `tabs` | پیدا کردن تب فعال، ارسال پیام به تب، شنود بسته شدن تب | لازم |
| `tabCapture` | دریافت استریم صوتی/تصویری تب کلاس | لازم |
| `offscreen` | ایجاد صفحه مخفی برای `MediaRecorder` | لازم |
| `downloads` | دانلود `.webm` و فایل تاریخچه چت | لازم |
| `notifications` | اعلان دسکتاپ برای هشدار حضور/کوئیز | لازم |
| `host_permissions: https://vc.sharif.edu/*` | دسترسی به کلاس‌های دانشگاه شریف | لازم |
| `host_permissions: https://*.skyroom.online/*` | دسترسی به اسکای‌روم | لازم |
| `host_permissions: generativelanguage.googleapis.com` | Gemini API | لازم |
| `host_permissions: api.openai.com` | OpenAI API | لازم |
| `host_permissions: api.telegram.org` | Telegram Bot API | لازم |
| `optional_host_permissions: https://*/*` | درخواست اختیاری دسترسی هنگام تنظیم `aiBaseUrl` سفارشی در Options | لازم |

---

## ۹. بدهی فنی و ریسک‌های شناخته‌شده (قبل از تعمیرات)

1. ~~**عدم تطابق دامنه (`TASK-101`):**~~ *(حل‌شده در فاز ۱ — `manifest.json` و `popup.js` هر دو دامنه را پشتیبانی می‌کنند.)*
2. ~~**State غیرپایدار در MV3 (`TASK-102`):**~~ *(حل‌شده در فاز ۱ — `recordingState` در `chrome.storage.session` با fallback به `local` ذخیره و با `hasOffscreenDocument` همگام‌سازی می‌شود.)*
3. ~~**برش ۱۲ پیام در خلاصه‌سازی (`TASK-201`):**~~ *(حل‌شده در فاز ۲ — `buildContextLines` تا ۸۰ پیام / ۱۲٬۰۰۰ کاراکتر در حالت `summary` نگه می‌دارد.)*
4. ~~**مرگ خاموش `chatObserver` (`TASK-202`):**~~ *(حل‌شده در فاز ۲ — `ensureChatObserver` اتصال و `isConnected` بودن `observedContainer` را بررسی می‌کند.)*
5. ~~**نقص کول‌داون و هم‌زمانی AI (`TASK-204`):**~~ *(حل‌شده در فاز ۲ — `isReplyPending`، `isAiRequestInFlight` و `proposeOrScheduleReply` اضافه شدند.)*
6. ~~**نشت `AudioContext` (`TASK-205`):**~~ *(حل‌شده در فاز ۲ — `alertAudioCtx` مشترک و بازیابی‌شونده جایگزین شد.)*
7. ~~**Shallow merge و حذف `chatMessage` (`TASK-206`):**~~ *(حل‌شده در فاز ۲ — `mergeSettings` در `defaults.js` اضافه شد و `options.js` کلید `chatMessage` را حفظ می‌کند.)*
8. ~~**کلید API در URL و توابع منسوخ (`TASK-302`, `TASK-303`):**~~ *(حل‌شده در فاز ۳ — هدر `x-goog-api-key` و `utf8ToBase64` مبتنی بر `TextEncoder` جایگزین شدند.)*
9. ~~**عدم بررسی خطای تلگرام (`TASK-304`):**~~ *(حل‌شده در فاز ۳ — `encodeURIComponent`، بررسی `res.ok` / `data.ok`، `redactSecret` و `console.warn` اضافه شدند.)*
