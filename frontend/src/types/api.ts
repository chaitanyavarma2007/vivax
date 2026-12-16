export type Role = 'ADMINISTRATOR' | 'FACULTY' | 'STUDENT';

export type QuestionType =
  | 'MULTIPLE_CHOICE'
  | 'TRUE_FALSE'
  | 'EXACT_ANSWER'
  | 'NUMERICAL'
  | 'KEYWORD_SHORT_ANSWER'
  | 'DESCRIPTIVE'
  | 'ORAL_RESPONSE';

export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';

export type StrategyType =
  | 'MULTIPLE_CHOICE'
  | 'BOOLEAN'
  | 'EXACT_MATCH'
  | 'NUMERICAL'
  | 'KEYWORD'
  | 'MANUAL';

export type ExamStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'CLOSED'
  | 'EVALUATED'
  | 'PUBLISHED'
  | 'CANCELLED';

export type SessionStatus =
  | 'CREATED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'EXPIRED'
  | 'UNDER_REVIEW'
  | 'EVALUATED';

export type EvaluationStatus =
  | 'AUTO_EVALUATED'
  | 'PENDING_REVIEW'
  | 'MANUALLY_EVALUATED'
  | 'OVERRIDDEN';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  _count?: { subjects: number; users: number };
}

export interface Subject {
  id: string;
  departmentId: string;
  name: string;
  code: string;
  department?: Department;
  _count?: {
    questions: number;
    examinations: number;
    facultyAssignments: number;
    enrollments: number;
  };
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  departmentId?: string | null;
  department?: Department | null;
  createdAt?: string;
}

export interface QuestionOption {
  id: string;
  label: string;
  optionText: string;
  isCorrect?: boolean;
  optionOrder?: number;
}

export interface Question {
  id: string;
  subjectId: string;
  createdBy: string;
  topic: string;
  questionText: string;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  maximumMarks: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  subject?: { id: string; name: string; code: string };
  options?: QuestionOption[];
  evaluationRule?: {
    id: string;
    strategyType: StrategyType;
    configuration: Record<string, unknown>;
  };
}

export interface Examination {
  id: string;
  subjectId: string;
  createdBy: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  startTime: string;
  endTime: string;
  duration: number;
  questionCount: number;
  maximumMarks: number;
  passingMarks: number;
  maximumAttempts: number;
  status: ExamStatus;
  configuration: {
    difficultyDistribution?: Partial<Record<DifficultyLevel, number>>;
    topicDistribution?: Record<string, number>;
    allowBacktracking?: boolean;
    randomizeOrder?: boolean;
    requireRecordingForOral?: boolean;
  };
  publishedAt?: string | null;
  subject?: { id: string; name: string; code: string; department?: Department };
  enrollments?: Array<{ studentId: string; student?: User }>;
  _count?: { enrollments: number; sessions: number };
}

export interface EvaluationRevision {
  id: string;
  previousScore: number;
  updatedScore: number;
  reason: string;
  createdAt: string;
  modifier?: { id: string; name: string; email: string };
}

export interface EvaluationResult {
  id: string;
  answerId: string;
  awardedMarks: number;
  maximumMarks: number;
  explanation: string;
  matchedRules: string[];
  manualReviewRequired: boolean;
  evaluationStatus: EvaluationStatus;
  evaluatedAt: string;
  revisions?: EvaluationRevision[];
}

export interface SessionAnswer {
  id: string;
  answerText?: string | null;
  selectedOptionId?: string | null;
  recordingReference?: string | null;
  recordingMimeType?: string | null;
  recordingDurationSec?: number | null;
  savedAt: string;
  version: number;
  evaluationResult?: EvaluationResult | null;
}

export interface SessionQuestion {
  id: string;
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
    options?: QuestionOption[];
  };
  evaluationRuleSnapshot?: {
    strategyType: StrategyType;
    configuration: Record<string, unknown>;
  };
  answer?: SessionAnswer | null;
}

export interface ExamSession {
  id: string;
  examinationId: string;
  studentId: string;
  attemptNumber: number;
  startTime: string;
  expiresAt: string;
  submittedAt?: string | null;
  status: SessionStatus;
  totalScore?: number | null;
  version: number;
  examination: Examination;
  student?: { id: string; name: string; email: string };
  sessionQuestions: SessionQuestion[];
}

export interface AuditLog {
  id: string;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  timestamp: string;
  user?: { id: string; name: string; email: string; role: Role } | null;
}
