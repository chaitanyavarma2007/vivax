import { QuestionType, StrategyType } from '@prisma/client';
import { EvaluationStrategy } from './EvaluationStrategy';
import { MultipleChoiceEvaluationStrategy } from './MultipleChoiceEvaluationStrategy';
import { BooleanEvaluationStrategy } from './BooleanEvaluationStrategy';
import { ExactMatchEvaluationStrategy } from './ExactMatchEvaluationStrategy';
import { NumericalEvaluationStrategy } from './NumericalEvaluationStrategy';
import { KeywordEvaluationStrategy } from './KeywordEvaluationStrategy';
import { ManualEvaluationStrategy } from './ManualEvaluationStrategy';
import {
  EvaluationOutput,
  EvaluationRuleSnapshot,
  QuestionSnapshot,
  SubmittedAnswerInput,
} from './types';

export class EvaluationEngine {
  private readonly strategies: Map<StrategyType, EvaluationStrategy>;

  constructor() {
    this.strategies = new Map<StrategyType, EvaluationStrategy>([
      [StrategyType.MULTIPLE_CHOICE, new MultipleChoiceEvaluationStrategy()],
      [StrategyType.BOOLEAN, new BooleanEvaluationStrategy()],
      [StrategyType.EXACT_MATCH, new ExactMatchEvaluationStrategy()],
      [StrategyType.NUMERICAL, new NumericalEvaluationStrategy()],
      [StrategyType.KEYWORD, new KeywordEvaluationStrategy()],
      [StrategyType.MANUAL, new ManualEvaluationStrategy()],
    ]);
  }

  public static resolveDefaultStrategyType(questionType: QuestionType): StrategyType {
    switch (questionType) {
      case QuestionType.MULTIPLE_CHOICE:
        return StrategyType.MULTIPLE_CHOICE;
      case QuestionType.TRUE_FALSE:
        return StrategyType.BOOLEAN;
      case QuestionType.EXACT_ANSWER:
        return StrategyType.EXACT_MATCH;
      case QuestionType.NUMERICAL:
        return StrategyType.NUMERICAL;
      case QuestionType.KEYWORD_SHORT_ANSWER:
        return StrategyType.KEYWORD;
      case QuestionType.DESCRIPTIVE:
      case QuestionType.ORAL_RESPONSE:
      default:
        return StrategyType.MANUAL;
    }
  }

  public evaluateAnswer(
    submittedAnswer: SubmittedAnswerInput,
    questionSnapshot: QuestionSnapshot,
    ruleSnapshot: EvaluationRuleSnapshot
  ): EvaluationOutput {
    const strategyType =
      ruleSnapshot.strategyType ??
      EvaluationEngine.resolveDefaultStrategyType(questionSnapshot.questionType);

    const strategy = this.strategies.get(strategyType) ?? this.strategies.get(StrategyType.MANUAL)!;
    const rawResult = strategy.evaluate(submittedAnswer, questionSnapshot, ruleSnapshot);

    // Enforce global score invariants: never negative (unless explicitly allowed) and never > maximumMarks
    const allowNegative = ruleSnapshot.configuration.allowNegativeMarks === true;
    const boundedMarks = Math.min(
      questionSnapshot.maximumMarks,
      allowNegative ? rawResult.awardedMarks : Math.max(0, rawResult.awardedMarks)
    );

    return {
      ...rawResult,
      awardedMarks: Math.round(boundedMarks * 100) / 100,
      maximumMarks: questionSnapshot.maximumMarks,
    };
  }
}

export const evaluationEngine = new EvaluationEngine();
