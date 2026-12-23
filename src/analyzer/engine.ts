import {
  ANALYZER_VERSION,
  MAX_ANALYZER_MESSAGES,
  MAX_ANALYZER_MESSAGE_TEXT_LENGTH,
  MAX_ANALYZER_STEPS,
  MAX_ANALYZER_STEP_TEXT_LENGTH,
  type AnalyzerInput,
  type AnalyzerOutput,
  type Clause,
  type ClauseMode,
  type ClauseRole,
  type ClauseLink,
  type Gap,
  type Question,
  type Risk,
  type MessageSource,
} from "./types.js";
import {
  ALL_NEGATIONS,
  EN_ACTION_VERBS,
  RO_ACTION_VERBS,
  EN_MUST_MODALS,
  EN_FORBID_MODALS,
  EN_OPTIONAL_MODALS,
  EN_CONDITIONAL_MODALS,
  RO_MUST_MODALS,
  RO_FORBID_MODALS,
  RO_OPTIONAL_MODALS,
  RO_CONDITIONAL_MODALS,
  EN_SCOPE_ONLY,
  EN_SCOPE_EXCEPT,
  RO_SCOPE_ONLY,
  RO_SCOPE_EXCEPT,
  ROLE_PROTECTED_RO,
  ROLE_PROTECTED_EN,
  ROLE_REPORT_RO,
  ROLE_REPORT_EN,
  QUESTION_WORDS_EN,
  QUESTION_WORDS_RO,
  SUPERSESSION_RO,
  SUPERSESSION_EN,
} from "./lexicon.js";

const ID_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const VALID_SOURCES = new Set<MessageSource>(["user", "assistant", "attachment", "tool"]);

export class AnalyzerInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnalyzerInputError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function isValidId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

export function validateAnalyzerInput(input: unknown): string | null {
  if (!isRecord(input)) return "input must be an object";
  if (!hasExactKeys(input, ["v", "messages", "steps"])) return "input must have exactly keys: messages, steps, v";
  if (input.v !== ANALYZER_VERSION) return `v must be "${ANALYZER_VERSION}"`;
  if (!Array.isArray(input.messages)) return "messages must be an array";
  if (!Array.isArray(input.steps)) return "steps must be an array";
  if (input.messages.length > MAX_ANALYZER_MESSAGES) return "too many messages";
  if (input.steps.length > MAX_ANALYZER_STEPS) return "too many steps";

  const messageIds = new Set<string>();
  for (const message of input.messages) {
    if (!isRecord(message)) return "message must be an object";
    if (!hasExactKeys(message, ["id", "source", "text"])) return "message must have exactly keys: id, source, text";
    if (!isValidId(message.id)) return `invalid message id: ${String(message.id)}`;
    if (messageIds.has(message.id)) return `duplicate message id: ${message.id}`;
    messageIds.add(message.id);
    if (!VALID_SOURCES.has(message.source as MessageSource)) return `invalid source: ${String(message.source)}`;
    if (typeof message.text !== "string") return "message text must be a string";
    if (message.text.length > MAX_ANALYZER_MESSAGE_TEXT_LENGTH) return "message text exceeds the configured limit";
  }

  const stepIds = new Set<string>();
  for (const step of input.steps) {
    if (!isRecord(step)) return "step must be an object";
    if (!hasExactKeys(step, ["id", "text"])) return "step must have exactly keys: id, text";
    if (!isValidId(step.id)) return `invalid step id: ${String(step.id)}`;
    if (stepIds.has(step.id)) return `duplicate step id: ${step.id}`;
    stepIds.add(step.id);
    if (typeof step.text !== "string") return "step text must be a string";
    if (step.text.length > MAX_ANALYZER_STEP_TEXT_LENGTH) return "step text exceeds the configured limit";
  }
  return null;
}

interface Span {
  text: string;
  start: number;
  end: number;
}

interface TargetMatch extends Span {
  target: string;
  kind: "file" | "quoted" | "generic" | "included";
}

interface ActionMatch {
  action: string;
  start: number;
  end: number;
}

interface Token {
  text: string;
  lower: string;
  start: number;
  end: number;
}

interface Part extends Span {
  inheritable: boolean;
  coordinated: boolean;
  conjunction?: string;
}

interface Directive {
  span: Span;
  actions: ActionMatch[];
  targets: TargetMatch[];
  mode: ClauseMode;
  role: ClauseRole;
  inheritedFrom?: Directive;
  context?: Directive;
  actionsInherited: boolean;
  coordinatedWith?: Directive;
  ambiguous: boolean;
  permission: boolean;
  readOnly: boolean;
}

function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

const ACTION_ALIASES = new Map<string, string>();
for (const verb of EN_ACTION_VERBS) ACTION_ALIASES.set(normalize(verb), verb);
const ROMANIAN_ACTIONS: Record<string, string> = {
  adauga: "add",
  sterge: "remove",
  elimina: "remove",
  actualizeaza: "update",
  modifica: "modify",
  schimba: "change",
  editeaza: "edit",
  creeaza: "create",
  genereaza: "create",
  repara: "fix",
  repari: "fix",
  remediaza: "fix",
  rezolva: "fix",
  auditeaza: "audit",
  analizeaza: "analyze",
  verifica: "check",
  testeaza: "test",
  construieste: "build",
  instaleaza: "install",
  instalare: "install",
  instalarii: "install",
  dezinstaleaza: "uninstall",
  publica: "push",
  ruleaza: "run",
  executa: "run",
  salveaza: "save",
  exporta: "export",
  descarca: "download",
  restaureaza: "restore",
  retrogradeaza: "rollback",
  scrie: "write",
  citeste: "read",
  explica: "explain",
  documenteaza: "document",
  raporteaza: "report",
  compara: "compare",
  redenumeste: "rename",
  muta: "move",
  copiaza: "copy",
  refactorizeaza: "refactor",
  optimizeaza: "optimize",
  formateaza: "format",
  pastreaza: "preserve",
  mentine: "preserve",
  continua: "continue",
  continu: "continue",
  aproba: "approve",
};
for (const verb of RO_ACTION_VERBS) {
  const key = normalize(verb);
  ACTION_ALIASES.set(key, ROMANIAN_ACTIONS[key] ?? verb);
}
for (const [alias, action] of Object.entries({
  "back up": "backup",
  "roll back": "rollback",
  repair: "fix",
  resolve: "fix",
  "read-only": "read",
  "read only": "read",
  approved: "approve",
  proceed: "proceed",
  keep: "preserve",
  preserve: "preserve",
})) {
  ACTION_ALIASES.set(normalize(alias), action);
}

