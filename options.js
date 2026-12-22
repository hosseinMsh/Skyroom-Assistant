import { DEFAULT_AI_MODELS, DEFAULT_SETTINGS, mergeSettings } from "./defaults.js";
import {
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_OPENAI_ORIGIN,
  MESSAGE_TYPES
} from "./shared/constants.js";
import {
  getDefaultModel,
  parseBoundedNumber,
  validateAndNormalizeBaseUrl,
  validateRules
} from "./shared/logic.js";

const $ = (id) => document.getElementById(id);
const KNOWN_DEFAULT_MODELS = new Set(Object.values(DEFAULT_AI_MODELS));

function setSaveStatus(message, isError = false) {
  const el = $("save-status");
  el.style.color = isError ? "#f87171" : "#4ade80";
  el.textContent = message;
}

async function ensureCustomHostPermission(origin) {
  if (origin === DEFAULT_OPENAI_ORIGIN) return true;
  if (!chrome.permissions?.contains || !chrome.permissions?.request) return true;
  const pattern = `${origin}/*`;
  const hasPermission = await chrome.permissions.contains({ origins: [pattern] });
  if (hasPermission) return true;
  return chrome.permissions.request({ origins: [pattern] });
}

function populateForm(s) {
  const normalized = mergeSettings(s);
  const provider = normalized.aiProvider || "gemini";
  const defaultModel = getDefaultModel(provider);

  $("studentName").value = normalized.studentName || "";
  $("cooldownSec").value = normalized.cooldownSec ?? 45;
  $("alertKeywords").value = (normalized.alertKeywords || []).join("، ");
  $("professorKeywords").value = (normalized.professorKeywords || []).join("، ");
  $("keepAliveEnabled").checked = Boolean(normalized.keepAliveEnabled);
  $("autoReconnectEnabled").checked = Boolean(normalized.autoReconnectEnabled);
  $("replyDelayMinSec").value = normalized.replyDelayMinSec ?? 2;
  $("replyDelayMaxSec").value = normalized.replyDelayMaxSec ?? 5;
  $("aiProvider").value = provider;
  $("aiModel").value = normalized.aiModel || defaultModel;
  $("aiModel").placeholder = defaultModel;
  $("aiApiKey").value = normalized.aiApiKey || "";
  $("aiBaseUrl").value = normalized.aiBaseUrl || DEFAULT_OPENAI_BASE_URL;
  $("aiSystemPrompt").value = normalized.aiSystemPrompt || DEFAULT_SETTINGS.aiSystemPrompt;
  $("rulesJson").value = JSON.stringify(normalized.rules || DEFAULT_SETTINGS.rules, null, 2);
  $("telegramEnabled").checked = Boolean(normalized.telegramEnabled);
  $("telegramBotToken").value = normalized.telegramBotToken || "";
  $("telegramChatId").value = normalized.telegramChatId || "";
  $("selChatContainer").value = normalized.selectors.chatContainer || "";
  $("selChatInput").value = normalized.selectors.chatInput || "";
  $("selSendButton").value = normalized.selectors.sendButton || "";
}

