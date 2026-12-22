import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_AI_MODELS,
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_OPENAI_ORIGIN,
  DEFAULT_PROFESSOR_KEYWORDS
} from "../shared/constants.js";
import {
  buildContextLines,
  getDefaultModel,
  isSupportedClassUrl,
  mergeSettings,
  parseBoundedNumber,
  redactSecret,
  validateAndNormalizeBaseUrl,
  validateRules
} from "../shared/logic.js";
import { DEFAULT_SETTINGS, mergeSettings as mergeDefaultSettings } from "../defaults.js";

test("isSupportedClassUrl matches only HTTPS allowed hosts", () => {
  assert.equal(isSupportedClassUrl("https://vc.sharif.edu/ch/math"), true);
  assert.equal(isSupportedClassUrl("https://VC.SHARIF.EDU/ch/math"), true);
  assert.equal(isSupportedClassUrl("https://skyroom.online/ch/room"), true);
  assert.equal(isSupportedClassUrl("https://www.skyroom.online/ch/room"), true);
  assert.equal(isSupportedClassUrl("https://a.b.skyroom.online/"), true);

  assert.equal(isSupportedClassUrl("http://vc.sharif.edu/ch/math"), false);
  assert.equal(isSupportedClassUrl("https://evil.com/?q=skyroom.online"), false);
  assert.equal(isSupportedClassUrl("https://evil-skyroom.online/"), false);
  assert.equal(isSupportedClassUrl("https://vc.sharif.edu.evil.com/"), false);
  assert.equal(isSupportedClassUrl("chrome://extensions"), false);
  assert.equal(isSupportedClassUrl(""), false);
  assert.equal(isSupportedClassUrl(undefined), false);
  assert.equal(isSupportedClassUrl("not-a-url"), false);
});

test("DEFAULT_SETTINGS preserves safe defaults and deep-merges selectors", () => {
  assert.equal(DEFAULT_SETTINGS.autoReplyEnabled, false);
  assert.equal(DEFAULT_SETTINGS.aiReplyEnabled, false);
  assert.equal(DEFAULT_SETTINGS.safeMode, true);
  assert.deepEqual(DEFAULT_SETTINGS.professorKeywords, DEFAULT_PROFESSOR_KEYWORDS);

  const merged = mergeDefaultSettings({
    studentName: "علی",
    selectors: { chatMessage: ".msg-item" }
  });
  assert.equal(merged.studentName, "علی");
  assert.equal(merged.selectors.chatMessage, ".msg-item");
  assert.equal(merged.selectors.chatContainer, "");
  assert.equal(merged.selectors.chatInput, "");
  assert.equal(merged.selectors.sendButton, "");

  const customMerge = mergeSettings({ a: 1, selectors: { x: "1", y: "2" } }, { selectors: { y: "3" } });
  assert.deepEqual(customMerge.selectors, { x: "1", y: "3" });
});

test("getDefaultModel maps providers accurately", () => {
  assert.equal(getDefaultModel("gemini"), DEFAULT_AI_MODELS.gemini);
  assert.equal(getDefaultModel("openai"), DEFAULT_AI_MODELS.openai);
  assert.equal(getDefaultModel("unknown"), DEFAULT_AI_MODELS.gemini);
});

test("buildContextLines separates reply (12) and summary (80, 12k char cap)", () => {
  const msgs50 = Array.from({ length: 50 }, (_, i) => ({ sender: "u", text: `m${i + 1}` }));
  const replyLines = buildContextLines(msgs50, "reply").split("\n");
  assert.equal(replyLines.length, 12);
  assert.equal(replyLines[0], "u: m39");
  assert.equal(replyLines.at(-1), "u: m50");

  const summaryLines = buildContextLines(msgs50, "summary").split("\n");
  assert.equal(summaryLines.length, 50);

  const msgs100 = Array.from({ length: 100 }, (_, i) => ({ sender: "u", text: `m${i + 1}` }));
  assert.equal(buildContextLines(msgs100, "summary").split("\n").length, 80);

  const hugeMsgs = Array.from({ length: 30 }, (_, i) => ({
    sender: "u",
    text: `m${i + 1}_` + "x".repeat(600)
  }));
  const hugeSummary = buildContextLines(hugeMsgs, "summary");
  assert.ok(hugeSummary.length <= 12000);
  assert.ok(hugeSummary.includes("m30_"));
  assert.ok(!hugeSummary.includes("m1_"));
});

test("redactSecret removes all occurrences of secret", () => {
  assert.equal(redactSecret("tok=abc and abc", "abc"), "tok=[REDACTED] and [REDACTED]");
  assert.equal(redactSecret("clean text", ""), "clean text");
});

test("parseBoundedNumber rejects empty, NaN, and out-of-range values", () => {
  assert.deepEqual(parseBoundedNumber("45", { min: 5, max: 600, label: "کول‌داون" }), {
    ok: true,
    value: 45
  });
  assert.equal(parseBoundedNumber("", { min: 5, max: 600, label: "کول‌داون" }).ok, false);
  assert.equal(parseBoundedNumber("0", { min: 5, max: 600, label: "کول‌داون" }).ok, false);
  assert.equal(parseBoundedNumber("999", { min: 5, max: 600, label: "کول‌داون" }).ok, false);
  assert.equal(parseBoundedNumber("abc", { min: 5, max: 600, label: "کول‌داون" }).ok, false);
});

test("validateRules validates default rules and catches schema errors", () => {
  assert.equal(validateRules(DEFAULT_SETTINGS.rules), null);
  assert.notEqual(validateRules({}), null);
  assert.ok(validateRules([{ name: "", enabled: true, keywords: ["a"], reply: "b" }]).includes("1"));
  assert.ok(validateRules([{ name: "ok", enabled: "yes", keywords: ["a"], reply: "b" }]).includes("1"));
  assert.ok(validateRules([{ name: "ok", enabled: true, keywords: [], reply: "b" }]).includes("1"));
  assert.ok(validateRules([{ name: "ok", enabled: true, keywords: ["a"], reply: "" }]).includes("1"));
  assert.ok(
    validateRules([{ name: "ok", enabled: true, keywords: ["a"], reply: "b", onlyProfessor: "no" }]).includes("1")
  );
});

test("validateAndNormalizeBaseUrl enforces HTTPS and defaults cleanly", () => {
  assert.deepEqual(validateAndNormalizeBaseUrl(""), {
    ok: true,
    value: DEFAULT_OPENAI_BASE_URL,
    origin: DEFAULT_OPENAI_ORIGIN
  });
  assert.deepEqual(validateAndNormalizeBaseUrl("https://proxy.example.com/v1/"), {
    ok: true,
    value: "https://proxy.example.com/v1",
    origin: "https://proxy.example.com"
  });
  assert.equal(validateAndNormalizeBaseUrl("http://proxy.example.com/v1").ok, false);
  assert.equal(validateAndNormalizeBaseUrl("not a url").ok, false);
});
