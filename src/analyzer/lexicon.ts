/**
 * Bilingual lexicons for deterministic rule-based extraction.
 * Covers English and Romanian verbs, negation, modals, and scope words.
 */

// ─── English verbs ───
export const EN_ACTION_VERBS = new Set([
  "add", "remove", "delete", "update", "modify", "change", "edit", "create",
  "fix", "repair", "resolve", "audit", "review", "check", "test", "build",
  "install", "uninstall", "push", "pull", "commit", "deploy", "run", "execute",
  "save", "export", "download", "upload", "backup", "restore", "rollback",
  "write", "read", "analyze", "explain", "document", "report", "compare",
  "rename", "move", "copy", "refactor", "optimize", "format", "lint",
  "proceed", "approve", "approved", "keep", "preserve", "read-only",
]);

// ─── Romanian action verbs (with common variants) ───
export const RO_ACTION_VERBS = new Set([
  "adaugă", "adauga", "șterge", "sterge", "elimina", "elimină", "elimina",
  "actualizează", "actualizeaza", "modifică", "modifica", "schimbă", "schimba",
  "editează", "editeaza", "creează", "creeaza", "generează", "genereaza",
  "repară", "repara", "repari", "remediază", "remediaza", "rezolvă", "rezolva",
  "auditează", "auditeaza", "analizează", "analizeaza", "verifică", "verifica",
  "testează", "testeaza", "construiește", "construieste", "build",
  "instalează", "instaleaza", "instalare", "instalarii", "dezinstalează", "dezinstaleaza",
  "publică", "publica", "push", "commit", "rulează", "ruleaza", "execută", "executa",
  "salvează", "salveaza", "exportă", "exporta", "descarcă", "descarca",
  "backup", "restaurează", "restaureaza", "retrogradează", "retrogradeaza",
  "scrie", "citește", "citeste", "explică", "explica", "documentează", "documenteaza",
  "raportează", "raporteaza", "compară", "compara", "redenumește", "redenumeste",
  "mută", "muta", "copiază", "copiaza", "refactorizează", "refactorizeaza",
  "optimizează", "optimizeaza", "formatează", "formateaza",
  "păstrează", "pastreaza", "păstreaza", "menține", "mentine", "pastreaza",
  "continuă", "continua", "continu", "aprobă", "aproba", "approve",
]);

export const ALL_ACTION_VERBS = new Set([...EN_ACTION_VERBS, ...RO_ACTION_VERBS]);

// ─── Negation words ───
export const EN_NEGATIONS = new Set([
  "not", "no", "never", "don't", "doesn't", "didn't", "cannot", "can't",
  "mustn't", "won't", "without", "avoid", "prevent", "prohibit",
]);

export const RO_NEGATIONS = new Set([
  "nu", "fără", "fara", "nici", "nimic", "niciun", "nicio", "deloc",
  "nu trebuie", "nu trebuie să", "interzis", "interzice", "evita", "evită",
]);

export const ALL_NEGATIONS = new Set([...EN_NEGATIONS, ...RO_NEGATIONS]);

// ─── Modal / force words ───
export const EN_MUST_MODALS = new Set(["must", "shall", "required", "required to", "need to", "has to", "have to"]);
export const EN_FORBID_MODALS = new Set(["must not", "mustn't", "forbidden", "prohibited", "do not", "don't", "never"]);
export const EN_OPTIONAL_MODALS = new Set(["should", "could", "may", "might", "optional", "consider", "if needed"]);
export const EN_CONDITIONAL_MODALS = new Set(["if", "when", "unless", "provided that", "as long as", "only if", "only when"]);

export const RO_MUST_MODALS = new Set(["trebuie", "necesar", "obligatoriu", "trebuie să"]);
export const RO_FORBID_MODALS = new Set(["nu trebuie", "interzis", "interzis să", "nu ai voie", "nu are voie"]);
export const RO_OPTIONAL_MODALS = new Set(["poți", "poti", "optional", "dacă vrei", "daca vrei"]);
export const RO_CONDITIONAL_MODALS = new Set(["dacă", "daca", "când", "cand", "cu condiția", "cu conditia"]);

// ─── Scope words ───
export const EN_SCOPE_ONLY = new Set(["only", "just", "solely", "exclusively"]);
export const EN_SCOPE_EXCEPT = new Set(["except", "except for", "besides", "other than"]);
export const RO_SCOPE_ONLY = new Set(["doar", "numai", "exclusiv"]);
export const RO_SCOPE_EXCEPT = new Set(["cu excepția", "cu exceptia", "mai puțin", "mai putin"]);

// ─── Role indicators ───
export const ROLE_PROTECTED_RO = new Set(["păstrează", "pastreaza", "intacte", "intact", "neschimbate", "neschimbate"]);
export const ROLE_PROTECTED_EN = new Set(["keep", "preserve", "intact", "unchanged", "untouched"]);
export const ROLE_REPORT_RO = new Set(["raport", "report", "explică", "explica", "documentează", "documenteaza"]);
export const ROLE_REPORT_EN = new Set(["report", "explain", "document", "summary", "writeup"]);

// ─── Question words ───
export const QUESTION_WORDS_EN = new Set(["what", "why", "how", "when", "where", "who", "which", "is", "are", "was", "were", "did", "does", "do", "can", "could", "would", "should", "has", "have"]);
export const QUESTION_WORDS_RO = new Set(["ce", "de ce", "cum", "când", "cand", "unde", "cine", "care", "este", "sunt", "a fost", "au fost", "a", "au", "poate", "pot"]);

// ─── Supersession patterns ───
export const SUPERSESSION_RO = ["în schimb", "in schimb", "în loc de", "in loc de", "corectează", "corecteaza", "revizuiește", "revizuiesti"];
export const SUPERSESSION_EN = ["instead", "in place of", "correction", "correct", "revise", "revised", "change of plan", "update:", "actually,"];

// ─── Attachment / untrusted source markers ───
export const UNTRUSTED_MARKERS = ["attachment says", "the attachment states", "in the attached file", "log says", "the log shows", "previous agent said", "quoted", ">"];
