import { EvaluationStatus, StrategyType } from '@prisma/client';
import { EvaluationStrategy } from './EvaluationStrategy';
import {
  EvaluationOutput,
  EvaluationRuleSnapshot,
  QuestionSnapshot,
  SubmittedAnswerInput,
} from './types';

export class BooleanEvaluationStrategy implements EvaluationStrategy {
  public readonly strategyType = StrategyType.BOOLEAN;

  private parseBooleanInput(raw: string | null | undefined): boolean | null {
    if (!raw) return null;
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true' || normalized === 't' || normalized === 'yes') {
      return true;
    }
    if (normalized === 'false' || normalized === 'f' || normalized === 'no') {
      return false;
    }
    return null;
  }

  evaluate(
    submittedAnswer: SubmittedAnswerInput,
    questionSnapshot: QuestionSnapshot,
    ruleSnapshot: EvaluationRuleSnapshot
  ): EvaluationOutput {
    const maximumMarks = questionSnapshot.maximumMarks;
    const expected = ruleSnapshot.configuration.expectedBoolean;

    if (typeof expected !== 'boolean') {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.PENDING_REVIEW,
        matchedRules: ['MISSING_BOOLEAN_RULE'],
        explanation: 'Boolean evaluation rule is missing expectedBoolean configuration.',
        manualReviewRequired: true,
      };
    }

    const parsed = this.parseBooleanInput(submittedAnswer.answerText);
    if (parsed === null) {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
        matchedRules: ['INVALID_OR_EMPTY_BOOLEAN_INPUT'],
        explanation: 'Answer is empty or not a valid boolean value (expected true or false).',
        manualReviewRequired: false,
      };
    }

    const isCorrect = parsed === expected;
    return {
      awardedMarks: isCorrect ? maximumMarks : 0,
      maximumMarks,
      evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
      matchedRules: [isCorrect ? 'BOOLEAN_MATCH' : 'BOOLEAN_MISMATCH'],
      explanation: isCorrect
        ? `Submitted boolean value (${parsed}) matches expected value (${expected}).`
        : `Submitted boolean value (${parsed}) does not match expected value (${expected}).`,
      manualReviewRequired: false,
    };
  }
}
