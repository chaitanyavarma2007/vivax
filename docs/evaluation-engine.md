# Deterministic Evaluation Engine

VivaX intentionally excludes all AI, ML, LLM, and external semantic evaluation services. Every automated grading decision is **100% deterministic, rule-based, reproducible, and explainable**.

## 1. Strategy Design Pattern
All evaluators implement `EvaluationStrategy` (`backend/src/evaluation/EvaluationStrategy.ts`):
- Input: `(submittedAnswer, questionSnapshot, ruleSnapshot)`
- Output: `{ awardedMarks, maximumMarks, evaluationStatus, matchedRules, explanation, manualReviewRequired }`

`EvaluationEngine` dispatches by `ruleSnapshot.strategyType` and enforces global scoring invariants:
- `0 <= awardedMarks <= maximumMarks` (unless `allowNegativeMarks` is explicitly enabled)
- Results rounded consistently to 2 decimal places.

## 2. Implemented Strategies
1. **MultipleChoiceEvaluationStrategy**: Compares `selectedOptionId` (or label fallback) against `correctOptionId`.
2. **BooleanEvaluationStrategy**: Parses canonical boolean values (`true`/`false`/`yes`/`no`) and rejects invalid tokens.
3. **ExactMatchEvaluationStrategy**: Applies configurable case folding, whitespace normalization, and punctuation stripping before comparing against `expectedAnswer` and `acceptedAlternatives`.
4. **NumericalEvaluationStrategy**: Validates finite numeric strings via strict regex (`NUMERIC_PATTERN`) and verifies `|submitted - expected|` against configurable `ABSOLUTE` or `RELATIVE` tolerance.
5. **KeywordEvaluationStrategy**:
   - Tokenizes text into normalized whole-word tokens to eliminate substring false-positives (e.g., `"or"` never matches inside `"sort"`).
   - Evaluates faculty-configured `requiredKeywordGroups` (with synonyms/alternatives) and `optionalKeywords`.
   - Counts each group **at most once** to prevent keyword stuffing.
   - Flags `prohibitedExpressions` for manual faculty review (`PENDING_REVIEW`).
   - Preserves the VivaX default scoring model: **2 marks** (full), **1 mark** (partial), **0 marks** (incorrect).
   - **Important limitation**: Keyword matching verifies lexical token presence only and never claims semantic or conceptual understanding.
6. **ManualEvaluationStrategy**: Marks `DESCRIPTIVE` and `ORAL_RESPONSE` submissions as `PENDING_REVIEW` (`manualReviewRequired = true`) for faculty rubric grading. Exam publication is strictly blocked until all required manual reviews are completed.