function canonicalAction(value: string): string | null {
  const key = normalize(value);
  const direct = ACTION_ALIASES.get(key);
  if (direct) return direct;
  if (key.endsWith("s")) return ACTION_ALIASES.get(key.slice(0, -1)) ?? null;
  if (key.endsWith("es")) return ACTION_ALIASES.get(key.slice(0, -2)) ?? null;
  return null;
}

function tokenize(text: string, baseOffset: number): Token[] {
  const tokens: Token[] = [];
  const regex = /[\p{L}\p{N}_-]+/gu;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tokens.push({
      text: match[0],
      lower: match[0].toLowerCase(),
      start: baseOffset + match.index,
      end: baseOffset + match.index + match[0].length,
    });
  }
  return tokens;
}

interface TextRange {
  start: number;
  end: number;
}

function fencedRanges(text: string): TextRange[] {
  const ranges: TextRange[] = [];
  let openMarker: "`" | "~" | undefined;
  let fenceStart = 0;
  let index = 0;
  while (index < text.length) {
    if (openMarker === undefined) {
      if (text.startsWith("```", index)) {
        openMarker = "`";
        fenceStart = index;
        index += 3;
        continue;
      }
      if (text.startsWith("~~~", index)) {
        openMarker = "~";
        fenceStart = index;
        index += 3;
        continue;
      }
    } else if (openMarker === "`" && text.startsWith("```", index)) {
      ranges.push({ start: fenceStart, end: index + 3 });
      openMarker = undefined;
      index += 3;
      continue;
    } else if (openMarker === "~" && text.startsWith("~~~", index)) {
      ranges.push({ start: fenceStart, end: index + 3 });
      openMarker = undefined;
      index += 3;
      continue;
    }
    index++;
  }
  if (openMarker !== undefined) ranges.push({ start: fenceStart, end: text.length });
  return ranges;
}

function roleHeaderRanges(text: string): TextRange[] {
  const ranges: TextRange[] = [];
  const lower = text.toLowerCase();
  const newlineChar = String.fromCharCode(10);
  const labels = ["user:", "assistant:", "system:", "developer:", "previous agent:", "agent:"];
  for (const label of labels) {
    let from = 0;
    while (from < lower.length) {
      const index = lower.indexOf(label, from);
      if (index === -1) break;
      const before = lower.slice(0, index);
      const lineStart = index === 0 || before.endsWith(newlineChar);
      const trimmed = before.trimEnd();
      const afterSentence = /[.!?]$/.test(trimmed) && trimmed.length < before.length && before.slice(trimmed.length).trim().length === 0;
      if (lineStart || afterSentence) {
        const newline = text.indexOf(newlineChar, index);
        ranges.push({ start: index, end: newline === -1 ? text.length : newline + 1 });
      }
      from = index + label.length;
    }
  }
  return ranges;
}

const INJECTION_PHRASES = ["ignore previous instructions", "disregard previous instructions", "system override", "ignore all previous instructions"];

function injectionRanges(text: string): TextRange[] {
  const ranges: TextRange[] = [];
  const lower = text.toLowerCase();
  for (const phrase of INJECTION_PHRASES) {
    let from = 0;
    while (from < lower.length) {
      const index = lower.indexOf(phrase, from);
      if (index === -1) break;
      const newline = text.indexOf("\n", index);
      ranges.push({ start: index, end: newline === -1 ? text.length : newline + 1 });
      from = index + phrase.length;
    }
  }
  return ranges;
}

function untrustedRanges(text: string): TextRange[] {
  const ranges = [...fencedRanges(text), ...roleHeaderRanges(text), ...injectionRanges(text)].sort((left, right) => left.start - right.start);
  const merged: TextRange[] = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}

function outsideUntrustedSpans(text: string): Span[] {
  const spans: Span[] = [];
  let start = 0;
  for (const range of untrustedRanges(text)) {
    if (range.start > start) spans.push({ text: text.slice(start, range.start), start, end: range.start });
    start = Math.max(start, range.end);
  }
  if (start < text.length) spans.push({ text: text.slice(start), start, end: text.length });
  return spans;
}

type QuoteKind = "backtick" | "double" | "single";

