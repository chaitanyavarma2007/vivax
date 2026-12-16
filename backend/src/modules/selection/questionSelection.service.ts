import { DifficultyLevel, Prisma, QuestionType, StrategyType } from '@prisma/client';
import { EvaluationEngine } from '../../evaluation/EvaluationEngine';
import { EvaluationRuleConfiguration } from '../../evaluation/types';
import { ApiError } from '../../utils/ApiError';
import { CryptoRandomGenerator, fisherYatesShuffle, RandomGenerator } from '../../utils/random';

export interface QuestionBankCandidate {
  id: string;
  subjectId: string;
  topic: string;
  questionText: string;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  maximumMarks: number;
  isActive: boolean;
  options: Array<{
    id: string;
    label: string;
    optionText: string;
    isCorrect: boolean;
    optionOrder: number;
  }>;
  evaluationRule: {
    strategyType: StrategyType;
    configuration: Prisma.JsonValue;
  } | null;
}

export interface SelectionConstraints {
  questionCount: number;
  difficultyDistribution?: Partial<Record<DifficultyLevel, number>>;
  topicDistribution?: Record<string, number>;
  randomizeOrder?: boolean;
}

export interface SelectedQuestionSnapshotRecord {
  originalQuestionId: string;
  questionOrder: number;
  maximumMarks: number;
  questionSnapshot: {
    id: string;
    topic: string;
    questionText: string;
    questionType: QuestionType;
    difficulty: DifficultyLevel;
    maximumMarks: number;
    options: Array<{
      id: string;
      label: string;
      optionText: string;
      optionOrder: number;
    }>;
  };
  evaluationRuleSnapshot: {
    strategyType: StrategyType;
    configuration: EvaluationRuleConfiguration;
  };
}

/**
 * Independent Question Selection Service.
 *
 * Complexity Analysis:
 * Let N be the number of active eligible questions in the subject bank and K be questionCount.
 * - Deduplication & constraint bucketing: O(N) time, O(N) space.
 * - Unbiased Fisher-Yates shuffling over pools/buckets: O(N) time, O(N) space.
 * - Snapshot construction for K selected questions: O(K) time, O(K) space.
 * Overall Time Complexity: O(N), Overall Space Complexity: O(N).
 */
