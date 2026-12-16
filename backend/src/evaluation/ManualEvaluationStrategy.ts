import { EvaluationStatus, StrategyType } from '@prisma/client';
import { EvaluationStrategy } from './EvaluationStrategy';
import {
  EvaluationOutput,
  EvaluationRuleSnapshot,
  QuestionSnapshot,
  SubmittedAnswerInput,
} from './types';

export class ManualEvaluationStrategy implements EvaluationStrategy {
  public readonly strategyType = StrategyType.MANUAL;

  evaluate(
    submittedAnswer: SubmittedAnswerInput,
    questionSnapshot: QuestionSnapshot,
    _ruleSnapshot: EvaluationRuleSnapshot
  ): EvaluationOutput {
    const maximumMarks = questionSnapshot.maximumMarks;
    const hasContent =
      Boolean(submittedAnswer.answerText && submittedAnswer.answerText.trim().length > 0) ||
      Boolean(submittedAnswer.recordingReference);

    return {
      awardedMarks: 0,
      maximumMarks,
      evaluationStatus: EvaluationStatus.PENDING_REVIEW,
      matchedRules: [hasContent ? 'MANUAL_REVIEW_REQUIRED' : 'MANUAL_REVIEW_REQUIRED_NO_RESPONSE'],
      explanation: hasContent
        ? 'Response submitted and queued for manual faculty evaluation against the configured rubric.'
        : 'No text or audio response submitted; queued for manual faculty review.',
      manualReviewRequired: true,
    };
  }
}