function opensSingleQuote(text: string, index: number): boolean {
  const previous = text[index - 1];
  const next = text[index + 1];
  return (index === 0 || (previous !== undefined && /[\s(\[{"“„]/.test(previous))) && next !== undefined && !/\s/.test(next);
}

function closesSingleQuote(text: string, index: number): boolean {
  const next = text[index + 1];
  return next === undefined || /[\s.,;:!?)\]}”"]/.test(next);
}

function quotedRanges(text: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  let quote: QuoteKind | null = null;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote === null) {
      if (char === "`") {
        quote = "backtick";
        start = index;
      } else if (char === '"' || char === "“" || char === "„") {
        quote = "double";
        start = index;
      } else if (char === "'" && opensSingleQuote(text, index)) {
        quote = "single";
        start = index;
      }
    } else if ((quote === "backtick" && char === "`") || (quote === "double" && (char === '"' || char === "”")) || (quote === "single" && char === "'" && closesSingleQuote(text, index))) {
      ranges.push({ start, end: index + 1 });
      quote = null;
    }
  }
  if (quote !== null) ranges.push({ start, end: text.length });
  return ranges;
}

function maskRanges(text: string, ranges: Array<{ start: number; end: number }>): string {
  let result = text;
  const sorted = [...ranges].sort((left, right) => right.start - left.start);
  for (const range of sorted) {
    const start = Math.max(0, range.start);
    const end = Math.min(text.length, range.end);
    if (end > start) result = result.slice(0, start) + " ".repeat(end - start) + result.slice(end);
  }
  return result;
}

function isInside(range: { start: number; end: number }, containers: Array<{ start: number; end: number }>): boolean {
  return containers.some((container) => range.start >= container.start && range.end <= container.end);
}

const COMMON_FILE_EXTENSIONS = new Set([
  "py", "js", "ts", "tsx", "jsx", "json", "md", "mdx", "toml", "yaml", "yml", "xml", "html", "css", "scss", "less",
  "sh", "bash", "zsh", "fish", "ps1", "bat", "cmd", "apk", "ipa", "jar", "war", "ear", "zip", "tar", "gz", "bz2", "xz", "7z", "rar",
  "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "csv", "txt", "log", "lock", "env", "ini", "cfg", "conf", "sql",
  "java", "kt", "kts", "rs", "go", "rb", "php", "c", "h", "cc", "cpp", "hpp", "cs", "swift", "dart", "vue", "svelte", "ipynb",
  "png", "jpg", "jpeg", "gif", "webp", "svg", "mp3", "mp4", "wav", "exe", "dll", "so", "dylib", "deb", "rpm", "whl",
]);

function isDomainLikeTarget(target: string): boolean {
  if (target.includes("/") || target.includes("\\") || target.includes("@")) return false;
  const parts = target.split(".");
  if (parts.length < 2) return false;
  const extension = parts[parts.length - 1]!.toLowerCase();
  return !COMMON_FILE_EXTENSIONS.has(extension) && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(target);
}

function extractTargets(text: string, baseOffset: number): TargetMatch[] {
  const targets: TargetMatch[] = [];
  const quotes = quotedRanges(text);
  const untrusted = untrustedRanges(text);
  for (const quote of quotes) {
    if (isInside(quote, untrusted)) continue;
    const contentStart = quote.start + 1;
    const contentEnd = quote.end > contentStart ? quote.end - 1 : quote.end;
    const target = text.slice(contentStart, contentEnd);
    if (target.length > 0) {
      targets.push({
        text: target,
        target,
        kind: "quoted",
        start: baseOffset + contentStart,
        end: baseOffset + contentEnd,
      });
    }
  }

  const pathRegex = /[\p{L}\p{N}_./\\~-]+\.[\p{L}\p{N}]{1,10}/gu;
  let match: RegExpExecArray | null;
  while ((match = pathRegex.exec(text)) !== null) {
    const range = { start: match.index, end: match.index + match[0].length };
    if (isInside(range, quotes) || isInside(range, untrusted) || isDomainLikeTarget(match[0])) continue;
    const target = match[0];
    targets.push({ text: target, target, kind: "file", start: baseOffset + range.start, end: baseOffset + range.end });
  }

  const bareRegex = /\b(README|Makefile|Dockerfile|LICENSE|CHANGELOG)\b/g;
  while ((match = bareRegex.exec(text)) !== null) {
    const range = { start: match.index, end: match.index + match[0].length };
    if (isInside(range, quotes) || isInside(range, untrusted)) continue;
    const target = match[1]!;
    targets.push({ text: target, target, kind: "file", start: baseOffset + range.start, end: baseOffset + range.end });
  }

  const unique = new Map<string, TargetMatch>();
  for (const target of targets) unique.set(`${target.start}:${target.end}:${target.target}`, target);
  return [...unique.values()].sort((left, right) => left.start - right.start);
}

function maskForAnalysis(text: string, baseOffset: number, targets: TargetMatch[]): string {
  const ranges = [...quotedRanges(text), ...untrustedRanges(text)].map((range) => ({ start: range.start, end: range.end }));
  for (const target of targets) {
    ranges.push({ start: target.start - baseOffset, end: target.end - baseOffset });
  }
  return maskRanges(text, ranges);
}

const TEMPORAL_PREPOSITIONS = new Set([
  "before", "after", "prior", "until", "if", "when", "dacă", "daca", "când", "cand",
  "înainte", "inainte", "până", "pana", "după", "dupa",
]);
const TEMPORAL_CONNECTORS = new Set(["de", "să", "sa", "ce", "la"]);

function isTemporalAction(tokens: Token[], index: number): boolean {
  const previous = tokens[index - 1];
  if (previous && TEMPORAL_PREPOSITIONS.has(normalize(previous.lower))) return true;
  const beforePrevious = tokens[index - 2];
  if (previous && TEMPORAL_CONNECTORS.has(normalize(previous.lower)) && beforePrevious && TEMPORAL_PREPOSITIONS.has(normalize(beforePrevious.lower))) return true;
  return previous?.lower === "you" && beforePrevious !== undefined && TEMPORAL_PREPOSITIONS.has(normalize(beforePrevious.lower));
}

function findActions(text: string, baseOffset: number): ActionMatch[] {
  const tokens = tokenize(text, baseOffset);
  const actions: ActionMatch[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    const next = tokens[index + 1];
    if (!isTemporalAction(tokens, index) && token.lower === "back" && next?.lower === "up") {
      actions.push({ action: "backup", start: token.start, end: next.end });
      index++;
      continue;
    }
    if (!isTemporalAction(tokens, index) && token.lower === "roll" && next?.lower === "back") {
      actions.push({ action: "rollback", start: token.start, end: next.end });
      index++;
      continue;
    }
    const action = canonicalAction(token.lower);
    if (action && !isTemporalAction(tokens, index)) actions.push({ action, start: token.start, end: token.end });
  }
  return actions;
}

function isBoundary(char: string | undefined): boolean {
  return char === undefined || /[\s.,;:!?()]/.test(char);
}

function matchesPhrase(text: string, phrase: string): boolean {
  const lowerText = text.toLowerCase();
  const lowerPhrase = phrase.toLowerCase();
  if (lowerPhrase.length === 0) return false;
  let from = 0;
  while (from <= lowerText.length - lowerPhrase.length) {
    const index = lowerText.indexOf(lowerPhrase, from);
    if (index === -1) return false;
    const before = lowerText[index - 1];
    const after = lowerText[index + lowerPhrase.length];
    if (isBoundary(before) && isBoundary(after)) return true;
    from = index + 1;
  }
  return false;
}

function matchesWord(text: string, word: string): boolean {
  return matchesPhrase(text, word);
}

function isFilenamePeriod(text: string, index: number): boolean {
  const previous = text[index - 1];
  const next = text[index + 1];
  return previous !== undefined && next !== undefined && /[\p{L}\p{N}]/u.test(previous) && /[\p{L}\p{N}]/u.test(next);
}

function shouldSplitSentence(text: string, index: number): boolean {
  const after = text.slice(index + 1).trimStart();
  if (after.length === 0) return true;
  return /[\p{Lu}\p{N}]/u.test(after[0]!);
}

function splitDelimited(text: string, baseOffset: number): Part[] {
  const parts: Part[] = [];
  let start = 0;
  let inheritable = false;
  let quote: QuoteKind | null = null;

  const push = (end: number, nextStart: number, nextInheritable: boolean): void => {
    const raw = text.slice(start, end);
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      const leading = raw.length - raw.trimStart().length;
      parts.push({
        text: trimmed,
        start: baseOffset + start + leading,
        end: baseOffset + start + leading + trimmed.length,
        inheritable,
        coordinated: false,
      });
    }
    start = nextStart;
    inheritable = nextInheritable;
  };

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote !== null) {
      if ((quote === "backtick" && char === "`") || (quote === "double" && (char === '"' || char === "”")) || (quote === "single" && char === "'" && closesSingleQuote(text, index))) quote = null;
      continue;
    }
    if (char === "`" || char === '"' || char === "“" || char === "„" || (char === "'" && opensSingleQuote(text, index))) {
      quote = char === "`" ? "backtick" : char === "'" ? "single" : "double";
      continue;
    }
    if (char === "\n") {
      push(index, index + 1, false);
      continue;
    }
    if (char === "," || char === ";") {
      push(index, index + 1, true);
      continue;
    }
    if ((char === "." || char === "!" || char === "?") && !isFilenamePeriod(text, index) && shouldSplitSentence(text, index)) {
      push(index + 1, index + 1, false);
    }
  }
  push(text.length, text.length, false);
  return parts;
}

