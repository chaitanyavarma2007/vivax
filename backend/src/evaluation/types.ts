import { EvaluationStatus, QuestionType, StrategyType } from '@prisma/client';

export interface QuestionOptionSnapshot {
  id: string;
  label: string;
  optionText: string;
}

export interface QuestionSnapshot {
  id: string;
  topic: string;
  questionText: string;
  questionType: QuestionType;
  difficulty: string;
  maximumMarks: number;
  options?: QuestionOptionSnapshot[];
}

export interface SubmittedAnswerInput {
  answerText?: string | null;
  selectedOptionId?: string | null;
  recordingReference?: string | null;
}

export interface KeywordGroupRule {
  label?: string;
  terms: string[]; // Primary keyword + accepted synonyms/alternative terms
  weight?: number;
}

export interface OptionalKeywordRule {
  term: string;
  alternatives?: string[];
  weight?: number;
}

export interface EvaluationRuleConfiguration {
  // Multiple choice
  correctOptionId?: string;
  correctOptionLabel?: string;

  // Boolean
  expectedBoolean?: boolean;

  // Exact match
  expectedAnswer?: string;
  acceptedAlternatives?: string[];
  caseSensitive?: boolean;
  normalizeWhitespace?: boolean;
  ignorePunctuation?: boolean;

  // Numerical
  expectedNumber?: number;
  toleranceType?: 'ABSOLUTE' | 'RELATIVE';
  tolerance?: number;

  // Keyword
  requiredKeywordGroups?: KeywordGroupRule[];
  optionalKeywords?: OptionalKeywordRule[];
  prohibitedExpressions?: string[];
  fullMarksThreshold?: number; // Ratio 0..1 of weighted score (default 0.85)
  partialMarksThreshold?: number; // Ratio 0..1 of weighted score (default 0.4)
  partialMarks?: number; // Explicit partial marks (defaults to maximumMarks / 2, i.e., 1 for 2-mark question)

  // Manual rubric
  rubric?: {
    criteria?: Array<{ name: string; maxMarks: number; description?: string }>;
    sampleAnswer?: string;
    guidelines?: string;
  };

  // Scoring bounds
  allowNegativeMarks?: boolean;
}

export interface EvaluationRuleSnapshot {
  strategyType: StrategyType;
  configuration: EvaluationRuleConfiguration;
}

export interface EvaluationOutput {
  awardedMarks: number;
  maximumMarks: number;
  evaluationStatus: EvaluationStatus;
  matchedRules: string[];
  explanation: string;
  manualReviewRequired: boolean;
}