async function init() {
  const { settings } = await chrome.storage.local.get("settings");
  populateForm(mergeSettings(settings));

  $("aiProvider").addEventListener("change", () => {
    const nextProvider = $("aiProvider").value;
    const nextDefault = getDefaultModel(nextProvider);
    $("aiModel").placeholder = nextDefault;
    const currentModel = $("aiModel").value.trim();
    if (!currentModel || KNOWN_DEFAULT_MODELS.has(currentModel)) {
      $("aiModel").value = nextDefault;
    }
  });

  $("save-btn").addEventListener("click", async () => {
    let parsedRules;
    try {
      parsedRules = JSON.parse($("rulesJson").value);
    } catch (err) {
      setSaveStatus("خطا در فرمت JSON قوانین: " + err.message, true);
      return;
    }

    const rulesError = validateRules(parsedRules);
    if (rulesError) {
      setSaveStatus(rulesError, true);
      return;
    }

    const cooldownRes = parseBoundedNumber($("cooldownSec").value, {
      min: 5,
      max: 600,
      label: "کول‌داون"
    });
    if (!cooldownRes.ok) {
      setSaveStatus(cooldownRes.error, true);
      return;
    }

    const minDelayRes = parseBoundedNumber($("replyDelayMinSec").value, {
      min: 1,
      max: 30,
      label: "حداقل تاخیر"
    });
    if (!minDelayRes.ok) {
      setSaveStatus(minDelayRes.error, true);
      return;
    }

    const maxDelayRes = parseBoundedNumber($("replyDelayMaxSec").value, {
      min: 1,
      max: 60,
      label: "حداکثر تاخیر"
    });
    if (!maxDelayRes.ok) {
      setSaveStatus(maxDelayRes.error, true);
      return;
    }

    if (minDelayRes.value > maxDelayRes.value) {
      setSaveStatus("حداقل تاخیر نباید از حداکثر تاخیر بیشتر باشد.", true);
      return;
    }

    const aiProvider = $("aiProvider").value;
    const baseUrlRes = validateAndNormalizeBaseUrl($("aiBaseUrl").value);
    if (!baseUrlRes.ok) {
      setSaveStatus(baseUrlRes.error, true);
      return;
    }

    if (aiProvider === "openai") {
      const granted = await ensureCustomHostPermission(baseUrlRes.origin);
      if (!granted) {
        setSaveStatus(
          `اجازه دسترسی به دامنه ${baseUrlRes.origin} تایید نشد؛ تنظیمات ذخیره نشدند.`,
          true
        );
        return;
      }
    }

    const existing = mergeSettings((await chrome.storage.local.get("settings")).settings);
    const updated = mergeSettings({
      ...existing,
      studentName: $("studentName").value.trim(),
      cooldownSec: cooldownRes.value,
      alertKeywords: $("alertKeywords")
        .value.split(/[,،]/)
        .map((x) => x.trim())
        .filter(Boolean),
      professorKeywords: $("professorKeywords")
        .value.split(/[,،]/)
        .map((x) => x.trim())
        .filter(Boolean),
      keepAliveEnabled: $("keepAliveEnabled").checked,
      autoReconnectEnabled: $("autoReconnectEnabled").checked,
      replyDelayMinSec: minDelayRes.value,
      replyDelayMaxSec: maxDelayRes.value,
      aiProvider,
      aiModel: $("aiModel").value.trim() || getDefaultModel(aiProvider),
      aiApiKey: $("aiApiKey").value.trim(),
      aiBaseUrl: baseUrlRes.value,
      aiSystemPrompt: $("aiSystemPrompt").value.trim(),
      rules: parsedRules,
      telegramEnabled: $("telegramEnabled").checked,
      telegramBotToken: $("telegramBotToken").value.trim(),
      telegramChatId: $("telegramChatId").value.trim(),
      selectors: {
        ...existing.selectors,
        chatContainer: $("selChatContainer").value.trim(),
        chatInput: $("selChatInput").value.trim(),
        sendButton: $("selSendButton").value.trim()
      }
    });

    await chrome.storage.local.set({ settings: updated });
    setSaveStatus("تنظیمات با موفقیت ذخیره شد ✓");
  });

  $("reset-btn").addEventListener("click", async () => {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
    populateForm(DEFAULT_SETTINGS);
    setSaveStatus("تنظیمات به حالت پیش‌فرض بازگشت.");
  });

  $("clear-logs-btn").addEventListener("click", async () => {
    await chrome.runtime.sendMessage({ type: MESSAGE_TYPES.CLEAR_CHAT_LOGS });
    setSaveStatus("تاریخچه چت پاک شد.");
  });
}

init();