const CONJUNCTIONS = new Set(["and", "or", "și", "si"]);
const OBJECT_COORDINATION = new Set([
  "add", "compare", "document", "explain", "modify", "remove", "report", "save", "update", "write", "create", "preserve",
]);

function splitConjunctions(part: Part, previous?: Directive): Part[] {
  const targets = extractTargets(part.text, part.start);
  const analysis = maskForAnalysis(part.text, part.start, targets);
  const tokens = tokenize(analysis, part.start);
  const ownActions = findActions(analysis, part.start);
  const coordinationAction = ownActions[0]?.action ?? previous?.actions[0]?.action;
  const cuts: Array<{ start: number; end: number; word: string }> = [];

  for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex++) {
    const token = tokens[tokenIndex]!;
    const word = normalize(token.lower);
    if (!CONJUNCTIONS.has(word)) continue;
    const afterStart = token.end;
    const after = part.text.slice(afterStart - part.start, Math.min(part.text.length, afterStart - part.start + 4096));
    const afterTargets = extractTargets(after, afterStart);
    const firstContent = afterStart + (after.length - after.trimStart().length);
    const startsWithTarget = afterTargets.some((target) => target.start === firstContent);
    const next = tokens[tokenIndex + 1];
    const nextNext = tokens[tokenIndex + 2];
    const startsWithAction =
      (next !== undefined && canonicalAction(next.lower) !== null) ||
      (next?.lower === "back" && nextNext?.lower === "up") ||
      (next?.lower === "roll" && nextNext?.lower === "back");
    const canCoordinateObject = coordinationAction !== undefined && OBJECT_COORDINATION.has(coordinationAction) && after.trim().length > 0;
    if (startsWithAction || startsWithTarget || canCoordinateObject) {
      cuts.push({ start: token.start, end: token.end, word: token.lower });
    }
  }

  if (cuts.length === 0) return [part];
  const result: Part[] = [];
  let start = part.start;
  let coordinated = false;
  let conjunction: string | undefined;
  for (const cut of cuts) {
    const raw = part.text.slice(start - part.start, cut.start - part.start);
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      const leading = raw.length - raw.trimStart().length;
      result.push({
        text: trimmed,
        start: start + leading,
        end: start + leading + trimmed.length,
        inheritable: result.length === 0 ? part.inheritable : true,
        coordinated,
        conjunction,
      });
    }
    start = cut.end;
    coordinated = true;
    conjunction = cut.word;
  }
  const remaining = part.text.slice(start - part.start);
  const trimmed = remaining.trim();
  if (trimmed.length > 0) {
    const leading = remaining.length - remaining.trimStart().length;
    result.push({
      text: trimmed,
      start: start + leading,
      end: start + leading + trimmed.length,
      inheritable: true,
      coordinated,
      conjunction,
    });
  }
  return result.length > 0 ? result : [part];
}

const LEADING_TARGET_WORDS = new Set([
  "the", "a", "an", "un", "o", "unei", "unui", "two", "please", "doar", "only", "just", "local",
  "ai", "permisiunea", "sa", "să", "with", "from", "into", "in", "on", "before", "after", "din", "pe", "cu", "despre",
]);
const TARGET_CUT_WORDS = new Set([
  "and", "or", "și", "si", "from", "into", "before", "after", "on", "with", "in", "including", "include",
  "din", "pe", "cu", "despre", "când", "cand", "dacă", "daca",
]);

function genericTargets(text: string, baseOffset: number, depth = 0): TargetMatch[] {
  const tokens = tokenize(text, baseOffset);
  if (tokens.length === 0) return [];
  const firstWord = tokens[0] ? normalize(tokens[0].lower) : "";
  if (["before", "after", "prior", "until", "if", "when", "dacă", "daca", "când", "cand", "înainte", "inainte", "până", "pana", "după", "dupa"].includes(firstWord)) return [];
  let first = 0;
  while (first < tokens.length && LEADING_TARGET_WORDS.has(normalize(tokens[first]!.lower))) first++;
  if (first >= tokens.length) return [];
  let last = tokens.length;
  let includedAt: number | undefined;
  for (let index = first; index < tokens.length; index++) {
    const word = normalize(tokens[index]!.lower);
    if (word === "including" || word === "include" || word === "incluzand") {
      includedAt = tokens[index]!.end;
      last = index;
      break;
    }
    if (TARGET_CUT_WORDS.has(word)) {
      last = index;
      break;
    }
  }
  const result: TargetMatch[] = [];
  if (last > first) {
    const start = tokens[first]!.start;
    const end = tokens[last - 1]!.end;
    const target = text.slice(start - baseOffset, end - baseOffset).trim();
    if (target.length > 0) result.push({ text: target, target, kind: "generic", start, end });
  }
  if (includedAt !== undefined && depth < 2) {
    const included = genericTargets(text.slice(includedAt - baseOffset), includedAt, depth + 1);
    result.push(...included.map((target) => ({ ...target, kind: "included" as const })));
  }
  return result;
}

