(() => {
  if (window.__SCA_INITIALIZED__) return;
  window.__SCA_INITIALIZED__ = true;

  const DEDUP_WINDOW_MS = 10000;
  const MAX_RECENT_FINGERPRINTS = 500;
  const DEFAULT_SELECTORS = {
    chatContainer: "",
    chatMessage: "",
    chatInput: "",
    sendButton: ""
  };

  let settings = null;
  let recordingState = { isRecording: false };
  let lastReplyAt = 0;
  let isReplyPending = false;
  let isAiRequestInFlight = false;
  let pendingReplyTimer = null;
  let processedNodes = new WeakSet();
  let recentFingerprints = new Map();
  let recentMessages = [];
  let pendingDraft = null;
  let chatObserver = null;
  let observedContainer = null;
  let alertAudioCtx = null;
  let keepAliveTimer = null;
  let reconnectTimer = null;
  let pickerStep = null; // "chatContainer" | "chatInput" | "sendButton"
  let hoveredEl = null;

  function normalizeContentSettings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      ...src,
      selectors: {
        ...DEFAULT_SELECTORS,
        ...(src.selectors && typeof src.selectors === "object" ? src.selectors : {})
      }
    };
  }

  // سلکتورهای پیش‌فرض چندگانه برای سازگاری با نسخه‌های مختلف اسکای‌روم
  const FALLBACK_SELECTORS = {
    chatContainer: [
      ".chat-messages",
      ".messages-list",
      "[class*='chat'][class*='list']",
      "[class*='chat'][class*='body']",
      "[class*='message'][class*='container']",
      "#chat-messages",
      ".sr-chat-messages"
    ],
    chatInput: [
      "textarea[class*='chat']",
      "input[class*='chat']",
      "[contenteditable='true'][class*='chat']",
      "textarea[placeholder*='پیام']",
      "input[placeholder*='پیام']",
      "textarea[placeholder*='بنویسید']",
      ".chat-input textarea",
      ".chat-input input"
    ],
    sendButton: [
      "button[class*='send']",
      "[class*='chat'] button[type='submit']",
      "button[title*='ارسال']",
      "button[aria-label*='ارسال']",
      ".chat-send-btn",
      "[class*='send-btn']"
    ]
  };

  function queryFirst(customSelector, fallbacks) {
    if (customSelector) {
      try {
        const el = document.querySelector(customSelector);
        if (el) return el;
      } catch (_) {}
    }
    for (const sel of fallbacks) {
      try {
        const el = document.querySelector(sel);
        if (el) return el;
      } catch (_) {}
    }
    return null;
  }

  function buildCssPath(el) {
    if (!el || el.nodeType !== 1) return "";
    if (el.id) return `#${CSS.escape(el.id)}`;
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && parts.length < 4) {
      let part = cur.tagName.toLowerCase();
      if (cur.classList && cur.classList.length > 0) {
        const cls = Array.from(cur.classList)
          .filter((c) => !c.startsWith("sca-"))
          .slice(0, 2)
          .map((c) => `.${CSS.escape(c)}`)
          .join("");
        part += cls;
      }
      parts.unshift(part);
      cur = cur.parentElement;
    }
    return parts.join(" > ");
  }

  async function loadSettings() {
    const res = await chrome.runtime.sendMessage({ type: "GET_SETTINGS" }).catch(() => null);
    if (res?.ok && res.settings) {
      settings = normalizeContentSettings(res.settings);
    } else {
      const local = await chrome.storage.local.get("settings");
      settings = normalizeContentSettings(local.settings);
    }
    updateHudUI();
  }

  // صدای هشدار محلی با استفاده مجدد از یک AudioContext برای جلوگیری از نشت منابع
  async function playAlertTone() {
    if (!settings?.alertSoundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!alertAudioCtx || alertAudioCtx.state === "closed") {
        alertAudioCtx = new AudioCtx();
      }
      if (alertAudioCtx.state === "suspended") {
        await alertAudioCtx.resume().catch(() => {});
      }
      const now = alertAudioCtx.currentTime;
      [880, 1174, 880].forEach((freq, idx) => {
        const osc = alertAudioCtx.createOscillator();
        const gain = alertAudioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.18, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14);
        osc.connect(gain);
        gain.connect(alertAudioCtx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.15);
      });
    } catch (_) {}
  }

  // ارسال پیام در کادر چت اسکای‌روم
  function sendChatMessage(text) {
    if (!text || !text.trim()) return false;
    const inputEl = queryFirst(settings?.selectors?.chatInput, FALLBACK_SELECTORS.chatInput);
    if (!inputEl) {
      setHudStatus("کادر چت پیدا نشد. از دکمه «تنظیم المان چت» استفاده کنید.");
      return false;
    }

    inputEl.focus();
    if (inputEl.isContentEditable) {
      inputEl.textContent = text;
      inputEl.dispatchEvent(new InputEvent("input", { bubbles: true, data: text }));
    } else {
      const proto =
        inputEl.tagName === "TEXTAREA"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (setter) {
        setter.call(inputEl, text);
      } else {
        inputEl.value = text;
      }
      inputEl.dispatchEvent(new Event("input", { bubbles: true }));
      inputEl.dispatchEvent(new Event("change", { bubbles: true }));
    }

    const sendBtn = queryFirst(settings?.selectors?.sendButton, FALLBACK_SELECTORS.sendButton);
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
    } else {
      // ارسال با کلید Enter
      const enterEvt = new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true
      });
      inputEl.dispatchEvent(enterEvt);
    }

    lastReplyAt = Date.now();
    setHudStatus(`پیام ارسال شد: «${text.slice(0, 40)}»`);
    return true;
  }

  function isProfessorSender(senderName) {
    if (!senderName) return false;
    const list = Array.isArray(settings?.professorKeywords) ? settings.professorKeywords : [];
    return list.some((kw) => kw && senderName.includes(kw));
  }

  function extractMessageData(node) {
    if (!node || node.nodeType !== 1) return null;
    const rawText = (node.innerText || node.textContent || "").trim();
    if (!rawText || rawText.length < 2) return null;

    // تلاش برای جدا کردن نام فرستنده از متن پیام
    let sender = "";
    let text = rawText;

    const senderEl = node.querySelector(
      "[class*='sender'], [class*='author'], [class*='name'], [class*='user'], strong, b"
    );
    if (senderEl) {
      sender = (senderEl.innerText || senderEl.textContent || "").trim();
      if (sender && rawText.startsWith(sender)) {
        text = rawText.slice(sender.length).replace(/^[:\-\s]+/, "").trim() || rawText;
      } else if (rawText.includes("\n")) {
        const lines = rawText.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length >= 2 && sender && lines[0].includes(sender)) {
          text = lines.slice(1).join(" ");
        }
      }
    } else if (rawText.includes("\n")) {
      const lines = rawText.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length >= 2) {
        sender = lines[0];
        text = lines.slice(1).join(" ");
      }
    }

    // نادیده گرفتن پیام‌های خود کاربر
    if (settings?.studentName && sender.includes(settings.studentName)) {
      return { sender, text, isSelf: true };
    }
    return { sender, text, isSelf: false };
  }

  function isDuplicateFingerprint(fingerprint, now) {
    const prevAt = recentFingerprints.get(fingerprint);
    if (prevAt && now - prevAt < DEDUP_WINDOW_MS) {
      return true;
    }
    recentFingerprints.delete(fingerprint);
    recentFingerprints.set(fingerprint, now);
    if (recentFingerprints.size > MAX_RECENT_FINGERPRINTS) {
      const oldestKey = recentFingerprints.keys().next().value;
      recentFingerprints.delete(oldestKey);
    }
    return false;
  }

  function collectMessageNodes(addedNode) {
    const customMsgSel = settings?.selectors?.chatMessage?.trim();
    if (!customMsgSel) return [addedNode];
    const matched = [];
    try {
      if (addedNode.matches?.(customMsgSel)) matched.push(addedNode);
      if (addedNode.querySelectorAll) {
        for (const el of addedNode.querySelectorAll(customMsgSel)) {
          matched.push(el);
        }
      }
    } catch (_) {
      return [addedNode];
    }
    return matched;
  }

  async function handleIncomingMessage(msg) {
    const now = Date.now();
    const fingerprint = `${msg.sender}|${msg.text}`.slice(0, 180);
    if (isDuplicateFingerprint(fingerprint, now)) return;

    const entry = {
      time: new Date().toLocaleTimeString("fa-IR"),
      sender: msg.sender || "کاربر",
      text: msg.text
    };
    recentMessages.push(entry);
    if (recentMessages.length > 50) recentMessages.shift();

    chrome.runtime.sendMessage({ type: "APPEND_CHAT_LOG", entry }).catch(() => {});

    if (msg.isSelf || !settings) return;

    const lowerText = msg.text.toLowerCase();

    // ۱. بررسی کلیدواژه‌های هشدار و نام دانشجو
    if (settings.alertEnabled) {
      const alertWords = [...(settings.alertKeywords || [])];
      if (settings.studentName) alertWords.push(settings.studentName);
      const matchedAlert = alertWords.find(
        (kw) => kw && lowerText.includes(kw.toLowerCase())
      );
      if (matchedAlert) {
        playAlertTone();
        chrome.runtime.sendMessage({
          type: "SHOW_NOTIFICATION",
          title: `هشدار کلاس (${matchedAlert})`,
          message: `${entry.sender}: ${entry.text}`,
          sendTelegram: true
        }).catch(() => {});
        setHudStatus(`هشدار «${matchedAlert}» از ${entry.sender}`);
      }
    }

    // ۲. بررسی کول‌داون و قفل درخواست‌های در حال انتظار
    const cooldownMs = (settings.cooldownSec ?? 45) * 1000;
    if (isReplyPending || isAiRequestInFlight || now - lastReplyAt < cooldownMs) return;

    // ۳. قوانین پاسخ خودکار بر اساس کلیدواژه
    if (settings.autoReplyEnabled && Array.isArray(settings.rules)) {
      for (const rule of settings.rules) {
        if (!rule.enabled) continue;
        if (rule.onlyProfessor && !isProfessorSender(entry.sender)) continue;
        const hit = (rule.keywords || []).some(
          (kw) => kw && lowerText.includes(kw.toLowerCase())
        );
        if (hit && rule.reply) {
          proposeOrScheduleReply(rule.reply, `قانون: ${rule.name}`);
          return;
        }
      }
    }

    // ۴. پاسخ هوشمند با هوش مصنوعی (وقتی سوال مطرح شود یا از سمت استاد باشد)
    if (settings.aiReplyEnabled && settings.aiApiKey) {
      const looksLikeQuestion =
        entry.text.includes("؟") ||
        entry.text.includes("?") ||
        isProfessorSender(entry.sender);

      if (looksLikeQuestion && entry.text.length >= 6) {
        isAiRequestInFlight = true;
        try {
          setHudStatus("در حال آماده‌سازی پاسخ هوشمند...");
          const aiRes = await chrome.runtime.sendMessage({
            type: "AI_GENERATE_REPLY",
            prompt: `${entry.sender}: ${entry.text}`,
            recentMessages,
            mode: "reply"
          });
          if (aiRes?.ok && aiRes.text) {
            proposeOrScheduleReply(aiRes.text, `پاسخ پیشنهادی به ${entry.sender}`);
          } else {
            setHudStatus(aiRes?.error || "خطا در تولید پاسخ هوشمند");
          }
        } catch (err) {
          setHudStatus(err?.message || "خطا در ارتباط با دستیار هوشمند");
        } finally {
          isAiRequestInFlight = false;
        }
      }
    }
  }

  function proposeOrScheduleReply(replyText, reason) {
    if (settings?.safeMode) {
      lastReplyAt = Date.now();
      showDraftReply(replyText, reason);
      return;
    }

    const rawMin = Number(settings?.replyDelayMinSec ?? 2);
    const rawMax = Number(settings?.replyDelayMaxSec ?? 5);
    const minMs = Math.max(0, Math.min(rawMin, rawMax)) * 1000;
    const maxMs = Math.max(minMs, Math.max(rawMin, rawMax) * 1000);
    const delay = Math.floor(minMs + Math.random() * Math.max(500, maxMs - minMs));

    if (pendingReplyTimer) clearTimeout(pendingReplyTimer);
    isReplyPending = true;
    lastReplyAt = Date.now();
    setHudStatus(`${reason} — ارسال تا ${Math.round(delay / 1000)} ثانیه دیگر...`);
    pendingReplyTimer = setTimeout(() => {
      pendingReplyTimer = null;
      isReplyPending = false;
      sendChatMessage(replyText);
    }, delay);
  }

  // مشاهده‌گر چت اسکای‌روم
  function attachChatObserver() {
    if (chatObserver) {
      chatObserver.disconnect();
      chatObserver = null;
    }
    observedContainer = null;

    const container = queryFirst(
      settings?.selectors?.chatContainer,
      FALLBACK_SELECTORS.chatContainer
    );

    if (!container) {
      setHudStatus("در انتظار باز شدن پنل چت اسکای‌روم...");
      return false;
    }

    observedContainer = container;
    setHudStatus("متصل به چت اسکای‌روم ✓");
    chatObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const addedNode of m.addedNodes) {
          if (addedNode.nodeType !== 1) continue;
          const candidates = collectMessageNodes(addedNode);
          for (const node of candidates) {
            if (processedNodes.has(node)) continue;
            processedNodes.add(node);
            const msg = extractMessageData(node);
            if (msg) handleIncomingMessage(msg);
          }
        }
      }
    });

    chatObserver.observe(container, { childList: true, subtree: true });
    return true;
  }

  function ensureChatObserver() {
    const currentContainer = queryFirst(
      settings?.selectors?.chatContainer,
      FALLBACK_SELECTORS.chatContainer
    );
    if (
      !chatObserver ||
      !observedContainer?.isConnected ||
      (currentContainer && currentContainer !== observedContainer)
    ) {
      attachChatObserver();
    }
  }

  // حفظ اتصال و جلوگیری از خروج خودکار
  function startKeepAliveAndReconnect() {
    if (keepAliveTimer) clearInterval(keepAliveTimer);
    if (reconnectTimer) clearInterval(reconnectTimer);

    keepAliveTimer = setInterval(() => {
      ensureChatObserver();
      if (!settings?.keepAliveEnabled) return;
      document.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 5, clientY: 5 }));
    }, 25000);

    reconnectTimer = setInterval(() => {
      if (!settings?.autoReconnectEnabled) return;
      const buttons = Array.from(document.querySelectorAll("button, a"));
      const retryBtn = buttons.find((b) => {
        const txt = (b.innerText || "").trim();
        return (
          txt.includes("تلاش مجدد") ||
          txt.includes("اتصال مجدد") ||
          txt.toLowerCase().includes("reconnect") ||
          txt.toLowerCase().includes("retry")
        );
      });
      if (retryBtn && retryBtn.offsetParent !== null) {
        retryBtn.click();
        setHudStatus("اتصال قطع شده بود — تلاش خودکار برای اتصال مجدد...");
      }
    }, 8000);
  }

  // انتخابگر بصری المان‌های چت (برای مواقعی که اسکای‌روم ساختار DOM را تغییر می‌دهد)
  function startDomPicker() {
    pickerStep = "chatContainer";
    setHudStatus("۱/۳: روی کادر لیست پیام‌های چت کلیک کنید (Esc برای لغو)");
    document.addEventListener("mouseover", onPickerHover, true);
    document.addEventListener("click", onPickerClick, true);
    document.addEventListener("keydown", onPickerKeydown, true);
  }

  function stopDomPicker() {
    pickerStep = null;
    if (hoveredEl) {
      hoveredEl.classList.remove("sca-picker-highlight");
      hoveredEl = null;
    }
    document.removeEventListener("mouseover", onPickerHover, true);
    document.removeEventListener("click", onPickerClick, true);
    document.removeEventListener("keydown", onPickerKeydown, true);
  }

  function onPickerHover(e) {
    if (e.target.closest("#sca-hud")) return;
    if (hoveredEl) hoveredEl.classList.remove("sca-picker-highlight");
    hoveredEl = e.target;
    hoveredEl.classList.add("sca-picker-highlight");
  }

  async function onPickerClick(e) {
    if (e.target.closest("#sca-hud")) return;
    e.preventDefault();
    e.stopPropagation();

    const selector = buildCssPath(e.target);
    settings.selectors = { ...DEFAULT_SELECTORS, ...(settings.selectors || {}) };
    settings.selectors[pickerStep] = selector;
    await chrome.storage.local.set({ settings });

    if (pickerStep === "chatContainer") {
      pickerStep = "chatInput";
      setHudStatus("۲/۳: حالا روی کادر تایپ پیام کلیک کنید");
    } else if (pickerStep === "chatInput") {
      pickerStep = "sendButton";
      setHudStatus("۳/۳: حالا روی دکمه ارسال پیام کلیک کنید");
    } else {
      stopDomPicker();
      attachChatObserver();
      setHudStatus("المان‌های چت با موفقیت ذخیره شدند ✓");
    }
  }

  function onPickerKeydown(e) {
    if (e.key === "Escape") {
      stopDomPicker();
      setHudStatus("انتخابگر المان لغو شد.");
    }
  }

  // ساخت پنل شناور داخل صفحه اسکای‌روم
  function createHud() {
    const hud = document.createElement("div");
    hud.id = "sca-hud";
    hud.innerHTML = `
      <div class="sca-pill">
        <div class="sca-header" id="sca-drag-handle">
          <div class="sca-title">
            <span class="sca-dot" id="sca-status-dot"></span>
            <span>دستیار اسکای‌روم</span>
          </div>
          <button class="sca-collapse-btn" id="sca-collapse-btn" title="جمع/باز کردن">−</button>
        </div>
        <div class="sca-body">
          <div class="sca-status-text" id="sca-status-text">آماده به کار...</div>
          <div class="sca-draft-box" id="sca-draft-box">
            <div class="sca-draft-text" id="sca-draft-text"></div>
            <div class="sca-row">
              <button class="sca-btn success" id="sca-draft-send">ارسال</button>
              <button class="sca-btn" id="sca-draft-dismiss">لغو</button>
            </div>
          </div>
          <div class="sca-row">
            <button class="sca-btn primary" id="sca-rec-btn">⏺ شروع ضبط</button>
            <button class="sca-btn" id="sca-auto-btn">پاسخ خودکار: خاموش</button>
          </div>
          <div class="sca-row">
            <button class="sca-btn" id="sca-quick-hazer">ارسال «حاضر»</button>
            <button class="sca-btn" id="sca-picker-btn">تنظیم المان چت</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(hud);

    // قابلیت جابجایی پنل شناور
    const handle = hud.querySelector("#sca-drag-handle");
    let dragging = false, offsetX = 0, offsetY = 0;
    handle.addEventListener("mousedown", (e) => {
      if (e.target.id === "sca-collapse-btn") return;
      dragging = true;
      const rect = hud.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
    });
    document.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      hud.style.left = `${Math.max(6, e.clientX - offsetX)}px`;
      hud.style.top = `${Math.max(6, e.clientY - offsetY)}px`;
      hud.style.bottom = "auto";
    });
    document.addEventListener("mouseup", () => {
      dragging = false;
    });

    hud.querySelector("#sca-collapse-btn").addEventListener("click", () => {
      hud.classList.toggle("collapsed");
      hud.querySelector("#sca-collapse-btn").textContent = hud.classList.contains("collapsed")
        ? "+"
        : "−";
    });

    hud.querySelector("#sca-rec-btn").addEventListener("click", async () => {
      if (recordingState.isRecording) {
        await chrome.runtime.sendMessage({ type: "STOP_RECORDING_REQUEST" });
      } else {
        const res = await chrome.runtime.sendMessage({ type: "START_RECORDING_REQUEST" });
        if (!res?.ok) setHudStatus(res?.error || "خطا در ضبط");
      }
    });

    hud.querySelector("#sca-auto-btn").addEventListener("click", async () => {
      settings.autoReplyEnabled = !settings.autoReplyEnabled;
      await chrome.storage.local.set({ settings });
      updateHudUI();
    });

    hud.querySelector("#sca-quick-hazer").addEventListener("click", () => {
      sendChatMessage("حاضر استاد");
    });

    hud.querySelector("#sca-picker-btn").addEventListener("click", () => {
      startDomPicker();
    });

    hud.querySelector("#sca-draft-send").addEventListener("click", () => {
      if (pendingDraft) {
        sendChatMessage(pendingDraft);
        hideDraftReply();
      }
    });

    hud.querySelector("#sca-draft-dismiss").addEventListener("click", () => {
      hideDraftReply();
    });
  }

  function showDraftReply(text, reason) {
    pendingDraft = text;
    const box = document.getElementById("sca-draft-box");
    const txt = document.getElementById("sca-draft-text");
    if (box && txt) {
      txt.textContent = `${reason}: «${text}»`;
      box.classList.add("visible");
    }
    playAlertTone();
  }

  function hideDraftReply() {
    pendingDraft = null;
    const box = document.getElementById("sca-draft-box");
    if (box) box.classList.remove("visible");
  }

  function setHudStatus(text) {
    const el = document.getElementById("sca-status-text");
    if (el) el.textContent = text;
  }

  function updateHudUI() {
    const dot = document.getElementById("sca-status-dot");
    const recBtn = document.getElementById("sca-rec-btn");
    const autoBtn = document.getElementById("sca-auto-btn");
    if (dot) dot.classList.toggle("rec", Boolean(recordingState.isRecording));
    if (recBtn) {
      recBtn.textContent = recordingState.isRecording ? "⏹ توقف ضبط" : "⏺ شروع ضبط";
      recBtn.className = recordingState.isRecording ? "sca-btn danger" : "sca-btn primary";
    }
    if (autoBtn) {
      autoBtn.textContent = settings?.autoReplyEnabled
        ? "پاسخ خودکار: روشن"
        : "پاسخ خودکار: خاموش";
      autoBtn.className = settings?.autoReplyEnabled ? "sca-btn success" : "sca-btn";
    }
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "RECORDING_STATUS") {
      recordingState = msg.recordingState || { isRecording: false };
      updateHudUI();
      sendResponse({ ok: true });
    } else if (msg.type === "SEND_QUICK_CHAT") {
      const ok = sendChatMessage(msg.text);
      sendResponse({ ok });
    } else if (msg.type === "START_DOM_PICKER") {
      startDomPicker();
      sendResponse({ ok: true });
    }
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.settings) {
      const prevSelectors = settings?.selectors || DEFAULT_SELECTORS;
      settings = normalizeContentSettings(changes.settings.newValue);
      updateHudUI();
      if (
        prevSelectors.chatContainer !== settings.selectors.chatContainer ||
        prevSelectors.chatMessage !== settings.selectors.chatMessage
      ) {
        ensureChatObserver();
      }
    }
  });

  // شروع اجرا
  createHud();
  loadSettings().then(async () => {
    const rec = await chrome.runtime.sendMessage({ type: "GET_RECORDING_STATE" }).catch(() => null);
    if (rec?.recordingState) {
      recordingState = rec.recordingState;
      updateHudUI();
    }
    attachChatObserver();
    startKeepAliveAndReconnect();
  });
})();
