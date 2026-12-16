import { EvaluationStatus, StrategyType } from '@prisma/client';
import { EvaluationStrategy } from './EvaluationStrategy';
import { normalizeAnswerText } from './normalizer';
import {
  EvaluationOutput,
  EvaluationRuleSnapshot,
  QuestionSnapshot,
  SubmittedAnswerInput,
} from './types';

export class ExactMatchEvaluationStrategy implements EvaluationStrategy {
  public readonly strategyType = StrategyType.EXACT_MATCH;

  evaluate(
    submittedAnswer: SubmittedAnswerInput,
    questionSnapshot: QuestionSnapshot,
    ruleSnapshot: EvaluationRuleSnapshot
  ): EvaluationOutput {
    const maximumMarks = questionSnapshot.maximumMarks;
    const config = ruleSnapshot.configuration;

    const rawSubmitted = submittedAnswer.answerText ?? '';
    if (!rawSubmitted.trim()) {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
        matchedRules: ['EMPTY_ANSWER'],
        explanation: 'No answer was submitted.',
        manualReviewRequired: false,
      };
    }

    const normOptions = {
      caseSensitive: config.caseSensitive ?? false,
      normalizeWhitespace: config.normalizeWhitespace ?? true,
      ignorePunctuation: config.ignorePunctuation ?? true,
    };

    const normalizedSubmitted = normalizeAnswerText(rawSubmitted, normOptions);
    const candidates: Array<{ label: string; value: string }> = [];

    if (config.expectedAnswer) {
      candidates.push({
        label: 'EXPECTED_ANSWER_MATCH',
        value: normalizeAnswerText(config.expectedAnswer, normOptions),
      });
    }

    if (Array.isArray(config.acceptedAlternatives)) {
      config.acceptedAlternatives.forEach((alt, idx) => {
        if (alt && alt.trim()) {
          candidates.push({
            label: `ALTERNATIVE_MATCH_${idx + 1}`,
            value: normalizeAnswerText(alt, normOptions),
          });
        }
      });
    }

    const matched = candidates.find((c) => c.value.length > 0 && c.value === normalizedSubmitted);

    if (matched) {
      return {
        awardedMarks: maximumMarks,
        maximumMarks,
        evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
        matchedRules: [matched.label],
        explanation: `Normalized answer matched ${matched.label.toLowerCase().replace(/_/g, ' ')}.`,
        manualReviewRequired: false,
      };
    }

    return {
      awardedMarks: 0,
      maximumMarks,
      evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
      matchedRules: ['EXACT_MATCH_FAILED'],
      explanation: 'Normalized answer did not match expected answer or accepted alternatives.',
      manualReviewRequired: false,
    };
  }
}