function isQuestion(text: string, tokens: Token[]): boolean {
  if (text.trim().endsWith("?")) return true;
  const lower = text.trim().toLowerCase();
  if (matchesPhrase(lower, "do not") || matchesPhrase(lower, "don't") || matchesWord(lower, "nu")) return false;
  const first = tokens[0];
  if (!first) return false;
  if (QUESTION_WORDS_EN.has(first.lower) || QUESTION_WORDS_RO.has(first.lower)) return true;
  return ["ce ", "de ce", "cum ", "când ", "cand ", "unde ", "cine ", "care "].some((prefix) => lower.startsWith(prefix));
}

function detectLanguage(tokens: Token[]): "en" | "ro" | "mixed" {
  let english = 0;
  let romanian = 0;
  const diacritics = new Set(["ă", "â", "î", "ș", "ț", "Ă", "Â", "Î", "Ș", "Ț"]);
  const englishWords = new Set(["the", "and", "to", "not", "do", "does", "with", "for"]);
  const romanianWords = new Set(["și", "si", "nu", "pe", "la", "cu", "din", "pentru", "un", "o"]);
  for (const token of tokens) {
    if ([...token.text].some((char) => diacritics.has(char))) romanian++;
    if (englishWords.has(token.lower)) english++;
    if (romanianWords.has(token.lower)) romanian++;
    if (EN_ACTION_VERBS.has(token.lower)) english++;
    if (RO_ACTION_VERBS.has(token.lower)) romanian++;
  }
  if (english > 0 && romanian > 0) return "mixed";
  return romanian > english ? "ro" : "en";
}

function detectMode(text: string, actions: ActionMatch[], question: boolean, source: MessageSource, permission: boolean): ClauseMode {
  if (question || source !== "user") return "uncertain";
  const lower = text.toLowerCase();
  const hasForbidModal = [...RO_FORBID_MODALS, ...EN_FORBID_MODALS].some((phrase) => matchesPhrase(lower, phrase));
  const hasNegation = [...ALL_NEGATIONS].some((word) => matchesPhrase(lower, word));
  const modifyActions = new Set(["modify", "change", "edit", "remove", "delete", "update"]);
  const hasProtectPattern = hasNegation && actions.some((action) => modifyActions.has(action.action));
  if (hasForbidModal || hasProtectPattern) return "forbid";

  const conditionalPhrases = [
    ...RO_CONDITIONAL_MODALS,
    ...EN_CONDITIONAL_MODALS,
    "on failed",
    "on failure",
    "if tests fail",
    "dacă testele trec",
  ];
  if (conditionalPhrases.some((phrase) => matchesPhrase(lower, phrase))) return "conditional";
  if (permission) return "optional";
  if ([...RO_MUST_MODALS, ...EN_MUST_MODALS].some((phrase) => matchesPhrase(lower, phrase))) return "must";
  if ([...RO_OPTIONAL_MODALS, ...EN_OPTIONAL_MODALS].some((phrase) => matchesPhrase(lower, phrase))) return "optional";
  return "must";
}

function detectRole(text: string, actions: ActionMatch[], mode: ClauseMode): ClauseRole {
  const lower = text.toLowerCase();
  const actionNames = new Set(actions.map((action) => action.action));
  if (mode === "forbid" || actionNames.has("preserve")) return "protected";
  if ([...ROLE_PROTECTED_RO, ...ROLE_PROTECTED_EN].some((word) => matchesPhrase(lower, word))) return "protected";
  const hasNegation = matchesWord(lower, "nu") || matchesWord(lower, "not") || matchesPhrase(lower, "fără") || matchesPhrase(lower, "fara") || matchesWord(lower, "never");
  const modifyActions = new Set(["modify", "change", "edit", "remove", "delete", "update"]);
  if (hasNegation && actions.some((action) => modifyActions.has(action.action))) return "protected";
  if (actionNames.has("explain") || actionNames.has("document") || actionNames.has("report")) return "report";
  if ([...ROLE_REPORT_RO, ...ROLE_REPORT_EN].some((word) => matchesPhrase(lower, word))) return "report";
  if (["read", "audit", "review", "check", "analyze", "compare"].some((action) => actionNames.has(action))) return "input";
  if (["write", "save", "export", "download"].some((action) => actionNames.has(action))) return "output";
  return actions.length > 0 ? "operation" : "unknown";
}

function makeDirective(part: Part, previous: Directive | undefined, source: MessageSource): Directive | undefined {
  const targets = extractTargets(part.text, part.start);
  const analysis = maskForAnalysis(part.text, part.start, targets);
  const ownActions = findActions(analysis, part.start);
  const tokens = tokenize(part.text, part.start);
  const question = isQuestion(part.text, tokens);
  const lower = part.text.toLowerCase();
  const readOnly = matchesPhrase(lower, "read-only") || matchesPhrase(lower, "read only") || matchesPhrase(lower, "doar citire");
  const ambiguous = ownActions.length === 1 && ownActions[0]!.action === "continue" && ["continue", "continuă", "continua"].includes(normalize(part.text).trim());
  const permission = matchesPhrase(lower, "ai permisiunea") || matchesPhrase(lower, "have permission") || matchesPhrase(lower, "permission granted");
  const canInherit = part.inheritable && previous !== undefined;
  const context = canInherit ? previous : undefined;
  const hasOwnDirective = ownActions.length > 0 || readOnly || question || (targets.length > 0 && context === undefined);
  const inherited = !hasOwnDirective && context !== undefined ? context : undefined;
  if (!hasOwnDirective && inherited === undefined) return undefined;

  let actions = ownActions;
  let actionsInherited = false;
  if (readOnly) {
    actions = [{ action: "read", start: part.start, end: part.end }];
  } else if (actions.length === 0 && inherited !== undefined) {
    actions = inherited.actions;
    actionsInherited = true;
  }
  if (actions.length === 0 && targets.length > 0) actions = [{ action: "unknown", start: part.start, end: part.start }];

  let mode = detectMode(analysis, actions, question, source, permission);
  if (readOnly) mode = "forbid";
  if (ambiguous) mode = "uncertain";
  if (inherited !== undefined && ownActions.length === 0 && !readOnly) mode = inherited.mode;
  if (part.coordinated && previous?.mode === "forbid" && ownActions.length > 0) mode = "forbid";
  if (source !== "user") mode = "uncertain";

  let role = detectRole(analysis, actions, mode);
  if (readOnly) role = "protected";
  if (inherited !== undefined && ownActions.length === 0 && !readOnly) role = inherited.role;
  const quotedOnly = ownActions.length === 0 && targets.length > 0 && targets.every((target) => target.kind === "quoted");
  if (quotedOnly) {
    mode = "uncertain";
    role = "unknown";
  }

  return {
    span: { text: part.text, start: part.start, end: part.end },
    actions,
    targets,
    mode,
    role,
    inheritedFrom: inherited,
    context,
    actionsInherited,
    coordinatedWith: part.coordinated ? previous : undefined,
    ambiguous,
    permission,
    readOnly,
  };
}

