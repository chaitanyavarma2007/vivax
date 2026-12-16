import { EvaluationStatus, StrategyType } from '@prisma/client';
import { EvaluationStrategy } from './EvaluationStrategy';
import {
  EvaluationOutput,
  EvaluationRuleSnapshot,
  QuestionSnapshot,
  SubmittedAnswerInput,
} from './types';

const NUMERIC_PATTERN = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;

export class NumericalEvaluationStrategy implements EvaluationStrategy {
  public readonly strategyType = StrategyType.NUMERICAL;

  evaluate(
    submittedAnswer: SubmittedAnswerInput,
    questionSnapshot: QuestionSnapshot,
    ruleSnapshot: EvaluationRuleSnapshot
  ): EvaluationOutput {
    const maximumMarks = questionSnapshot.maximumMarks;
    const config = ruleSnapshot.configuration;

    if (typeof config.expectedNumber !== 'number' || !Number.isFinite(config.expectedNumber)) {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.PENDING_REVIEW,
        matchedRules: ['INVALID_NUMERICAL_RULE'],
        explanation: 'Numerical evaluation rule is missing a finite expectedNumber.',
        manualReviewRequired: true,
      };
    }

    const raw = (submittedAnswer.answerText ?? '').trim();
    if (!raw || !NUMERIC_PATTERN.test(raw)) {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
        matchedRules: ['INVALID_NUMERICAL_INPUT'],
        explanation: 'Submitted answer is empty or not a valid finite numerical expression.',
        manualReviewRequired: false,
      };
    }

    const submittedValue = Number(raw);
    if (!Number.isFinite(submittedValue)) {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
        matchedRules: ['NON_FINITE_NUMERICAL_INPUT'],
        explanation: 'Submitted numerical value is out of finite floating-point range.',
        manualReviewRequired: false,
      };
    }

    const expected = config.expectedNumber;
    const tolerance = Math.max(0, config.tolerance ?? 0);
    const toleranceType = config.toleranceType ?? 'ABSOLUTE';
    const diff = Math.abs(submittedValue - expected);

    let withinTolerance = false;
    if (toleranceType === 'RELATIVE') {
      const allowedDiff = expected === 0 ? tolerance : Math.abs(expected) * tolerance;
      withinTolerance = diff <= allowedDiff + 1e-12;
    } else {
      withinTolerance = diff <= tolerance + 1e-12;
    }

    return {
      awardedMarks: withinTolerance ? maximumMarks : 0,
      maximumMarks,
      evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
      matchedRules: [withinTolerance ? 'NUMERICAL_WITHIN_TOLERANCE' : 'NUMERICAL_OUT_OF_TOLERANCE'],
      explanation: withinTolerance
        ? `Submitted value ${submittedValue} is within ${toleranceType.toLowerCase()} tolerance (${tolerance}) of ${expected}.`
        : `Submitted value ${submittedValue} differs from expected ${expected} by ${Number(diff.toFixed(6))}, exceeding ${toleranceType.toLowerCase()} tolerance (${tolerance}).`,
      manualReviewRequired: false,
    };
  }
}
