import { EvaluationStatus, StrategyType } from '@prisma/client';
import { EvaluationStrategy } from './EvaluationStrategy';
import { containsWholeTerm, tokenizeText } from './normalizer';
import {
  EvaluationOutput,
  EvaluationRuleSnapshot,
  QuestionSnapshot,
  SubmittedAnswerInput,
} from './types';

export class KeywordEvaluationStrategy implements EvaluationStrategy {
  public readonly strategyType = StrategyType.KEYWORD;

  evaluate(
    submittedAnswer: SubmittedAnswerInput,
    questionSnapshot: QuestionSnapshot,
    ruleSnapshot: EvaluationRuleSnapshot
  ): EvaluationOutput {
    const maximumMarks = questionSnapshot.maximumMarks;
    const config = ruleSnapshot.configuration;
    const raw = (submittedAnswer.answerText ?? '').trim();

    if (!raw) {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
        matchedRules: ['EMPTY_ANSWER'],
        explanation: 'No answer text was submitted.',
        manualReviewRequired: false,
      };
    }

    const tokens = tokenizeText(raw);
    const matchedRules: string[] = [];

    // 1. Check prohibited expressions / contradiction triggers
    const prohibited = config.prohibitedExpressions ?? [];
    const matchedProhibited = prohibited.filter((expr) => expr.trim() && containsWholeTerm(tokens, expr));
    if (matchedProhibited.length > 0) {
      matchedProhibited.forEach((expr) => matchedRules.push(`PROHIBITED_EXPRESSION:${expr}`));
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.PENDING_REVIEW,
        matchedRules,
        explanation: `Flagged for manual faculty review because configured prohibited or contradictory expression(s) matched: ${matchedProhibited.join(', ')}. Automated keyword matching checks lexical presence only and does not evaluate semantic meaning.`,
        manualReviewRequired: true,
      };
    }

    const requiredGroups = config.requiredKeywordGroups ?? [];
    const optionalKeywords = config.optionalKeywords ?? [];

    if (requiredGroups.length === 0 && optionalKeywords.length === 0) {
      return {
        awardedMarks: 0,
        maximumMarks,
        evaluationStatus: EvaluationStatus.PENDING_REVIEW,
        matchedRules: ['NO_KEYWORD_RULES_CONFIGURED'],
        explanation: 'No keyword rules configured; flagged for manual evaluation.',
        manualReviewRequired: true,
      };
    }

    // 2. Evaluate required keyword groups (each group counts at most once to prevent keyword stuffing)
    let totalPossibleWeight = 0;
    let earnedWeight = 0;
    let matchedRequiredCount = 0;

    requiredGroups.forEach((group, idx) => {
      const weight = Math.max(0, group.weight ?? 1);
      totalPossibleWeight += weight;

      const matchedTerm = group.terms.find((term) => term.trim() && containsWholeTerm(tokens, term));
      if (matchedTerm) {
        earnedWeight += weight;
        matchedRequiredCount += 1;
        matchedRules.push(`REQUIRED_GROUP_${idx + 1}:${group.label ?? matchedTerm}`);
      }
    });

    // 3. Evaluate optional keywords (bonus weight up to totalPossibleWeight or separate contribution)
    let optionalMatchedCount = 0;
    optionalKeywords.forEach((opt, idx) => {
      const weight = Math.max(0, opt.weight ?? 0.5);
      totalPossibleWeight += weight;
      const candidates = [opt.term, ...(opt.alternatives ?? [])];
      const matchedTerm = candidates.find((term) => term.trim() && containsWholeTerm(tokens, term));
      if (matchedTerm) {
        earnedWeight += weight;
        optionalMatchedCount += 1;
        matchedRules.push(`OPTIONAL_KEYWORD_${idx + 1}:${matchedTerm}`);
      }
    });

    const ratio = totalPossibleWeight > 0 ? earnedWeight / totalPossibleWeight : 0;
    const fullThreshold = config.fullMarksThreshold ?? 0.85;
    const partialThreshold = config.partialMarksThreshold ?? 0.4;
    const partialMarks =
      config.partialMarks !== undefined
        ? Math.min(maximumMarks, Math.max(0, config.partialMarks))
        : Math.round((maximumMarks / 2) * 100) / 100;

    let awardedMarks = 0;
    let tierLabel = 'KEYWORD_THRESHOLD_NOT_MET';

    if (ratio >= fullThreshold && (requiredGroups.length === 0 || matchedRequiredCount === requiredGroups.length || ratio >= fullThreshold)) {
      awardedMarks = maximumMarks;
      tierLabel = 'KEYWORD_FULL_MATCH';
    } else if (ratio >= partialThreshold) {
      awardedMarks = partialMarks;
      tierLabel = 'KEYWORD_PARTIAL_MATCH';
    }

    matchedRules.push(tierLabel);

    const explanation = `Rule-based token matching: matched ${matchedRequiredCount}/${requiredGroups.length} required keyword group(s) and ${optionalMatchedCount}/${optionalKeywords.length} optional keyword(s) (weighted score ${(ratio * 100).toFixed(1)}%). Note: keyword matching verifies lexical term presence only and does not assess semantic reasoning.`;

    return {
      awardedMarks,
      maximumMarks,
      evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
      matchedRules,
      explanation,
      manualReviewRequired: false,
    };
  }
}