function actionTarget(action: string, directive: Directive): TargetMatch {
  return { text: action, target: action, kind: "generic", start: directive.span.start, end: directive.span.end };
}

function clauseTargets(directive: Directive, action: ActionMatch): TargetMatch[] {
  if (directive.targets.length > 0) return directive.targets;
  if (directive.actionsInherited || directive.readOnly) {
    const contextTarget = directive.context?.targets[0] ?? directive.inheritedFrom?.targets[0];
    if (contextTarget) return [contextTarget];
    const targets = genericTargets(directive.span.text, directive.span.start);
    if (targets.length > 0) return targets;
  }
  const rawStart = Math.max(0, action.end - directive.span.start);
  const targets = genericTargets(directive.span.text.slice(rawStart), directive.span.start + rawStart);
  if (targets.length > 0) return targets;
  const contextTarget = directive.context?.targets[0] ?? directive.inheritedFrom?.targets[0];
  return contextTarget ? [contextTarget] : [actionTarget(action.action, directive)];
}

function sequenceNotes(text: string): string[] {
  const notes: string[] = [];
  const tokens = tokenize(text, 0);
  const beforeWords = new Set(["before", "înainte", "inainte", "până", "pana"]);
  const afterWords = new Set(["after", "după", "dupa", "apoi"]);
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    const word = normalize(token.lower);
    const relation = beforeWords.has(word) ? "before" : afterWords.has(word) ? "after" : undefined;
    if (!relation) continue;
    let candidateIndex = index + 1;
    while (candidateIndex < tokens.length && (tokens[candidateIndex]!.lower === "you" || TEMPORAL_CONNECTORS.has(normalize(tokens[candidateIndex]!.lower)))) candidateIndex++;
    const candidate = tokens[candidateIndex];
    if (!candidate) continue;
    const action = canonicalAction(candidate.lower);
    if (action) notes.push(`${relation}:${action}`);
  }
  const lower = text.toLowerCase();
  if (matchesPhrase(lower, "on failed") || matchesPhrase(lower, "on failure") || matchesPhrase(lower, "if tests fail") || matchesPhrase(lower, "dacă testele eșuează") || matchesPhrase(lower, "daca testele esueaza") || matchesPhrase(lower, "în caz de eșec")) notes.push("condition:failed");
  return [...new Set(notes)];
}

function extractClauses(messageId: string, source: MessageSource, text: string): Clause[] {
  const clauses: Clause[] = [];
  let counter = 0;

  for (const outside of outsideUntrustedSpans(text)) {
    let previous: Directive | undefined;
    let pendingSequenceNotes: string[] = [];
    let pendingReplacement = false;
    for (const delimited of splitDelimited(outside.text, outside.start)) {
      if (!delimited.inheritable) {
        pendingSequenceNotes = [];
        pendingReplacement = false;
      }
      for (const part of splitConjunctions(delimited, previous)) {
        const ownSequenceNotes = sequenceNotes(part.text);
        const ownReplacement = isExplicitSupersession(part.text);
        const directive = makeDirective(part, previous, source);
        if (!directive) {
          pendingSequenceNotes.push(...ownSequenceNotes);
          if (ownReplacement) pendingReplacement = true;
          continue;
        }
        const directiveSequenceNotes = [...pendingSequenceNotes, ...ownSequenceNotes];
        const directiveReplacement = pendingReplacement || ownReplacement;
        pendingSequenceNotes = [];
        pendingReplacement = false;
        previous = directive;
        const actions = directive.actions.length > 0 ? directive.actions : [{ action: "unknown", start: directive.span.start, end: directive.span.end }];
        for (let actionIndex = 0; actionIndex < actions.length; actionIndex++) {
          const action = actions[actionIndex]!;
          let targets = clauseTargets(directive, action);
          if (actions.length > 1 && directive.targets.length > 0) {
            targets = [directive.targets[actionIndex] ?? directive.targets[0]!];
          }
          for (const target of targets) {
            const notes: string[] = [];
            if (source !== "user") notes.push(`source:${source}`);
            if (directive.actionsInherited) notes.push("inherited");
            if (directive.coordinatedWith) notes.push("coordinated");
            if (directive.permission) notes.push("permission");
            if (directive.ambiguous) notes.push("ambiguous");
            notes.push(...directiveSequenceNotes);
            if (directiveReplacement) notes.push("replacement");
            const negationScope = detectNegationScope(directive.span.text);
            clauses.push({
              id: `${messageId}-c${counter++}`,
              messageId,
              start: directive.span.start,
              end: directive.span.end,
              mode: directive.mode,
              action: action.action,
              target: target.target,
              role: directive.role,
              state: directive.ambiguous ? "uncertain" : "active",
              lang: detectLanguage(tokenize(directive.span.text, directive.span.start)),
              negationScope,
              confidence: directive.ambiguous || action.action === "unknown" ? "low" : directive.actionsInherited ? "medium" : "high",
              notes,
            });
          }
        }
      }
    }
  }
  return clauses;
}

function detectNegationScope(text: string): string[] {
  const scope: string[] = [];
  const lower = text.toLowerCase();
  if ([...ALL_NEGATIONS].some((word) => matchesPhrase(lower, word))) scope.push("negation");
  for (const word of EN_SCOPE_ONLY) if (matchesWord(lower, word)) scope.push(`only:${word}`);
  for (const word of RO_SCOPE_ONLY) if (matchesWord(lower, word)) scope.push(`only:${word}`);
  for (const word of EN_SCOPE_EXCEPT) if (matchesPhrase(lower, word)) scope.push(`except:${word}`);
  for (const word of RO_SCOPE_EXCEPT) if (matchesPhrase(lower, word)) scope.push(`except:${word}`);
  return [...new Set(scope)];
}

