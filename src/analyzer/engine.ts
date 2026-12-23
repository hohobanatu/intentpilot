import {
  ANALYZER_VERSION,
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
  ALL_ACTION_VERBS,
  ALL_NEGATIONS,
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

// ─── Validation ───

const ID_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const VALID_SOURCES = new Set<MessageSource>(["user", "assistant", "attachment", "tool"]);

function isValidId(id: unknown): id is string {
  return typeof id === "string" && ID_PATTERN.test(id);
}

export function validateAnalyzerInput(input: unknown): string | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return "input must be an object";
  }
  const obj = input as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  if (JSON.stringify(keys) !== JSON.stringify(["messages", "steps", "v"])) {
    return "input must have exactly keys: messages, steps, v";
  }
  if (obj.v !== ANALYZER_VERSION) return `v must be "${ANALYZER_VERSION}"`;
  if (!Array.isArray(obj.messages)) return "messages must be an array";
  if (!Array.isArray(obj.steps)) return "steps must be an array";

  const messageIds = new Set<string>();
  for (const m of obj.messages) {
    if (typeof m !== "object" || m === null) return "message must be an object";
    const mo = m as Record<string, unknown>;
    const mkeys = Object.keys(mo).sort();
    if (JSON.stringify(mkeys) !== JSON.stringify(["id", "source", "text"])) {
      return "message must have exactly keys: id, source, text";
    }
    if (!isValidId(mo.id)) return `invalid message id: ${String(mo.id)}`;
    if (messageIds.has(mo.id)) return `duplicate message id: ${mo.id}`;
    messageIds.add(mo.id);
    if (!VALID_SOURCES.has(mo.source as MessageSource)) return `invalid source: ${String(mo.source)}`;
    if (typeof mo.text !== "string") return "message text must be a string";
  }

  const stepIds = new Set<string>();
  for (const s of obj.steps) {
    if (typeof s !== "object" || s === null) return "step must be an object";
    const so = s as Record<string, unknown>;
    const skeys = Object.keys(so).sort();
    if (JSON.stringify(skeys) !== JSON.stringify(["id", "text"])) {
      return "step must have exactly keys: id, text";
    }
    if (!isValidId(so.id)) return `invalid step id: ${String(so.id)}`;
    if (stepIds.has(so.id)) return `duplicate step id: ${so.id}`;
    stepIds.add(so.id);
    if (typeof so.text !== "string") return "step text must be a string";
  }

  return null;
}

// ─── Target extraction ───

interface TargetMatch {
  target: string;
  start: number;
  end: number;
}

