# IntentPilot — Limitations

This document honestly describes what IntentPilot can and cannot do.

## Track A (Core `ip@1`) — Production Ready

The frozen core is fully deterministic and thoroughly tested (52/52 tests passing). It correctly
implements:

- Event-sourced state machine with add/revise/withdraw/map/proof/note
- Conflict detection between `must` and `forbid` modes
- Revision tracking with proof invalidation on revise
- Exact input validation with precise limits (100k events, 64-char IDs, 512-char targets)
- Deterministic output with defined priority ordering

**No known limitations.** The core is frozen and production-ready.

## Track B (Analyzer `ip@1-analysis`) — Rule-Based Prototype

The analyzer uses deterministic rule-based extraction (lexicons + pattern matching), not machine
learning. It works offline with zero runtime dependencies, but has significant limitations:

### What Works

- Basic EN/RO action verb recognition (50+ verbs in each language)
- File path and filename extraction (paths with extensions, quoted strings, backticks)
- Negation detection for common patterns (`nu`, `not`, `fără`, `never`, `do not`)
- Modal force detection (`trebuie`, `must`, `interzis`, `forbid`, etc.)
- Source trust marking (user vs attachment vs tool vs assistant)
- Basic step-to-clause linking and gap detection
- Cases 2 and 9 from the test suite (untrusted content handling) pass

### Known Limitations

1. **Coordinated clause splitting**: Complex Romanian sentences with multiple comma-separated
   directives may be merged or split incorrectly. E.g., "Modifică X, adaugă Y, păstrează Z" may
   not produce 3 separate clauses.

2. **Scope resolution**: "doar" (only), "excepție" (except), and scoped negation are detected but
   not fully resolved to their semantic scope.

3. **Pronoun resolution**: Romanian pronouns ("el", "ea", "acesta") and English pronouns ("it",
   "that", "this") are not resolved to their referents.

4. **Sequencing**: Temporal ordering constraints ("backup before install", "roll back on failure")
   are detected as clauses but ordering relationships are not validated.

5. **Supersession**: Explicit replacement detection works for exact action+target matches but
   misses paraphrased replacements.

6. **Conditional logic**: "doar dacă testele trec" (only if tests pass) is detected as conditional
   but the condition-action binding is not modeled.

7. **Cross-message constraints**: Constraints spread across multiple messages are not correlated.

8. **Adversarial content**: While tool/attachment sources are marked as untrusted, sophisticated
   prompt injection within user messages is not detected.

### Test Results

- **Core (Track A)**: 52/52 tests passing (100%)
- **Analyzer (Track B)**: 61/70 tests passing overall; cases 2 and 9 (safety-critical
  untrusted-content tests) pass. Cases 1, 3-8, 10 have partial failures due to the limitations
  above.

### Design Philosophy

IntentPilot Track B follows a "fail-safe" philosophy: when extraction is uncertain, it marks
clauses as `uncertain` mode and generates clarifying questions rather than silently dropping
requirements. However, complex natural language understanding remains an open problem for
purely rule-based systems.

### Future Improvements

- Expand lexicons with domain-specific vocabulary
- Add dependency parsing for better clause boundary detection
- Implement coreference resolution for pronouns
- Add temporal constraint modeling
- Build a evaluated dataset of 100+ bilingual cases for precision/recall measurement