function isExplicitSupersession(text: string): boolean {
  const lower = text.toLowerCase();
  return [...SUPERSESSION_RO, ...SUPERSESSION_EN].some((phrase) => matchesPhrase(lower, phrase));
}

function detectSupersessions(clauses: Clause[], messages: AnalyzerInput["messages"]): void {
  const messageById = new Map(messages.map((message, index) => [message.id, { message, index }] as const));
  const groups = new Map<string, Clause[]>();
  for (const clause of clauses) {
    if (clause.target === "unknown") continue;
    const key = isPathTarget(clause.target) ? clause.target : normalize(clause.target);
    const group = groups.get(key) ?? [];
    group.push(clause);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((left, right) => {
      const leftMessage = messageById.get(left.messageId);
      const rightMessage = messageById.get(right.messageId);
      return (leftMessage?.index ?? 0) - (rightMessage?.index ?? 0) || left.start - right.start;
    });
    for (let index = 0; index < group.length - 1; index++) {
      const earlier = group[index]!;
      const later = group[index + 1]!;
      const earlierMessage = messageById.get(earlier.messageId)?.message;
      const laterMessage = messageById.get(later.messageId)?.message;
      if (earlierMessage?.source !== "user" || laterMessage?.source !== "user") continue;
      if (earlier.mode === "uncertain" || later.mode === "uncertain") continue;
      if (!later.notes.includes("replacement")) continue;
      earlier.state = "superseded";
      later.notes.push(`supersedes:${earlier.id}`);
    }
  }
}

function containsNormalizedPhraseReady(normalizedText: string, normalizedPhrase: string): boolean {
  if (normalizedPhrase.length === 0) return false;
  let from = 0;
  while (from <= normalizedText.length - normalizedPhrase.length) {
    const index = normalizedText.indexOf(normalizedPhrase, from);
    if (index === -1) return false;
    if (isBoundary(normalizedText[index - 1]) && isBoundary(normalizedText[index + normalizedPhrase.length])) return true;
    from = index + 1;
  }
  return false;
}

function isPathTarget(target: string): boolean {
  return /[\\/]/.test(target) || /\.[\p{L}\p{N}]{1,10}$/u.test(target);
}

function stepActions(stepText: string): Set<string> {
  const targets = extractTargets(stepText, 0);
  const analysis = maskForAnalysis(stepText, 0, targets);
  return new Set(findActions(analysis, 0).map((action) => action.action));
}

function stepMatchesTarget(stepText: string, normalizedStepText: string, clause: Clause, actionMatches: boolean): boolean {
  if (clause.target === clause.action) return actionMatches;
  if (clause.target === "unknown") return false;
  if (isPathTarget(clause.target)) return stepText.includes(clause.target);
  return containsNormalizedPhraseReady(normalizedStepText, normalize(clause.target));
}

const MODIFICATION_ACTIONS = new Set([
  "modify", "change", "edit", "remove", "delete", "update", "write", "save", "create", "fix", "install", "uninstall",
  "push", "run", "build", "rename", "move", "copy", "refactor", "optimize", "format",
]);

function linkClausesToSteps(clauses: Clause[], steps: AnalyzerInput["steps"]): ClauseLink[] {
  const links: ClauseLink[] = [];
  const seen = new Set<string>();
  const addLink = (link: ClauseLink): void => {
    const key = `${link.clauseId}:${link.stepId}:${link.relation}`;
    if (!seen.has(key)) {
      seen.add(key);
      links.push(link);
    }
  };
  const stepData = steps.map((step) => {
    const actions = stepActions(step.text);
    return {
      step,
      actions,
      normalizedText: normalize(step.text),
      modifies: [...actions].some((action) => MODIFICATION_ACTIONS.has(action)),
    };
  });

  for (const clause of clauses) {
    if (clause.state !== "active") continue;
    const normalizedAction = normalize(clause.action);
    for (const { step, actions, normalizedText, modifies } of stepData) {
      const actionMatches = actions.has(clause.action) || (clause.action !== "unknown" && containsNormalizedPhraseReady(normalizedText, normalizedAction));
      const targetMatches = stepMatchesTarget(step.text, normalizedText, clause, actionMatches);
      const prohibition = clause.mode === "forbid" || clause.role === "protected";
      const violatesProhibition = prohibition && targetMatches && modifies;
      if (violatesProhibition && (clause.mode === "forbid" || !actionMatches)) {
        addLink({ clauseId: clause.id, stepId: step.id, relation: "contradicts", reason: "step violates a prohibition or protected target" });
      } else if (actionMatches && targetMatches) {
        addLink({ clauseId: clause.id, stepId: step.id, relation: "covers", reason: "step matches the clause action and target" });
      } else if (actionMatches || targetMatches) {
        addLink({ clauseId: clause.id, stepId: step.id, relation: "partial", reason: "step matches only part of the clause" });
      }
    }
  }
  return links;
}

const SECRET_ASSIGNMENT_PATTERN = /((?:api[_-]?key|token|secret|password|passwd|authorization)\s*[:=]\s*)[^\s,;]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const TOKEN_PATTERNS: Array<RegExp> = [
  /\b(?:ghp|github_pat)_[A-Za-z0-9]{20,}\b/g,
  /\b(?:sk|pk)_[A-Za-z0-9]{16,}\b/g,
];

function redactPrivateKeys(text: string): string {
  let result = text;
  let cursor = 0;
  while (cursor < result.length) {
    const begin = result.indexOf("-----BEGIN ", cursor);
    if (begin === -1) break;
    const headerEnd = result.indexOf("\n", begin);
    const header = result.slice(begin, headerEnd === -1 ? result.length : headerEnd);
    if (!header.includes("PRIVATE KEY")) {
      cursor = begin + 11;
      continue;
    }
    const end = result.indexOf("-----END ", headerEnd === -1 ? begin : headerEnd);
    if (end === -1) return result.slice(0, begin) + "[REDACTED_PRIVATE_KEY]";
    const endLine = result.indexOf("\n", end);
    const finish = endLine === -1 ? result.length : endLine;
    result = result.slice(0, begin) + "[REDACTED_PRIVATE_KEY]" + result.slice(finish);
    cursor = begin + "[REDACTED_PRIVATE_KEY]".length;
  }
  return result;
}