export class QuestionSelectionService {
  public selectQuestions(
    eligibleQuestions: readonly QuestionBankCandidate[],
    constraints: SelectionConstraints,
    rng: RandomGenerator = new CryptoRandomGenerator()
  ): SelectedQuestionSnapshotRecord[] {
    const activePool = eligibleQuestions.filter((q) => q.isActive);
    const { questionCount, difficultyDistribution, topicDistribution, randomizeOrder = true } =
      constraints;

    if (questionCount <= 0) {
      throw ApiError.badRequest('Examination question count must be positive', 'INVALID_QUESTION_COUNT');
    }

    if (activePool.length === 0) {
      throw ApiError.unprocessable(
        'Question bank has no active eligible questions for this subject',
        'EMPTY_QUESTION_BANK'
      );
    }

    if (activePool.length < questionCount) {
      throw ApiError.unprocessable(
        `Insufficient active questions in bank: requested ${questionCount}, available ${activePool.length}`,
        'INSUFFICIENT_QUESTIONS'
      );
    }

    // Track selected IDs to guarantee zero duplicates within an attempt
    const selectedMap = new Map<string, QuestionBankCandidate>();
    const remainingDifficultyQuota: Record<DifficultyLevel, number> = {
      EASY: difficultyDistribution?.EASY ?? 0,
      MEDIUM: difficultyDistribution?.MEDIUM ?? 0,
      HARD: difficultyDistribution?.HARD ?? 0,
    };

    const totalDifficultyRequested =
      remainingDifficultyQuota.EASY +
      remainingDifficultyQuota.MEDIUM +
      remainingDifficultyQuota.HARD;

    if (totalDifficultyRequested > questionCount) {
      throw ApiError.badRequest(
        `Difficulty distribution sum (${totalDifficultyRequested}) exceeds questionCount (${questionCount})`,
        'INVALID_DIFFICULTY_DISTRIBUTION'
      );
    }

    // 1. Satisfy topic distribution constraints first (preferring questions that also satisfy remaining difficulty quotas)
    if (topicDistribution) {
      const totalTopicRequested = Object.values(topicDistribution).reduce((acc, n) => acc + (n ?? 0), 0);
      if (totalTopicRequested > questionCount) {
        throw ApiError.badRequest(
          `Topic distribution sum (${totalTopicRequested}) exceeds questionCount (${questionCount})`,
          'INVALID_TOPIC_DISTRIBUTION'
        );
      }

      for (const [topic, needed] of Object.entries(topicDistribution)) {
        if (!needed || needed <= 0) continue;

        const topicCandidates = fisherYatesShuffle(
          activePool.filter(
            (q) =>
              !selectedMap.has(q.id) &&
              q.topic.trim().toLowerCase() === topic.trim().toLowerCase()
          ),
          rng
        );

        if (topicCandidates.length < needed) {
          throw ApiError.unprocessable(
            `Insufficient questions for topic "${topic}": requested ${needed}, available ${topicCandidates.length}`,
            'INSUFFICIENT_TOPIC_QUESTIONS'
          );
        }

        // Prioritize candidates matching positive remaining difficulty quotas
        const prioritized = [
          ...topicCandidates.filter((q) => remainingDifficultyQuota[q.difficulty] > 0),
          ...topicCandidates.filter((q) => remainingDifficultyQuota[q.difficulty] <= 0),
        ];

        for (let i = 0; i < needed; i++) {
          const picked = prioritized[i];
          selectedMap.set(picked.id, picked);
          if (remainingDifficultyQuota[picked.difficulty] > 0) {
            remainingDifficultyQuota[picked.difficulty] -= 1;
          }
        }
      }
    }

    // 2. Satisfy remaining difficulty distribution quotas
    const difficulties: DifficultyLevel[] = [
      DifficultyLevel.EASY,
      DifficultyLevel.MEDIUM,
      DifficultyLevel.HARD,
    ];

    for (const diff of difficulties) {
      const needed = remainingDifficultyQuota[diff];
      if (needed <= 0) continue;

      const candidates = fisherYatesShuffle(
        activePool.filter((q) => !selectedMap.has(q.id) && q.difficulty === diff),
        rng
      );

      if (candidates.length < needed) {
        throw ApiError.unprocessable(
          `Insufficient ${diff} questions: requested ${needed} additional, available ${candidates.length}`,
          'INSUFFICIENT_DIFFICULTY_QUESTIONS'
        );
      }

      for (let i = 0; i < needed; i++) {
        selectedMap.set(candidates[i].id, candidates[i]);
      }
    }

    // 3. Fill any remaining slots up to questionCount from unselected active pool
    if (selectedMap.size < questionCount) {
      const remainingNeeded = questionCount - selectedMap.size;
      const leftovers = fisherYatesShuffle(
        activePool.filter((q) => !selectedMap.has(q.id)),
        rng
      );

      if (leftovers.length < remainingNeeded) {
        throw ApiError.unprocessable(
          `Insufficient remaining unique questions: needed ${remainingNeeded}, available ${leftovers.length}`,
          'INSUFFICIENT_QUESTIONS'
        );
      }

      for (let i = 0; i < remainingNeeded; i++) {
        selectedMap.set(leftovers[i].id, leftovers[i]);
      }
    }

    const selectedList = Array.from(selectedMap.values()).slice(0, questionCount);
    const orderedList = randomizeOrder ? fisherYatesShuffle(selectedList, rng) : selectedList;

    // 4. Construct immutable snapshots (stripping isCorrect from student-safe questionSnapshot)
    return orderedList.map((q, index) => {
      const strategyType =
        q.evaluationRule?.strategyType ?? EvaluationEngine.resolveDefaultStrategyType(q.questionType);
      const rawRuleConfig = ((q.evaluationRule?.configuration as EvaluationRuleConfiguration | null) ??
        {}) as EvaluationRuleConfiguration;

      // Ensure MCQ correctOptionId is preserved in rule snapshot even if created via seed/options
      const ruleConfig: EvaluationRuleConfiguration = { ...rawRuleConfig };
      if (q.questionType === QuestionType.MULTIPLE_CHOICE && !ruleConfig.correctOptionId) {
        const correctOpt = q.options.find((opt) => opt.isCorrect);
        if (correctOpt) {
          ruleConfig.correctOptionId = correctOpt.id;
          ruleConfig.correctOptionLabel = correctOpt.label;
        }
      }

      return {
        originalQuestionId: q.id,
        questionOrder: index + 1,
        maximumMarks: q.maximumMarks,
        questionSnapshot: {
          id: q.id,
          topic: q.topic,
          questionText: q.questionText,
          questionType: q.questionType,
          difficulty: q.difficulty,
          maximumMarks: q.maximumMarks,
          options: q.options.map((opt) => ({
            id: opt.id,
            label: opt.label,
            optionText: opt.optionText,
            optionOrder: opt.optionOrder,
          })),
        },
        evaluationRuleSnapshot: {
          strategyType,
          configuration: ruleConfig,
        },
      };
    });
  }
}

export const questionSelectionService = new QuestionSelectionService();
