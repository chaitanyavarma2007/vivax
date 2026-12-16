import { DifficultyLevel, QuestionType, StrategyType } from '@prisma/client';
import {
  QuestionBankCandidate,
  QuestionSelectionService,
} from '../../src/modules/selection/questionSelection.service';
import { SeededRandomGenerator } from '../../src/utils/random';

function makeCandidate(
  id: string,
  difficulty: DifficultyLevel,
  topic: string,
  isActive = true
): QuestionBankCandidate {
  return {
    id,
    subjectId: 'subj-1',
    topic,
    questionText: `Question ${id}`,
    questionType: QuestionType.MULTIPLE_CHOICE,
    difficulty,
    maximumMarks: 2,
    isActive,
    options: [
      { id: `${id}-a`, label: 'A', optionText: 'Option A', isCorrect: true, optionOrder: 1 },
      { id: `${id}-b`, label: 'B', optionText: 'Option B', isCorrect: false, optionOrder: 2 },
    ],
    evaluationRule: {
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: { correctOptionId: `${id}-a`, correctOptionLabel: 'A' },
    },
  };
}

describe('QuestionSelectionService', () => {
  const service = new QuestionSelectionService();

  it('selects unique questions matching difficulty distribution and strips isCorrect from student snapshot', () => {
    const bank: QuestionBankCandidate[] = [
      makeCandidate('q1', DifficultyLevel.EASY, 'Trees'),
      makeCandidate('q2', DifficultyLevel.EASY, 'Trees'),
      makeCandidate('q3', DifficultyLevel.EASY, 'Graphs'),
      makeCandidate('q4', DifficultyLevel.MEDIUM, 'Hashing'),
      makeCandidate('q5', DifficultyLevel.MEDIUM, 'Sorting'),
      makeCandidate('q6', DifficultyLevel.HARD, 'DP'),
      makeCandidate('q7', DifficultyLevel.HARD, 'Graphs'),
      makeCandidate('q8', DifficultyLevel.EASY, 'Trees', false), // inactive
    ];

    const selected = service.selectQuestions(
      bank,
      {
        questionCount: 5,
        difficultyDistribution: { EASY: 2, MEDIUM: 2, HARD: 1 },
      },
      new SeededRandomGenerator(123)
    );

    expect(selected).toHaveLength(5);
    const ids = selected.map((s) => s.originalQuestionId);
    expect(new Set(ids).size).toBe(5); // Zero duplicates
    expect(ids).not.toContain('q8'); // Inactive excluded

    const diffCounts = selected.reduce(
      (acc, s) => {
        acc[s.questionSnapshot.difficulty] += 1;
        return acc;
      },
      { EASY: 0, MEDIUM: 0, HARD: 0 }
    );
    expect(diffCounts).toEqual({ EASY: 2, MEDIUM: 2, HARD: 1 });

    // Ensure student-facing snapshot never leaks isCorrect
    for (const s of selected) {
      for (const opt of s.questionSnapshot.options) {
        expect((opt as Record<string, unknown>).isCorrect).toBeUndefined();
      }
      expect(s.evaluationRuleSnapshot.configuration.correctOptionId).toBeDefined();
    }
  });

  it('enforces topic distribution constraints alongside difficulty quotas', () => {
    const bank: QuestionBankCandidate[] = [
      makeCandidate('t1', DifficultyLevel.EASY, 'Trees'),
      makeCandidate('t2', DifficultyLevel.MEDIUM, 'Trees'),
      makeCandidate('g1', DifficultyLevel.HARD, 'Graphs'),
      makeCandidate('h1', DifficultyLevel.EASY, 'Hashing'),
      makeCandidate('h2', DifficultyLevel.MEDIUM, 'Hashing'),
    ];

    const selected = service.selectQuestions(
      bank,
      {
        questionCount: 4,
        topicDistribution: { Trees: 2, Graphs: 1 },
      },
      new SeededRandomGenerator(77)
    );

    expect(selected).toHaveLength(4);
    expect(selected.filter((s) => s.questionSnapshot.topic === 'Trees')).toHaveLength(2);
    expect(selected.filter((s) => s.questionSnapshot.topic === 'Graphs')).toHaveLength(1);
  });

  it('produces reproducible order for identical PRNG seeds and different orders across seeds', () => {
    const bank = Array.from({ length: 10 }, (_, i) =>
      makeCandidate(`q${i}`, DifficultyLevel.MEDIUM, 'General')
    );

    const runA = service.selectQuestions(bank, { questionCount: 5 }, new SeededRandomGenerator(99));
    const runB = service.selectQuestions(bank, { questionCount: 5 }, new SeededRandomGenerator(99));
    const runC = service.selectQuestions(bank, { questionCount: 5 }, new SeededRandomGenerator(100));

    expect(runA.map((s) => s.originalQuestionId)).toEqual(runB.map((s) => s.originalQuestionId));
    expect(runA.map((s) => s.originalQuestionId)).not.toEqual(
      runC.map((s) => s.originalQuestionId)
    );
  });

  it('throws EMPTY_QUESTION_BANK when no active questions exist', () => {
    expect(() =>
      service.selectQuestions([makeCandidate('q1', DifficultyLevel.EASY, 'Trees', false)], {
        questionCount: 1,
      })
    ).toThrow(/no active eligible questions/i);
  });

  it('throws descriptive error when bank has insufficient total or difficulty questions', () => {
    const smallBank = [
      makeCandidate('q1', DifficultyLevel.EASY, 'Trees'),
      makeCandidate('q2', DifficultyLevel.EASY, 'Trees'),
    ];

    expect(() => service.selectQuestions(smallBank, { questionCount: 5 })).toThrow(
      /insufficient active questions/i
    );

    expect(() =>
      service.selectQuestions(smallBank, {
        questionCount: 2,
        difficultyDistribution: { HARD: 1 },
      })
    ).toThrow(/insufficient HARD questions/i);
  });
});