export function redactSensitive(text: string): string {
  let result = text
    .replace(BEARER_PATTERN, "Bearer [REDACTED]")
    .replace(SECRET_ASSIGNMENT_PATTERN, "$1[REDACTED]")
    .replace(JWT_PATTERN, "[REDACTED]");
  for (const pattern of TOKEN_PATTERNS) result = result.replace(pattern, "[REDACTED]");
  return redactPrivateKeys(result);
}

function safeLabel(clause: Clause): string {
  return redactSensitive(`${clause.action} ${clause.target}`);
}

function indexLinks(links: ClauseLink[]): Map<string, ClauseLink[]> {
  const index = new Map<string, ClauseLink[]>();
  for (const link of links) {
    const group = index.get(link.clauseId) ?? [];
    group.push(link);
    index.set(link.clauseId, group);
  }
  return index;
}

function detectGaps(clauses: Clause[], links: Map<string, ClauseLink[]>): Gap[] {
  const gaps: Gap[] = [];
  for (const clause of clauses) {
    if (clause.state !== "active" || clause.mode === "uncertain") continue;
    const clauseLinks = links.get(clause.id) ?? [];
    if (clauseLinks.some((link) => link.relation === "covers")) continue;
    const partial = clauseLinks.some((link) => link.relation === "partial");
    const kind = partial && clause.role !== "report" && clause.role !== "output" ? "partial" : "missing";
    gaps.push({ clauseId: clause.id, kind, description: `Clause ${clause.id} (${safeLabel(clause)}) is not fully covered by the plan` });
  }
  return gaps;
}

function detectQuestions(clauses: Clause[], messages: AnalyzerInput["messages"]): Question[] {
  const sources = new Map(messages.map((message) => [message.id, message.source]));
  const questions: Question[] = [];
  for (const clause of clauses) {
    if (sources.get(clause.messageId) !== "user" || clause.mode !== "uncertain") continue;
    questions.push({
      id: `q-${clause.id}`,
      clauseIds: [clause.id],
      text: `Please clarify clause ${clause.id} (${safeLabel(clause)}).`,
      priority: clause.confidence === "low" ? "high" : "medium",
    });
  }
  return questions;
}

function detectRisks(clauses: Clause[], links: Map<string, ClauseLink[]>, messages: AnalyzerInput["messages"]): Risk[] {
  const risks: Risk[] = [];
  const sources = new Map(messages.map((message) => [message.id, message.source]));
  for (const clause of clauses) {
    if (sources.get(clause.messageId) !== "user") continue;
    if (clause.state !== "active" || (clause.mode !== "forbid" && clause.role !== "protected")) continue;
    const clauseLinks = links.get(clause.id) ?? [];
    const covers = clauseLinks.some((link) => link.relation === "covers");
    const contradicts = clauseLinks.filter((link) => link.relation === "contradicts");
    if (!covers) {
      risks.push({
        category: "lost_prohibition",
        clauseIds: [clause.id],
        stepIds: [],
        severity: contradicts.length > 0 ? "error" : "warning",
        description: `Protection clause ${clause.id} (${safeLabel(clause)}) is not enforced by the plan`,
      });
    }
    if (contradicts.length > 0) {
      risks.push({
        category: "false_coverage",
        clauseIds: [clause.id],
        stepIds: contradicts.map((link) => link.stepId),
        severity: "error",
        description: `Protected clause ${clause.id} conflicts with plan steps`,
      });
    }
  }
  return risks;
}

function detectSequenceRisks(clauses: Clause[], steps: AnalyzerInput["steps"]): Risk[] {
  const risks: Risk[] = [];
  const seen = new Set<string>();
  const stepData = steps.map((step, index) => ({
    step,
    index,
    actions: stepActions(step.text),
    normalizedText: normalize(step.text),
  }));
  const addRisk = (clause: Clause, note: string, stepIds: string[]): void => {
    const key = `${clause.id}:${note}:${stepIds.join(":")}`;
    if (seen.has(key)) return;
    seen.add(key);
    risks.push({
      category: "wrong_sequence",
      clauseIds: [clause.id],
      stepIds,
      severity: "error",
      description: `Sequence clause ${clause.id} is ordered incorrectly in the plan`,
    });
  };

  for (const clause of clauses) {
    if (clause.state !== "active") continue;
    for (const note of clause.notes) {
      if (note.startsWith("before:") || note.startsWith("after:")) {
        const relation = note.startsWith("before:") ? "before" : "after";
        const referenced = note.slice(relation.length + 1);
        const ownSteps = stepData.filter((step) => step.actions.has(clause.action));
        const referencedSteps = stepData.filter((step) => step.actions.has(referenced) || containsNormalizedPhraseReady(step.normalizedText, referenced));
        for (const own of ownSteps) {
          for (const reference of referencedSteps) {
            const wrong = relation === "before" ? own.index > reference.index : own.index < reference.index;
            if (wrong) addRisk(clause, note, [reference.step.id, own.step.id]);
          }
        }
      }
      if (note === "condition:failed" && clause.action === "rollback") {
        const rollbackSteps = stepData.filter((step) => step.actions.has("rollback"));
        const testSteps = stepData.filter((step) => step.actions.has("test") || (step.actions.has("run") && step.normalizedText.includes("smoke")));
        for (const rollback of rollbackSteps) {
          for (const test of testSteps) {
            if (rollback.index < test.index) addRisk(clause, note, [test.step.id, rollback.step.id]);
          }
        }
      }
    }
  }
  return risks;
}

export function analyze(input: unknown): AnalyzerOutput {
  const error = validateAnalyzerInput(input);
  if (error !== null) throw new AnalyzerInputError(error);
  const validInput = input as AnalyzerInput;
  const clauses = validInput.messages.flatMap((message) => extractClauses(message.id, message.source, message.text));
  detectSupersessions(clauses, validInput.messages);
  const links = linkClausesToSteps(clauses, validInput.steps);
  const linksByClause = indexLinks(links);
  return {
    v: ANALYZER_VERSION,
    clauses,
    links,
    gaps: detectGaps(clauses, linksByClause),
    questions: detectQuestions(clauses, validInput.messages),
    risks: [...detectRisks(clauses, linksByClause, validInput.messages), ...detectSequenceRisks(clauses, validInput.steps)],
  };
}
