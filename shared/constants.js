// ثابت‌های مشترک افزونه دستیار هوشمند اسکای‌روم (ES Module)

export const SUPPORTED_CLASS_HOSTS = {
  exact: ["vc.sharif.edu"],
  wildcardSuffixes: ["skyroom.online"]
};

export const DEFAULT_AI_MODELS = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini"
};

export const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_OPENAI_ORIGIN = "https://api.openai.com";

export const DEFAULT_PROFESSOR_KEYWORDS = [
  "استاد",
  "دکتر",
  "مهندس",
  "مدرس",
  "ارائه‌دهنده",
  "اپراتور"
];

export const DEFAULT_SELECTORS = {
  chatContainer: "",
  chatMessage: "",
  chatInput: "",
  sendButton: ""
};

export const MAX_REPLY_MESSAGES = 12;
export const MAX_SUMMARY_MESSAGES = 80;
export const MAX_SUMMARY_CHARS = 12000;
export const MAX_CHAT_LOG_ENTRIES = 2000;

export const MESSAGE_TYPES = {
  GET_SETTINGS: "GET_SETTINGS",
  GET_RECORDING_STATE: "GET_RECORDING_STATE",
  START_RECORDING_REQUEST: "START_RECORDING_REQUEST",
  STOP_RECORDING_REQUEST: "STOP_RECORDING_REQUEST",
  DOWNLOAD_RECORDING: "DOWNLOAD_RECORDING",
  AI_GENERATE_REPLY: "AI_GENERATE_REPLY",
  SHOW_NOTIFICATION: "SHOW_NOTIFICATION",
  APPEND_CHAT_LOG: "APPEND_CHAT_LOG",
  EXPORT_CHAT_LOGS: "EXPORT_CHAT_LOGS",
  CLEAR_CHAT_LOGS: "CLEAR_CHAT_LOGS",
  // Offscreen
  START_RECORDING: "START_RECORDING",
  STOP_RECORDING: "STOP_RECORDING",
  REVOKE_BLOB_URL: "REVOKE_BLOB_URL",
  // Content script
  RECORDING_STATUS: "RECORDING_STATUS",
  SEND_QUICK_CHAT: "SEND_QUICK_CHAT",
  START_DOM_PICKER: "START_DOM_PICKER"
};
