import type { Json, Redacted } from "./types";

const SECRET_FIELD = /secret|token$|password|api_?key|authorization|account/i;
const PERSONAL_FIELD = /^(name|customer|customerName|email|phone|address|birthDate|ssn)$/i;
/** Free text written by or to a customer. The log keeps its length, not its words. */
const PRIVATE_TEXT_FIELD = /^(notice|body|subject)$/;

const PATTERNS: [RegExp, string][] = [
  [/\bsk-ant-[\w-]+/g, "[secret]"],
  [/\bBearer\s+[\w.~+/-]+=*/gi, "[secret]"],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]"],
  [/\b\d{3}-\d{2}-\d{4}\b/g, "[personal number]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[card or account]"],
  [/(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g, "[phone]"],
];

const cleanText = (text: string) => PATTERNS.reduce((cleaned, [pattern, label]) => cleaned.replace(pattern, label), text);

function cleanField(key: string, value: unknown): Json {
  if (value === null || value === undefined) return null;
  // `inputTokens` is a count. Only text can be a secret or a name.
  if (typeof value !== "number" && typeof value !== "boolean") {
    if (SECRET_FIELD.test(key)) return "[secret]";
    if (PERSONAL_FIELD.test(key)) return "[personal]";
    if (PRIVATE_TEXT_FIELD.test(key) && typeof value === "string") return `[text, ${value.length} characters]`;
  }
  return clean(value);
}

function clean(value: unknown): Json {
  if (typeof value === "string") return cleanText(value);
  if (Array.isArray(value)) return value.map(clean);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cleanField(key, item)]));
  }
  return typeof value === "number" || typeof value === "boolean" ? value : null;
}

/** Everything written to the run history goes through here. */
export const redact = (data: Record<string, unknown>) => clean(data) as Redacted;
