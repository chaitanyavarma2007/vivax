import { EvaluationStatus, QuestionType, StrategyType } from '@prisma/client';
import { EvaluationEngine } from '../../src/evaluation/EvaluationEngine';
import { containsWholeTerm, normalizeAnswerText, tokenizeText } from '../../src/evaluation/normalizer';
import { QuestionSnapshot } from '../../src/evaluation/types';

function makeQuestion(
  questionType: QuestionType,
  maximumMarks = 2,
  options?: Array<{ id: string; label: string; optionText: string }>
): QuestionSnapshot {
  return {
    id: 'q-1',
    topic: 'Algorithms',
    questionText: 'Sample question',
    questionType,
    difficulty: 'MEDIUM',
    maximumMarks,
    options,
  };
}

describe('Deterministic EvaluationEngine', () => {
  const engine = new EvaluationEngine();

  describe('Answer normalization & tokenization', () => {
    it('normalizes case, extra whitespace, and punctuation cleanly', () => {
      expect(normalizeAnswerText('  Binary   Search, Tree! ')).toBe('binary search tree');
      expect(
        normalizeAnswerText('T(n) = 2T(n/2) + O(n)', {
          caseSensitive: false,
          ignorePunctuation: false,
          normalizeWhitespace: true,
        })
      ).toBe('t(n) = 2t(n/2) + o(n)');
    });

    it('matches whole words/phrases and rejects substring false positives', () => {
      const tokens = tokenizeText('Quick sort is fast.');
      expect(containsWholeTerm(tokens, 'sort')).toBe(true);
      expect(containsWholeTerm(tokens, 'or')).toBe(false); // must NOT match "or" inside "sort"
    });
  });

  describe('MultipleChoiceEvaluationStrategy', () => {
    const q = makeQuestion(QuestionType.MULTIPLE_CHOICE, 2, [
      { id: 'opt-a', label: 'A', optionText: 'O(n)' },
      { id: 'opt-b', label: 'B', optionText: 'O(log n)' },
    ]);

    it('awards full marks for correct option and 0 for wrong or empty', () => {
      const rule = {
        strategyType: StrategyType.MULTIPLE_CHOICE,
        configuration: { correctOptionId: 'opt-b', correctOptionLabel: 'B' },
      };

      expect(engine.evaluateAnswer({ selectedOptionId: 'opt-b' }, q, rule).awardedMarks).toBe(2);
      expect(engine.evaluateAnswer({ selectedOptionId: 'opt-a' }, q, rule).awardedMarks).toBe(0);
      expect(engine.evaluateAnswer({}, q, rule).awardedMarks).toBe(0);
    });
  });

  describe('BooleanEvaluationStrategy', () => {
    const q = makeQuestion(QuestionType.TRUE_FALSE, 2);

    it('evaluates true/false strings deterministically and rejects invalid strings', () => {
      const rule = { strategyType: StrategyType.BOOLEAN, configuration: { expectedBoolean: false } };
      expect(engine.evaluateAnswer({ answerText: 'False' }, q, rule).awardedMarks).toBe(2);
      expect(engine.evaluateAnswer({ answerText: 'TRUE' }, q, rule).awardedMarks).toBe(0);
      expect(engine.evaluateAnswer({ answerText: 'maybe' }, q, rule).awardedMarks).toBe(0);
    });
  });

  describe('ExactMatchEvaluationStrategy', () => {
    const q = makeQuestion(QuestionType.EXACT_ANSWER, 2);

    it('matches expected answer and accepted alternatives after normalization', () => {
      const rule = {
        strategyType: StrategyType.EXACT_MATCH,
        configuration: {
          expectedAnswer: 'Queue',
          acceptedAlternatives: ['FIFO Queue'],
          caseSensitive: false,
          ignorePunctuation: true,
        },
      };

      expect(engine.evaluateAnswer({ answerText: '  queue! ' }, q, rule).awardedMarks).toBe(2);
      expect(engine.evaluateAnswer({ answerText: 'fifo   queue' }, q, rule).awardedMarks).toBe(2);
      expect(engine.evaluateAnswer({ answerText: 'Stack' }, q, rule).awardedMarks).toBe(0);
    });
  });

  describe('NumericalEvaluationStrategy', () => {
    const q = makeQuestion(QuestionType.NUMERICAL, 2);

    it('supports absolute and relative tolerances and rejects invalid inputs', () => {
      const absRule = {
        strategyType: StrategyType.NUMERICAL,
        configuration: { expectedNumber: 100, toleranceType: 'ABSOLUTE' as const, tolerance: 2 },
      };
      expect(engine.evaluateAnswer({ answerText: '98.5' }, q, absRule).awardedMarks).toBe(2);
      expect(engine.evaluateAnswer({ answerText: '103' }, q, absRule).awardedMarks).toBe(0);
      expect(engine.evaluateAnswer({ answerText: 'NaN' }, q, absRule).awardedMarks).toBe(0);
      expect(engine.evaluateAnswer({ answerText: '100abc' }, q, absRule).awardedMarks).toBe(0);

      const relRule = {
        strategyType: StrategyType.NUMERICAL,
        configuration: { expectedNumber: 200, toleranceType: 'RELATIVE' as const, tolerance: 0.05 },
      };
      expect(engine.evaluateAnswer({ answerText: '209' }, q, relRule).awardedMarks).toBe(2);
      expect(engine.evaluateAnswer({ answerText: '215' }, q, relRule).awardedMarks).toBe(0);
    });
  });

  describe('KeywordEvaluationStrategy', () => {
    const q = makeQuestion(QuestionType.KEYWORD_SHORT_ANSWER, 2);
    const rule = {
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'Linked list', terms: ['linked list', 'chain'], weight: 1 },
          { label: 'Hash index', terms: ['hash', 'bucket'], weight: 1 },
        ],
        optionalKeywords: [{ term: 'load factor', weight: 0.5 }],
        prohibitedExpressions: ['always o(1) worst case'],
        fullMarksThreshold: 0.8,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    };

    it('awards 2 marks for full match, 1 mark for partial match, and 0 for no match', () => {
      const full = engine.evaluateAnswer(
        { answerText: 'Each hash bucket stores a linked list to handle collisions.' },
        q,
        rule
      );
      expect(full.awardedMarks).toBe(2);

      const partial = engine.evaluateAnswer(
        { answerText: 'It uses a linked list for collisions.' },
        q,
        rule
      );
      expect(partial.awardedMarks).toBe(1);

      const zero = engine.evaluateAnswer({ answerText: 'It sorts all keys.' }, q, rule);
      expect(zero.awardedMarks).toBe(0);
    });

    it('prevents repeated keywords from inflating marks', () => {
      const stuffed = engine.evaluateAnswer(
        { answerText: 'linked list linked list linked list linked list' },
        q,
        rule
      );
      expect(stuffed.awardedMarks).toBe(1); // Only 1 group matched -> partial, never 2!
    });

    it('flags prohibited expressions for manual review', () => {
      const flagged = engine.evaluateAnswer(
        { answerText: 'Separate chaining uses a hash linked list and is always O(1) worst case.' },
        q,
        rule
      );
      expect(flagged.manualReviewRequired).toBe(true);
      expect(flagged.evaluationStatus).toBe(EvaluationStatus.PENDING_REVIEW);
    });
  });

  describe('ManualEvaluationStrategy & Score Invariants', () => {
    it('queues descriptive and oral answers for manual review without claiming auto-grading', () => {
      const q = makeQuestion(QuestionType.ORAL_RESPONSE, 2);
      const out = engine.evaluateAnswer(
        { answerText: 'Student explanation', recordingReference: 'rec.webm' },
        q,
        { strategyType: StrategyType.MANUAL, configuration: {} }
      );
      expect(out.manualReviewRequired).toBe(true);
      expect(out.evaluationStatus).toBe(EvaluationStatus.PENDING_REVIEW);
    });

    it('never allows awardedMarks to exceed maximumMarks or drop below 0', () => {
      const q = makeQuestion(QuestionType.KEYWORD_SHORT_ANSWER, 2);
      const out = engine.evaluateAnswer(
        { answerText: 'alpha' },
        q,
        {
          strategyType: StrategyType.KEYWORD,
          configuration: {
            requiredKeywordGroups: [{ terms: ['alpha'], weight: 1 }],
            partialMarks: 50,
            fullMarksThreshold: 0.9,
            partialMarksThreshold: 0.2,
          },
        }
      );
      expect(out.awardedMarks).toBeLessThanOrEqual(2);
      expect(out.awardedMarks).toBeGreaterThanOrEqual(0);
    });
  });
});
