import { EvaluationStatus, StrategyType } from '@prisma/client';
import { EvaluationStrategy } from './EvaluationStrategy';
import {
  EvaluationOutput,
  EvaluationRuleSnapshot,
  QuestionSnapshot,
  SubmittedAnswerInput,
} from './types';

export class MultipleChoiceEvaluationStrategy implements EvaluationStrategy {
  public readonly strategyType = StrategyType.MULTIPLE_CHOICE;

  evaluate(
    submittedAnswer: SubmittedAnswerInput,
    questionSnapshot: QuestionSnapshot,
    ruleSnapshot: EvaluationRuleSnapshot
  ): EvaluationOutput {
    const maximumMarks = questionSnapshot.maximumMarks;
    const { correctOptionId, correctOptionLabel } = ruleSnapshot.configuration;

    const selectedId = submittedAnswer.selectedOptionId?.trim();
    const submittedText = submittedAnswer.answerText?.trim();

    if (!selectedId && !submittedText) {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
        matchedRules: ['NO_OPTION_SELECTED'],
        explanation: 'No multiple-choice option was selected.',
        manualReviewRequired: false,
      };
    }

    let isCorrect = false;
    if (correctOptionId && selectedId) {
      isCorrect = selectedId === correctOptionId;
    } else if (correctOptionLabel && submittedText) {
      isCorrect = submittedText.toLowerCase() === correctOptionLabel.trim().toLowerCase();
    } else if (correctOptionId && submittedText && questionSnapshot.options) {
      const matchedOption = questionSnapshot.options.find(
        (opt) =>
          opt.id === submittedText ||
          opt.label.toLowerCase() === submittedText.toLowerCase()
      );
      isCorrect = matchedOption ? matchedOption.id === correctOptionId : false;
    }

    return {
      awardedMarks: isCorrect ? maximumMarks : 0,
      maximumMarks,
      evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
      matchedRules: [isCorrect ? 'MCQ_CORRECT_OPTION' : 'MCQ_INCORRECT_OPTION'],
      explanation: isCorrect
        ? 'Selected option matches the configured correct option.'
        : 'Selected option does not match the configured correct option.',
      manualReviewRequired: false,
    };
  }
}