function extractTargets(text: string, baseOffset: number): TargetMatch[] {
  const targets: TargetMatch[] = [];
  const capturedRanges: Array<[number, number]> = [];

  // 1. Backtick-quoted: `filename`
  const backtickRegex = /`([^`]+)`/g;
  let match;
  while ((match = backtickRegex.exec(text)) !== null) {
    targets.push({ target: match[1]!, start: baseOffset + match.index + 1, end: baseOffset + match.index + match[0].length - 1 });
    capturedRanges.push([match.index, match.index + match[0].length]);
  }

  // 2. Quoted: "filename" or "filename"
  const quoteRegex = /["“„]([^"”"]+)["”"]/g;
  while ((match = quoteRegex.exec(text)) !== null) {
    const already = capturedRanges.some(([s, e]) => match!.index >= s && match!.index < e);
    if (!already) {
      targets.push({ target: match[1]!, start: baseOffset + match.index + 1, end: baseOffset + match.index + match[0].length - 1 });
      capturedRanges.push([match.index, match.index + match[0].length]);
    }
  }

  // 3. File paths with extensions: src/a.py, tests/test_a.py, config.toml
  const pathRegex = /(?<![\w`"])([a-zA-Z0-9_./\\-]+\.[a-zA-Z0-9]{1,10})(?![\w"`])/g;
  while ((match = pathRegex.exec(text)) !== null) {
    const already = capturedRanges.some(([s, e]) => match!.index >= s && match!.index < e);
    if (!already) {
      targets.push({ target: match[1]!, start: baseOffset + match.index, end: baseOffset + match.index + match[1]!.length });
      capturedRanges.push([match.index, match.index + match[0].length]);
    }
  }

  // 4. Bare well-known filenames
  const bareRegex = /(?<![\w.`"])(README|Makefile|Dockerfile|LICENSE|CHANGELOG|package\.json)(?![\w."`])/g;
  while ((match = bareRegex.exec(text)) !== null) {
    const already = capturedRanges.some(([s, e]) => match!.index >= s && match!.index < e);
    if (!already) {
      targets.push({ target: match[1]!, start: baseOffset + match.index, end: baseOffset + match.index + match[1]!.length });
      capturedRanges.push([match.index, match.index + match[0].length]);
    }
  }

  return targets.sort((a, b) => a.start - b.start);
}

// ─── Tokenization ───

interface Token {
  text: string;
  lower: string;
  start: number;
  end: number;
}

function tokenize(text: string, baseOffset: number): Token[] {
  const tokens: Token[] = [];
  const regex = /[\p{L}\p{N}_-]+/gu;
  let match;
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

// ─── Language detection ───

function detectLanguage(tokens: Token[]): "en" | "ro" | "mixed" {
  let enCount = 0;
  let roCount = 0;
  const roDiacritics = new Set(["ă", "â", "î", "ș", "ț", "Ă", "Â", "Î", "Ș", "Ț"]);
  const enVerbs = new Set(["add", "remove", "fix", "test", "build", "install", "push", "save", "audit", "update", "create", "delete", "modify", "change", "the", "and", "to", "not"]);
  const roVerbs = new Set(["adaugă", "șterge", "repară", "testează", "construiește", "instalează", "salvează", "actualizează", "creează", "modifică", "analizează", "verifică", "și", "nu", "pe", "la", "cu"]);

  for (const t of tokens) {
    if ([...t.text].some((c) => roDiacritics.has(c))) roCount++;
    if (enVerbs.has(t.lower)) enCount++;
    if (roVerbs.has(t.lower)) roCount++;
  }

  if (enCount > 0 && roCount > 0) return "mixed";
  if (roCount > enCount) return "ro";
  return "en";
}

// ─── Clause extraction ───

interface DirectiveSegment {
  text: string;
  start: number;
  end: number;
  targets: TargetMatch[];
}

/**
 * Splits message text into directive segments.
 * Strategy:
 * 1. Split on newlines
 * 2. Split on sentence-ending punctuation (not filename periods)
 * 3. Split on commas, then merge continuation segments (those without verbs)
 *    with the previous directive segment
 */
function extractDirectiveSegments(text: string): DirectiveSegment[] {
  // Step 1: Split on newlines first
  const lineSegments: Array<{ text: string; start: number }> = [];
  let lineStart = 0;
  for (let i = 0; i <= text.length; i++) {
    if (i === text.length || text[i] === "\n") {
      const lineText = text.slice(lineStart, i);
      if (lineText.trim().length > 0) {
        const leadingWs = lineText.length - lineText.trimStart().length;
        lineSegments.push({ text: lineText.trim(), start: lineStart + leadingWs });
      }
      lineStart = i + 1;
    }
  }

  // Step 2 & 3: For each line, split on sentence punctuation and commas
  const rawParts: Array<{ text: string; start: number; end: number }> = [];
  for (const line of lineSegments) {
    const parts = splitLineIntoParts(line.text, line.start);
    rawParts.push(...parts);
  }

  // Step 4: Extract targets for each segment
  return rawParts.map((seg) => ({
    text: seg.text,
    start: seg.start,
    end: seg.end,
    targets: extractTargets(seg.text, seg.start),
  }));
}

function splitLineIntoParts(lineText: string, baseOffset: number): Array<{ text: string; start: number; end: number }> {
  const parts: Array<{ text: string; start: number; end: number }> = [];

  // First, split on sentence-ending punctuation that's NOT a filename period
  // A filename period: preceded by alphanumeric AND followed by alphanumeric (no space)
  const sentenceParts: Array<{ text: string; start: number }> = [];
  let partStart = 0;
  for (let i = 0; i < lineText.length; i++) {
    const char = lineText[i];
    if (char === "." || char === "!" || char === "?") {
      const prev = lineText[i - 1];
      const next = lineText[i + 1];
      // Check if this is a filename period (e.g., "a.py", "README.md")
      const isFilenamePeriod = prev && /[a-zA-Z0-9]/.test(prev) && next && /[a-zA-Z0-9]/.test(next);
      if (!isFilenamePeriod) {
        // Check if followed by space+uppercase or end of string
        const after = lineText.slice(i + 1);
        const trimmed = after.trimStart();
        const nextChar = trimmed[0];
        const isEnd = trimmed.length === 0;
        const nextUpper = nextChar && /[A-Z0-9ĂÂÎȘȚ]/.test(nextChar);
        if (isEnd || nextUpper) {
          const partText = lineText.slice(partStart, i + 1).trim();
          if (partText.length > 0) {
            const leadingWs = lineText.slice(partStart, i + 1).length - lineText.slice(partStart, i + 1).trimStart().length;
            sentenceParts.push({ text: partText, start: baseOffset + partStart + leadingWs });
          }
          partStart = i + 1 + (after.length - trimmed.length);
          i = partStart - 1;
          continue;
        }
      }
    }
  }
  // Remaining part
  const remaining = lineText.slice(partStart).trim();
  if (remaining.length > 0) {
    const leadingWs = lineText.slice(partStart).length - lineText.slice(partStart).trimStart().length;
    sentenceParts.push({ text: remaining, start: baseOffset + partStart + leadingWs });
  }

  // Now split each sentence part on commas
  for (const sp of sentenceParts) {
    const commaParts = splitOnCommas(sp.text, sp.start);
    parts.push(...commaParts);
  }

  // Merge continuation parts (those without action verbs) with previous part
  const merged: Array<{ text: string; start: number; end: number }> = [];
  for (const part of parts) {
    const tokens = tokenize(part.text, part.start);
    const hasVerb = tokens.some((t) => ALL_ACTION_VERBS.has(t.lower));
    const hasTargets = extractTargets(part.text, part.start).length > 0;

    if (!hasVerb && !hasTargets && merged.length > 0) {
      // Continuation of previous part (e.g., "exemplu.json și config.toml" after "păstrează intacte README.md")
      // Actually if it has targets but no verb, it might be a coordinated target
      // Let's merge if no verb AND (no targets OR previous part had targets)
      const prev = merged[merged.length - 1]!;
      merged[merged.length - 1] = {
        text: prev.text + ", " + part.text,
        start: prev.start,
        end: part.end,
      };
    } else if (!hasVerb && hasTargets && merged.length > 0) {
      // Coordinated targets: "exemplu.json și config.toml" - merge with previous
      const prev = merged[merged.length - 1]!;
      merged[merged.length - 1] = {
        text: prev.text + ", " + part.text,
        start: prev.start,
        end: part.end,
      };
    } else {
      merged.push(part);
    }
  }

  return merged;
}

function splitOnCommas(text: string, baseOffset: number): Array<{ text: string; start: number; end: number }> {
  const parts: Array<{ text: string; start: number; end: number }> = [];
  let partStart = 0;
  for (let i = 0; i <= text.length; i++) {
    if (i === text.length || text[i] === ",") {
      const partText = text.slice(partStart, i).trim();
      if (partText.length > 0) {
        const leadingWs = text.slice(partStart, i).length - text.slice(partStart, i).trimStart().length;
        parts.push({
          text: partText,
          start: baseOffset + partStart + leadingWs,
          end: baseOffset + partStart + leadingWs + partText.length,
        });
      }
      partStart = i + 1;
    }
  }
  return parts;
}

// ─── Mode detection ───

function matchesWord(text: string, word: string): boolean {
  // Escape regex special chars in the word
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\s|[.,;:!?()])${escaped}(\\s|$|[.,;:!?())])`, "iu").test(text);
}

function matchesPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\s|[.,;:!?()])${escaped}(\\s|$|[.,;:!?())])`, "iu").test(text);
}

function detectMode(text: string, tokens: Token[], isQuestion: boolean, source: MessageSource): ClauseMode {
  if (isQuestion || source !== "user") return "uncertain";

  const lowerText = text.toLowerCase();

  // Forbid patterns — check multi-word modals first
  const hasForbidModal =
    [...RO_FORBID_MODALS].some((m) => matchesPhrase(lowerText, m)) ||
    [...EN_FORBID_MODALS].some((m) => matchesPhrase(lowerText, m));
  const hasNegationWord = [...ALL_NEGATIONS].some((n) => matchesWord(lowerText, n));
  const hasProtectPattern =
    hasNegationWord &&
    (lowerText.includes("modific") || lowerText.includes("change") || lowerText.includes("edit") || lowerText.includes("atinge") || lowerText.includes("touch") || lowerText.includes("șterge") || lowerText.includes("delete") || lowerText.includes("sterge"));

  if (hasForbidModal || hasProtectPattern) return "forbid";

  // Conditional
  const hasConditional =
    [...RO_CONDITIONAL_MODALS].some((m) => matchesPhrase(lowerText, m)) ||
    [...EN_CONDITIONAL_MODALS].some((m) => matchesPhrase(lowerText, m));
  if (hasConditional) return "conditional";

  // Must
  const hasMust =
    [...RO_MUST_MODALS].some((m) => matchesPhrase(lowerText, m)) ||
    [...EN_MUST_MODALS].some((m) => matchesPhrase(lowerText, m));
  if (hasMust) return "must";

  // Optional
  const hasOptional =
    [...RO_OPTIONAL_MODALS].some((m) => matchesPhrase(lowerText, m)) ||
    [...EN_OPTIONAL_MODALS].some((m) => matchesPhrase(lowerText, m));
  if (hasOptional) return "optional";

  // Default: imperative = must
  return "must";
}

// ─── Action extraction ───

function extractAction(tokens: Token[]): string | null {
  for (const t of tokens) {
    if (ALL_ACTION_VERBS.has(t.lower)) return t.lower;
  }
  return null;
}

// ─── Role detection ───

function detectRole(text: string, tokens: Token[], mode: ClauseMode): ClauseRole {
  const lowerText = text.toLowerCase();

  const hasProtectWord =
    [...ROLE_PROTECTED_RO].some((w) => matchesPhrase(lowerText, w)) ||
    [...ROLE_PROTECTED_EN].some((w) => matchesPhrase(lowerText, w));
  const hasNegation = matchesWord(lowerText, "nu") || matchesWord(lowerText, "not") || matchesPhrase(lowerText, "fără") || matchesPhrase(lowerText, "fara") || matchesWord(lowerText, "never");
  const hasModifyWord = lowerText.includes("modific") || lowerText.includes("change") || lowerText.includes("edit") || lowerText.includes("atinge") || lowerText.includes("touch") || lowerText.includes("șterge") || lowerText.includes("sterge") || lowerText.includes("delete") || lowerText.includes("elimina");

  if (mode === "forbid" || hasProtectWord || (hasNegation && hasModifyWord)) {
    return "protected";
  }

  const hasReportWord =
    [...ROLE_REPORT_RO].some((w) => matchesPhrase(lowerText, w)) ||
    [...ROLE_REPORT_EN].some((w) => matchesPhrase(lowerText, w));
  if (hasReportWord) return "report";

  const action = extractAction(tokens);
  if (action) {
    const inputActions = new Set(["read", "audit", "review", "check", "analyze", "compare", "citește", "citeste", "auditează", "auditeaza", "analizează", "analizeaza", "verifică", "verifica", "compara"]);
    const outputActions = new Set(["write", "save", "export", "report", "scrie", "salvează", "salveaza", "exportă", "exporta", "raportează", "raporteaza", "generează", "genereaza", "generate"]);
    if (inputActions.has(action)) return "input";
    if (outputActions.has(action)) return "output";
    return "operation";
  }

  return "unknown";
}

// ─── Question detection ───

function isQuestion(text: string, tokens: Token[]): boolean {
  const trimmed = text.trim();
  if (trimmed.endsWith("?")) return true;
  const firstToken = tokens[0];
  if (!firstToken) return false;
  if (QUESTION_WORDS_EN.has(firstToken.lower)) return true;
  if (QUESTION_WORDS_RO.has(firstToken.lower)) return true;
  const lower = trimmed.toLowerCase();
  const roQuestionStarts = ["ce ", "de ce", "cum ", "când ", "cand ", "unde ", "cine ", "care "];
  if (roQuestionStarts.some((p) => lower.startsWith(p))) return true;
  return false;
}

// ─── Negation scope ───

function detectNegationScope(text: string): string[] {
  const scope: string[] = [];
  const lowerText = text.toLowerCase();
  if (matchesWord(lowerText, "nu") || matchesWord(lowerText, "not") || matchesPhrase(lowerText, "fără") || matchesPhrase(lowerText, "fara") || matchesWord(lowerText, "never") || matchesPhrase(lowerText, "don't") || matchesPhrase(lowerText, "do not")) {
    scope.push("negation");
  }
  for (const word of EN_SCOPE_ONLY) {
    if (matchesWord(lowerText, word)) scope.push(`only:${word}`);
  }
  for (const word of RO_SCOPE_ONLY) {
    if (matchesWord(lowerText, word)) scope.push(`only:${word}`);
  }
  for (const word of EN_SCOPE_EXCEPT) {
    if (matchesPhrase(lowerText, word)) scope.push(`except:${word}`);
  }
  for (const word of RO_SCOPE_EXCEPT) {
    if (matchesPhrase(lowerText, word)) scope.push(`except:${word}`);
  }
  return scope;
}

// ─── Extract clauses from a message ───

function extractClausesFromMessage(
  messageId: string,
  source: MessageSource,
  text: string,
): Clause[] {
  const clauses: Clause[] = [];
  const segments = extractDirectiveSegments(text);
  let clauseCounter = 0;

  for (const segment of segments) {
    const segText = segment.text;
    if (segText.length === 0) continue;

    const tokens = tokenize(segText, segment.start);
    const targets = segment.targets;

    if (tokens.length === 0 && targets.length === 0) continue;

    const lang = detectLanguage(tokens);
    const q = isQuestion(segText, tokens);
    const mode = detectMode(segText, tokens, q, source);
    const action = extractAction(tokens);
    const role = detectRole(segText, tokens, mode);

    // Skip if no actionable content
    if (!action && targets.length === 0 && !q) continue;

    // For segments with multiple targets but one action, create one clause per target
    // EXCEPT when targets are coordinated with "și"/"and" under the same directive
    if (targets.length > 1 && action) {
      // Check if targets are coordinated (separated by "și" or "and" or just listed)
      // For now, create one clause with the first target and note the others
      const target = targets[0]!.target;
      const notes: string[] = [];
      if (source !== "user") notes.push(`source:${source}`);
      if (targets.length > 1) {
        notes.push(`additionalTargets:${targets.slice(1).map((t) => t.target).join(",")}`);
      }

      clauses.push({
        id: `${messageId}-c${clauseCounter++}`,
        messageId,
        start: segment.start,
        end: segment.end,
        mode,
        action: action,
        target,
        role,
        state: "active",
        lang,
        negationScope: detectNegationScope(segText),
        confidence: "high",
        notes,
      });
    } else {
      const target = targets[0]?.target ?? action ?? "unknown";
      const notes: string[] = [];
      if (source !== "user") notes.push(`source:${source}`);

      clauses.push({
        id: `${messageId}-c${clauseCounter++}`,
        messageId,
        start: segment.start,
        end: segment.end,
        mode,
        action: action ?? "unknown",
        target,
        role,
        state: "active",
        lang,
        negationScope: detectNegationScope(segText),
        confidence: action || targets.length > 0 ? "high" : "low",
        notes,
      });
    }
  }

  return clauses;
}

// ─── Supersession detection ───

function detectSupersessions(clauses: Clause[], messages: AnalyzerInput["messages"]): void {
  const byTarget = new Map<string, Clause[]>();
  for (const c of clauses) {
    if (c.target === "unknown") continue;
    const key = `${c.action}::${c.target}`;
    if (!byTarget.has(key)) byTarget.set(key, []);
    byTarget.get(key)!.push(c);
  }

  const messageOrder = new Map(messages.map((m, i) => [m.id, i]));

  for (const group of byTarget.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => (messageOrder.get(a.messageId) ?? 0) - (messageOrder.get(b.messageId) ?? 0));

    for (let i = 0; i < group.length - 1; i++) {
      const earlier = group[i]!;
      const later = group[i + 1]!;
      const laterMsg = messages.find((m) => m.id === later.messageId);
      if (!laterMsg || laterMsg.source !== "user") continue;

      const lowerText = laterMsg.text.toLowerCase();
      const isSupersession =
        SUPERSESSION_RO.some((s) => lowerText.includes(s)) ||
        SUPERSESSION_EN.some((s) => lowerText.includes(s));

      if (isSupersession) {
        earlier.state = "superseded";
        later.notes.push(`supersedes:${earlier.id}`);
      }
    }
  }
}

// ─── Step linking ───

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function linkClausesToSteps(clauses: Clause[], steps: AnalyzerInput["steps"]): ClauseLink[] {
  const links: ClauseLink[] = [];
  for (const clause of clauses) {
    if (clause.state !== "active") continue;
    for (const step of steps) {
      const stepNorm = normalizeForMatch(step.text);
      const actionNorm = normalizeForMatch(clause.action);
      const targetNorm = normalizeForMatch(clause.target);

      const coversAction = stepNorm.includes(actionNorm);
      const coversTarget = stepNorm.includes(targetNorm);

      // Also check additional targets from notes
      const additionalTargets = clause.notes
        .filter((n) => n.startsWith("additionalTargets:"))
        .flatMap((n) => n.replace("additionalTargets:", "").split(","));
      const coversAdditional = additionalTargets.some((t) => stepNorm.includes(normalizeForMatch(t)));

      if ((coversAction && coversTarget) || (coversAction && coversAdditional)) {
        links.push({
          clauseId: clause.id,
          stepId: step.id,
          relation: "covers",
          reason: `step mentions action '${clause.action}' and target '${clause.target}'`,
        });
      } else if (coversAction || coversTarget || coversAdditional) {
        links.push({
          clauseId: clause.id,
          stepId: step.id,
          relation: "partial",
          reason: `step partially matches clause`,
        });
      }
    }
  }
  return links;
}

// ─── Gap detection ───

function detectGaps(clauses: Clause[], links: ClauseLink[]): Gap[] {
  const gaps: Gap[] = [];
  const coveredClauseIds = new Set(links.filter((l) => l.relation === "covers").map((l) => l.clauseId));
  const partiallyCoveredClauseIds = new Set(links.filter((l) => l.relation === "partial").map((l) => l.clauseId));

  for (const clause of clauses) {
    if (clause.state !== "active") continue;
    if (clause.mode === "uncertain") continue;
    if (coveredClauseIds.has(clause.id)) continue;

    // Check additional targets too
    const additionalTargets = clause.notes
      .filter((n) => n.startsWith("additionalTargets:"))
      .flatMap((n) => n.replace("additionalTargets:", "").split(","));
    const allTargetsCovered = additionalTargets.every((t) =>
      links.some((l) => l.clauseId === clause.id && l.relation === "covers"),
    );

    if (partiallyCoveredClauseIds.has(clause.id) || !allTargetsCovered) {
      gaps.push({
        clauseId: clause.id,
        kind: partiallyCoveredClauseIds.has(clause.id) ? "partial" : "missing",
        description: `Requirement '${clause.action} ${clause.target}' is not fully addressed by the plan`,
      });
    }
  }
  return gaps;
}

// ─── Questions and risks ───

function detectQuestions(clauses: Clause[]): Question[] {
  const questions: Question[] = [];
  for (const clause of clauses) {
    if (clause.mode === "uncertain") {
      questions.push({
        id: `q-${clause.id}`,
        clauseIds: [clause.id],
        text: `Could you clarify: "${clause.action} ${clause.target}"?`,
        priority: clause.confidence === "low" ? "high" : "medium",
      });
    }
  }
  return questions;
}

function detectRisks(clauses: Clause[], gaps: Gap[], links: ClauseLink[]): Risk[] {
  const risks: Risk[] = [];
  const coveredIds = new Set(links.filter((l) => l.relation === "covers").map((l) => l.clauseId));

  for (const clause of clauses) {
    if ((clause.mode === "forbid" || clause.role === "protected") && clause.state === "active" && !coveredIds.has(clause.id)) {
      risks.push({
        category: "lost_prohibition",
        clauseIds: [clause.id],
        stepIds: [],
        severity: "warning",
        description: `Prohibition/protection '${clause.action} ${clause.target}' is not enforced by any plan step`,
      });
    }
  }

  return risks;
}

// ─── Main entry point ───

export function analyze(input: unknown): AnalyzerOutput {
  const error = validateAnalyzerInput(input);
  if (error !== null) {
    throw new Error(`Invalid analyzer input: ${error}`);
  }
  const validInput = input as AnalyzerInput;

  let allClauses: Clause[] = [];
  for (const message of validInput.messages) {
    const clauses = extractClausesFromMessage(message.id, message.source, message.text);
    allClauses = allClauses.concat(clauses);
  }

  detectSupersessions(allClauses, validInput.messages);

  const links = linkClausesToSteps(allClauses, validInput.steps);
  const gaps = detectGaps(allClauses, links);
  const questions = detectQuestions(allClauses);
  const risks = detectRisks(allClauses, gaps, links);

  return {
    v: ANALYZER_VERSION,
    clauses: allClauses,
    links,
    gaps,
    questions,
    risks,
  };
}
