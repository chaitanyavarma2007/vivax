import {
  DifficultyLevel,
  EvaluationStatus,
  ExamStatus,
  Prisma,
  PrismaClient,
  QuestionType,
  Role,
  SessionStatus,
  StrategyType,
} from '@prisma/client';
import bcrypt from 'bcrypt';
import { evaluationEngine } from '../src/evaluation/EvaluationEngine';
import { EvaluationRuleSnapshot, QuestionSnapshot } from '../src/evaluation/types';
import { questionSelectionService } from '../src/modules/selection/questionSelection.service';
import { SeededRandomGenerator } from '../src/utils/random';

const prisma = new PrismaClient();

const DEV_PASSWORD = process.env.SEED_DEV_PASSWORD || 'VivaX@Dev2026!';

interface SeedQuestionSpec {
  subjectCode: string;
  topic: string;
  questionText: string;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  maximumMarks?: number;
  options?: Array<{ label: string; optionText: string; isCorrect: boolean }>;
  strategyType: StrategyType;
  configuration: Record<string, unknown>;
}

function buildSeedQuestions(): SeedQuestionSpec[] {
  return [
    // ==================== CS301: Data Structures and Algorithms (13 questions) ====================
    {
      subjectCode: 'CS301',
      topic: 'Asymptotic Complexity',
      questionText: 'What is the worst-case time complexity of Binary Search on a sorted array of size n?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.EASY,
      options: [
        { label: 'A', optionText: 'O(n)', isCorrect: false },
        { label: 'B', optionText: 'O(log n)', isCorrect: true },
        { label: 'C', optionText: 'O(n log n)', isCorrect: false },
        { label: 'D', optionText: 'O(1)', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS301',
      topic: 'Trees',
      questionText: 'In a Binary Search Tree, an in-order traversal visits nodes in non-decreasing sorted order.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: true },
    },
    {
      subjectCode: 'CS301',
      topic: 'Stacks and Queues',
      questionText: 'Which data structure follows the First-In-First-Out (FIFO) principle?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: {
        expectedAnswer: 'Queue',
        acceptedAlternatives: ['FIFO Queue', 'A Queue'],
        caseSensitive: false,
        ignorePunctuation: true,
      },
    },
    {
      subjectCode: 'CS301',
      topic: 'Trees',
      questionText: 'How many edges does a tree with 15 vertices have?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 14, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS301',
      topic: 'Hashing',
      questionText: 'Explain how collision resolution works using separate chaining in a hash table.',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'Bucket structure', terms: ['linked list', 'bucket', 'chain', 'list'], weight: 1 },
          { label: 'Hash mapping', terms: ['hash', 'index', 'slot'], weight: 1 },
          { label: 'Collision handling', terms: ['collision', 'same index', 'duplicate key'], weight: 1 },
        ],
        optionalKeywords: [{ term: 'O(1)', alternatives: ['constant time', 'load factor'], weight: 0.5 }],
        fullMarksThreshold: 0.8,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS301',
      topic: 'Sorting',
      questionText: 'What is the average-case time complexity recurrence of Merge Sort?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: {
        expectedAnswer: 'T(n) = 2T(n/2) + O(n)',
        acceptedAlternatives: ['2T(n/2) + n', 'T(n) = 2T(n/2) + n', 'O(n log n)'],
        caseSensitive: false,
        ignorePunctuation: false,
      },
    },
    {
      subjectCode: 'CS301',
      topic: 'Graphs',
      questionText: 'Dijkstra shortest path algorithm guarantees optimal results when graphs contain negative edge weights.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: false },
    },
    {
      subjectCode: 'CS301',
      topic: 'Heaps',
      questionText: 'In a zero-indexed binary max-heap array, what is the index of the left child of node at index 4?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 9, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS301',
      topic: 'Graphs',
      questionText: 'Which traversal algorithm uses a queue to explore a graph level by level?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.EASY,
      options: [
        { label: 'A', optionText: 'Depth-First Search (DFS)', isCorrect: false },
        { label: 'B', optionText: 'Breadth-First Search (BFS)', isCorrect: true },
        { label: 'C', optionText: 'Prim Algorithm', isCorrect: false },
        { label: 'D', optionText: 'Topological Sort', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS301',
      topic: 'Dynamic Programming',
      questionText: 'Describe the two core properties a problem must exhibit to be solved efficiently with Dynamic Programming.',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'Optimal substructure', terms: ['optimal substructure', 'substructure'], weight: 1 },
          { label: 'Overlapping subproblems', terms: ['overlapping subproblems', 'overlapping'], weight: 1 },
        ],
        optionalKeywords: [
          { term: 'memoization', alternatives: ['tabulation', 'caching'], weight: 0.5 },
        ],
        prohibitedExpressions: ['greedy choice only'],
        fullMarksThreshold: 0.8,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS301',
      topic: 'Balanced Trees',
      questionText: 'Compare AVL trees and Red-Black trees in terms of balancing strictness and lookup vs insertion trade-offs.',
      questionType: QuestionType.DESCRIPTIVE,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          sampleAnswer: 'AVL trees maintain stricter height balance (|bf| <= 1) yielding faster lookups, while Red-Black trees perform fewer rotations on insertions/deletions.',
          guidelines: 'Award 1 mark for height balance distinction and 1 mark for rotation/lookup trade-off.',
        },
      },
    },
    {
      subjectCode: 'CS301',
      topic: 'Graphs',
      questionText: 'Orally explain how Kruskal algorithm builds a Minimum Spanning Tree and avoids cycles.',
      questionType: QuestionType.ORAL_RESPONSE,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Check mention of sorting edges by weight and using Disjoint Set Union (Union-Find) to detect cycles.',
        },
      },
    },
    {
      subjectCode: 'CS301',
      topic: 'Asymptotic Complexity',
      questionText: 'What is the maximum number of nodes in a binary tree of height 3 (root at height 0)?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 15, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },

    // ==================== CS201: Object-Oriented Programming (13 questions) ====================
    {
      subjectCode: 'CS201',
      topic: 'Core OOP Principles',
      questionText: 'Which OOP concept restricts direct access to an object internal state and exposes controlled methods?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: {
        expectedAnswer: 'Encapsulation',
        acceptedAlternatives: ['Data hiding', 'Information hiding'],
      },
    },
    {
      subjectCode: 'CS201',
      topic: 'Polymorphism',
      questionText: 'Method overriding is an example of compile-time (static) polymorphism.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: false },
    },
    {
      subjectCode: 'CS201',
      topic: 'SOLID Principles',
      questionText: 'Which SOLID principle states that subtypes must be substitutable for their base types without altering correctness?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.MEDIUM,
      options: [
        { label: 'A', optionText: 'Single Responsibility Principle', isCorrect: false },
        { label: 'B', optionText: 'Open-Closed Principle', isCorrect: false },
        { label: 'C', optionText: 'Liskov Substitution Principle', isCorrect: true },
        { label: 'D', optionText: 'Dependency Inversion Principle', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS201',
      topic: 'Design Patterns',
      questionText: 'Explain the purpose of the Strategy design pattern and its key components.',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'Family of algorithms', terms: ['algorithm', 'algorithms', 'behavior'], weight: 1 },
          { label: 'Common interface', terms: ['interface', 'abstraction'], weight: 1 },
          { label: 'Runtime interchangeability', terms: ['interchangeable', 'runtime', 'swap', 'encapsulate'], weight: 1 },
        ],
        fullMarksThreshold: 0.85,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS201',
      topic: 'Inheritance vs Composition',
      questionText: 'Composition is generally preferred over inheritance to avoid tight coupling and fragile base classes.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: true },
    },
    {
      subjectCode: 'CS201',
      topic: 'Memory & Lifecycle',
      questionText: 'In a single-inheritance class hierarchy of depth 4 (Base -> D1 -> D2 -> D3), how many constructors execute when instantiating D3?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 4, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS201',
      topic: 'Abstraction',
      questionText: 'Which keyword or construct defines a pure contract with no instance state in TypeScript and Java?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: { expectedAnswer: 'interface', acceptedAlternatives: ['an interface'] },
    },
    {
      subjectCode: 'CS201',
      topic: 'Design Patterns',
      questionText: 'Which creational pattern ensures a class has only one instance and provides a global access point?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.EASY,
      options: [
        { label: 'A', optionText: 'Singleton', isCorrect: true },
        { label: 'B', optionText: 'Observer', isCorrect: false },
        { label: 'C', optionText: 'Decorator', isCorrect: false },
        { label: 'D', optionText: 'Adapter', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS201',
      topic: 'Polymorphism',
      questionText: 'How does dynamic dispatch resolve virtual method calls at runtime?',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'vtable', terms: ['vtable', 'virtual table', 'dispatch table'], weight: 1 },
          { label: 'runtime type', terms: ['runtime', 'actual object', 'dynamic type'], weight: 1 },
        ],
        fullMarksThreshold: 0.85,
        partialMarksThreshold: 0.5,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS201',
      topic: 'SOLID Principles',
      questionText: 'Explain Dependency Inversion Principle with a concrete repository-service example.',
      questionType: QuestionType.DESCRIPTIVE,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Check that high-level modules depend on abstractions (interfaces) rather than concrete implementations.',
        },
      },
    },
    {
      subjectCode: 'CS201',
      topic: 'Exception Handling',
      questionText: 'Orally explain the difference between checked and unchecked exceptions and when to use custom domain exceptions.',
      questionType: QuestionType.ORAL_RESPONSE,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Look for compile-time enforcement vs runtime errors and clear domain boundary error mapping.',
        },
      },
    },
    {
      subjectCode: 'CS201',
      topic: 'Coupling and Cohesion',
      questionText: 'A well-designed software module should exhibit high cohesion and low coupling.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: true },
    },
    {
      subjectCode: 'CS201',
      topic: 'Design Patterns',
      questionText: 'How many core Gang of Four (GoF) design patterns exist in the classic catalog?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 23, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },

    // ==================== CS302: Database Management Systems (13 questions) ====================
    {
      subjectCode: 'CS302',
      topic: 'ACID Properties',
      questionText: 'Which ACID property guarantees that a transaction executes completely or leaves no partial state changes?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: { expectedAnswer: 'Atomicity', acceptedAlternatives: ['Atomic'] },
    },
    {
      subjectCode: 'CS302',
      topic: 'Normalization',
      questionText: 'A relation in Third Normal Form (3NF) has no transitive dependencies on non-prime attributes.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: true },
    },
    {
      subjectCode: 'CS302',
      topic: 'Indexing',
      questionText: 'Which tree data structure is predominantly used for PostgreSQL default relational indexes?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.EASY,
      options: [
        { label: 'A', optionText: 'AVL Tree', isCorrect: false },
        { label: 'B', optionText: 'B+ Tree', isCorrect: true },
        { label: 'C', optionText: 'Trie', isCorrect: false },
        { label: 'D', optionText: 'Segment Tree', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS302',
      topic: 'Transactions & Concurrency',
      questionText: 'What is the minimum number of disk page reads needed to traverse a B+ tree index of height 4 (root to leaf)?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 4, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS302',
      topic: 'Transactions & Concurrency',
      questionText: 'Explain how Optimistic Concurrency Control prevents lost updates without holding long database locks.',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'Version/Timestamp', terms: ['version', 'timestamp', 'etag', 'revision'], weight: 1 },
          { label: 'Validation at commit', terms: ['validate', 'conflict', 'mismatch', 'retry'], weight: 1 },
        ],
        optionalKeywords: [{ term: 'atomic update', alternatives: ['compare and swap'], weight: 0.5 }],
        fullMarksThreshold: 0.85,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS302',
      topic: 'SQL Joins',
      questionText: 'Which SQL join returns all rows from the left table and matched rows (or NULL) from the right table?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: { expectedAnswer: 'LEFT JOIN', acceptedAlternatives: ['LEFT OUTER JOIN'] },
    },
    {
      subjectCode: 'CS302',
      topic: 'Isolation Levels',
      questionText: 'READ COMMITTED isolation level completely prevents phantom reads.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: false },
    },
    {
      subjectCode: 'CS302',
      topic: 'Keys and Constraints',
      questionText: 'Which constraint enforces referential integrity between a child table and a parent table?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.EASY,
      options: [
        { label: 'A', optionText: 'CHECK Constraint', isCorrect: false },
        { label: 'B', optionText: 'FOREIGN KEY Constraint', isCorrect: true },
        { label: 'C', optionText: 'NOT NULL Constraint', isCorrect: false },
        { label: 'D', optionText: 'DEFAULT Constraint', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS302',
      topic: 'Normalization',
      questionText: 'Explain the difference between BCNF and 3NF with an example of a decomposition anomaly.',
      questionType: QuestionType.DESCRIPTIVE,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Verify explanation that every determinant in BCNF must be a superkey, whereas 3NF allows non-superkey determinants if RHS is a prime attribute.',
        },
      },
    },
    {
      subjectCode: 'CS302',
      topic: 'Query Optimization',
      questionText: 'Orally explain what causes an N+1 query problem in ORMs and how eager loading or joins resolve it.',
      questionType: QuestionType.ORAL_RESPONSE,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Student should describe 1 parent query + N child queries inside a loop and batching via JOIN / IN clause.',
        },
      },
    },
    {
      subjectCode: 'CS302',
      topic: 'ACID Properties',
      questionText: 'What mechanism do relational databases use to ensure Durability across crashes before dirty pages flush to disk?',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'Write-ahead log', terms: ['write ahead log', 'wal', 'redo log', 'transaction log'], weight: 1 },
        ],
        optionalKeywords: [{ term: 'checkpoint', alternatives: ['fsync'], weight: 0.5 }],
        fullMarksThreshold: 0.75,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS302',
      topic: 'Relational Algebra',
      questionText: 'Table A has 6 rows and Table B has 5 rows. How many rows does a CROSS JOIN (Cartesian product) produce?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 30, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS302',
      topic: 'Indexing',
      questionText: 'Adding an index speeds up SELECT queries but adds overhead to INSERT, UPDATE, and DELETE operations.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: true },
    },

    // ==================== CS303: Operating Systems (13 questions) ====================
    {
      subjectCode: 'CS303',
      topic: 'CPU Scheduling',
      questionText: 'Which CPU scheduling algorithm allocates fixed time slices (quanta) to processes in circular order?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: { expectedAnswer: 'Round Robin', acceptedAlternatives: ['RR', 'Round-Robin'] },
    },
    {
      subjectCode: 'CS303',
      topic: 'Deadlocks',
      questionText: 'How many Coffman conditions must hold simultaneously for a deadlock to occur?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 4, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS303',
      topic: 'Memory Management',
      questionText: 'Virtual memory systems require that an entire process image reside contiguously in physical RAM.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: false },
    },
    {
      subjectCode: 'CS303',
      topic: 'Synchronization',
      questionText: 'Which synchronization primitive uses an atomic counter and wait/signal operations?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.MEDIUM,
      options: [
        { label: 'A', optionText: 'Semaphore', isCorrect: true },
        { label: 'B', optionText: 'Page Table', isCorrect: false },
        { label: 'C', optionText: 'TLB', isCorrect: false },
        { label: 'D', optionText: 'Inode', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS303',
      topic: 'Memory Management',
      questionText: 'Explain the role of the Translation Lookaside Buffer (TLB) in paged virtual memory.',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'Cache', terms: ['cache', 'fast lookup'], weight: 1 },
          { label: 'Page table translation', terms: ['virtual', 'physical', 'page table', 'frame'], weight: 1 },
        ],
        fullMarksThreshold: 0.85,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS303',
      topic: 'Processes & Threads',
      questionText: 'Threads within the same process share code, heap memory, and open file descriptors.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: true },
    },
    {
      subjectCode: 'CS303',
      topic: 'Memory Management',
      questionText: 'If page size is 4096 bytes and logical address is 8197, what is the page number (0-indexed)?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 2, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS303',
      topic: 'Deadlocks',
      questionText: 'List any three of the four Coffman conditions for deadlock.',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'Mutual Exclusion', terms: ['mutual exclusion'], weight: 1 },
          { label: 'Hold and Wait', terms: ['hold and wait'], weight: 1 },
          { label: 'No Preemption', terms: ['no preemption'], weight: 1 },
          { label: 'Circular Wait', terms: ['circular wait'], weight: 1 },
        ],
        fullMarksThreshold: 0.75,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS303',
      topic: 'File Systems',
      questionText: 'Which data structure in Unix file systems stores file metadata and block pointers (excluding file name)?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: { expectedAnswer: 'inode', acceptedAlternatives: ['index node', 'i-node'] },
    },
    {
      subjectCode: 'CS303',
      topic: 'Paging & Thrashing',
      questionText: 'Explain what thrashing is in an OS and how the working-set model mitigates it.',
      questionType: QuestionType.DESCRIPTIVE,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Check explanation of excessive page faults causing CPU utilization collapse and working-set frame allocation.',
        },
      },
    },
    {
      subjectCode: 'CS303',
      topic: 'Processes & Threads',
      questionText: 'Orally describe what happens during a kernel context switch between two processes.',
      questionType: QuestionType.ORAL_RESPONSE,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Look for saving/restoring PCB, CPU registers, program counter, and flushing/updating address space.',
        },
      },
    },
    {
      subjectCode: 'CS303',
      topic: 'CPU Scheduling',
      questionText: 'Which scheduling issue occurs when low-priority processes wait indefinitely due to continuous high-priority arrivals?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.EASY,
      options: [
        { label: 'A', optionText: 'Starvation', isCorrect: true },
        { label: 'B', optionText: 'Belady Anomaly', isCorrect: false },
        { label: 'C', optionText: 'Fragmentation', isCorrect: false },
        { label: 'D', optionText: 'Spooling', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS303',
      topic: 'Memory Management',
      questionText: 'If an access has 80% TLB hit rate (TLB=10ns, RAM=100ns) with single-level paging, what is the effective access time (ns)?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 130, toleranceType: 'ABSOLUTE', tolerance: 1 },
    },

    // ==================== CS304: Computer Networks (13 questions) ====================
    {
      subjectCode: 'CS304',
      topic: 'OSI & TCP/IP Models',
      questionText: 'At which OSI layer do IP routers forward packets across networks?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.EASY,
      options: [
        { label: 'A', optionText: 'Data Link Layer (Layer 2)', isCorrect: false },
        { label: 'B', optionText: 'Network Layer (Layer 3)', isCorrect: true },
        { label: 'C', optionText: 'Transport Layer (Layer 4)', isCorrect: false },
        { label: 'D', optionText: 'Session Layer (Layer 5)', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS304',
      topic: 'Transport Layer',
      questionText: 'TCP provides reliable, ordered, connection-oriented byte-stream delivery.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: true },
    },
    {
      subjectCode: 'CS304',
      topic: 'Application Protocols',
      questionText: 'What default TCP port number is used by HTTPS?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 443, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS304',
      topic: 'DNS & Naming',
      questionText: 'Which protocol translates human-readable domain names into IP addresses?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: { expectedAnswer: 'DNS', acceptedAlternatives: ['Domain Name System'] },
    },
    {
      subjectCode: 'CS304',
      topic: 'Transport Layer',
      questionText: 'Explain the TCP three-way handshake steps used to establish a connection.',
      questionType: QuestionType.KEYWORD_SHORT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.KEYWORD,
      configuration: {
        requiredKeywordGroups: [
          { label: 'SYN', terms: ['syn'], weight: 1 },
          { label: 'SYN-ACK', terms: ['syn ack', 'syn-ack'], weight: 1 },
          { label: 'ACK', terms: ['ack', 'acknowledgment'], weight: 1 },
        ],
        fullMarksThreshold: 0.85,
        partialMarksThreshold: 0.4,
        partialMarks: 1,
      },
    },
    {
      subjectCode: 'CS304',
      topic: 'IP Addressing',
      questionText: 'How many usable host addresses exist in an IPv4 /24 subnet?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 254, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS304',
      topic: 'Congestion Control',
      questionText: 'UDP performs built-in congestion control and automatic retransmission of lost datagrams.',
      questionType: QuestionType.TRUE_FALSE,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.BOOLEAN,
      configuration: { expectedBoolean: false },
    },
    {
      subjectCode: 'CS304',
      topic: 'HTTP & Security',
      questionText: 'Which HTTP response status code indicates a resource was successfully created?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.EASY,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 201, toleranceType: 'ABSOLUTE', tolerance: 0 },
    },
    {
      subjectCode: 'CS304',
      topic: 'Routing',
      questionText: 'Which routing protocol class uses Dijkstra shortest path first over link-state advertisements (e.g., OSPF)?',
      questionType: QuestionType.EXACT_ANSWER,
      difficulty: DifficultyLevel.MEDIUM,
      strategyType: StrategyType.EXACT_MATCH,
      configuration: { expectedAnswer: 'Link-State', acceptedAlternatives: ['Link State', 'Link state routing'] },
    },
    {
      subjectCode: 'CS304',
      topic: 'Congestion Control',
      questionText: 'Explain the difference between TCP Flow Control (rwnd) and Congestion Control (cwnd).',
      questionType: QuestionType.DESCRIPTIVE,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Check distinction between protecting receiver buffer (rwnd) vs preventing network link congestion (cwnd).',
        },
      },
    },
    {
      subjectCode: 'CS304',
      topic: 'Network Security',
      questionText: 'Orally explain how TLS establishes an encrypted session using asymmetric and symmetric cryptography.',
      questionType: QuestionType.ORAL_RESPONSE,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.MANUAL,
      configuration: {
        rubric: {
          guidelines: 'Verify mention of certificate verification, key exchange (ECDHE/RSA), and symmetric session keys for bulk data.',
        },
      },
    },
    {
      subjectCode: 'CS304',
      topic: 'Data Link Layer',
      questionText: 'Which protocol resolves an IPv4 address to a MAC address on a local Ethernet LAN?',
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: DifficultyLevel.MEDIUM,
      options: [
        { label: 'A', optionText: 'ARP', isCorrect: true },
        { label: 'B', optionText: 'ICMP', isCorrect: false },
        { label: 'C', optionText: 'BGP', isCorrect: false },
        { label: 'D', optionText: 'DHCP', isCorrect: false },
      ],
      strategyType: StrategyType.MULTIPLE_CHOICE,
      configuration: {},
    },
    {
      subjectCode: 'CS304',
      topic: 'Performance',
      questionText: 'A link has bandwidth 10 Mbps and one-way propagation delay 20 ms. What is the Bandwidth-Delay Product (RTT * BW) in kilobits?',
      questionType: QuestionType.NUMERICAL,
      difficulty: DifficultyLevel.HARD,
      strategyType: StrategyType.NUMERICAL,
      configuration: { expectedNumber: 400, toleranceType: 'ABSOLUTE', tolerance: 1 },
    },
  ];
}

async function main() {
  console.log('Seeding VivaX development database...');
  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);

  // 1. Department
  const csDept = await prisma.department.upsert({
    where: { code: 'CSE' },
    update: { name: 'Computer Science and Engineering' },
    create: { name: 'Computer Science and Engineering', code: 'CSE' },
  });

  // 2. Administrator (1)
  const admin = await prisma.user.upsert({
    where: { email: 'admin@vivax.edu' },
    update: {},
    create: {
      name: 'Dr. Aravind Nair (Admin)',
      email: 'admin@vivax.edu',
      passwordHash,
      role: Role.ADMINISTRATOR,
      departmentId: csDept.id,
      isActive: true,
    },
  });

  // 3. Faculty Members (3)
  const facultySpecs = [
    { name: 'Prof. Elena Vance', email: 'faculty1@vivax.edu' },
    { name: 'Dr. Rajesh Kulkarni', email: 'faculty2@vivax.edu' },
    { name: 'Prof. Priya Menon', email: 'faculty3@vivax.edu' },
  ];
  const faculties = [];
  for (const spec of facultySpecs) {
    const f = await prisma.user.upsert({
      where: { email: spec.email },
      update: {},
      create: {
        name: spec.name,
        email: spec.email,
        passwordHash,
        role: Role.FACULTY,
        departmentId: csDept.id,
        isActive: true,
      },
    });
    faculties.push(f);
  }

  // 4. Students (20 clearly fictional student accounts)
  const studentNames = [
    'Aarav Sharma',
    'Diya Patel',
    'Ishaan Verma',
    'Kavya Iyer',
    'Rohan Deshmukh',
    'Ananya Reddy',
    'Siddharth Joshi',
    'Meera Krishnan',
    'Vikram Malhotra',
    'Neha Kulkarni',
    'Aditya Sengupta',
    'Pooja Nair',
    'Karan Kapoor',
    'Sneha Chatterjee',
    'Arjun Rao',
    'Tanvi Bansal',
    'Nikhil Gupta',
    'Riya Choudhary',
    'Pranav Mehta',
    'Shreya Agarwal',
  ];

  const students = [];
  for (let i = 0; i < studentNames.length; i++) {
    const num = String(i + 1).padStart(2, '0');
    const st = await prisma.user.upsert({
      where: { email: `student${num}@vivax.edu` },
      update: {},
      create: {
        name: studentNames[i],
        email: `student${num}@vivax.edu`,
        passwordHash,
        role: Role.STUDENT,
        departmentId: csDept.id,
        isActive: true,
      },
    });
    students.push(st);
  }

  // 5. Subjects (5 CS Subjects)
  const subjectSpecs = [
    { name: 'Data Structures and Algorithms', code: 'CS301', facultyIndex: 0 },
    { name: 'Object-Oriented Programming', code: 'CS201', facultyIndex: 0 },
    { name: 'Database Management Systems', code: 'CS302', facultyIndex: 1 },
    { name: 'Operating Systems', code: 'CS303', facultyIndex: 1 },
    { name: 'Computer Networks', code: 'CS304', facultyIndex: 2 },
  ];

  const subjectMap = new Map<string, { id: string; facultyId: string }>();
  for (const s of subjectSpecs) {
    const subj = await prisma.subject.upsert({
      where: { code: s.code },
      update: { name: s.name, departmentId: csDept.id },
      create: { name: s.name, code: s.code, departmentId: csDept.id },
    });
    const faculty = faculties[s.facultyIndex];
    await prisma.facultyAssignment.upsert({
      where: { facultyId_subjectId: { facultyId: faculty.id, subjectId: subj.id } },
      update: {},
      create: { facultyId: faculty.id, subjectId: subj.id },
    });
    subjectMap.set(s.code, { id: subj.id, facultyId: faculty.id });

    // Enroll all 20 students in each subject
    for (const student of students) {
      await prisma.enrollment.upsert({
        where: { studentId_subjectId: { studentId: student.id, subjectId: subj.id } },
        update: {},
        create: { studentId: student.id, subjectId: subj.id },
      });
    }
  }

  // 6. Seed 65 Questions (idempotent by questionText + subjectId)
  const questionSpecs = buildSeedQuestions();
  for (const spec of questionSpecs) {
    const subjInfo = subjectMap.get(spec.subjectCode)!;
    const existing = await prisma.question.findFirst({
      where: { subjectId: subjInfo.id, questionText: spec.questionText },
    });
    if (existing) continue;

    const created = await prisma.question.create({
      data: {
        subjectId: subjInfo.id,
        createdBy: subjInfo.facultyId,
        topic: spec.topic,
        questionText: spec.questionText,
        questionType: spec.questionType,
        difficulty: spec.difficulty,
        maximumMarks: spec.maximumMarks ?? 2,
        isActive: true,
        ...(spec.options
          ? {
              options: {
                create: spec.options.map((o, idx) => ({
                  ...o,
                  optionOrder: idx + 1,
                })),
              },
            }
          : {}),
        evaluationRule: {
          create: {
            strategyType: spec.strategyType,
            configuration: spec.configuration as Prisma.InputJsonValue,
          },
        },
      },
      include: { options: true, evaluationRule: true },
    });

    if (created.questionType === QuestionType.MULTIPLE_CHOICE && created.evaluationRule) {
      const correctOpt = created.options.find((o) => o.isCorrect);
      if (correctOpt) {
        await prisma.evaluationRule.update({
          where: { id: created.evaluationRule.id },
          data: {
            configuration: {
              ...spec.configuration,
              correctOptionId: correctOpt.id,
              correctOptionLabel: correctOpt.label,
            },
          },
        });
      }
    }
  }

  // 7. System Settings
  await prisma.systemSetting.upsert({
    where: { key: 'default_viva_question_count' },
    update: {},
    create: {
      key: 'default_viva_question_count',
      value: 5,
      description: 'Default number of questions per viva examination',
      updatedBy: admin.id,
    },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'default_marks_per_question' },
    update: {},
    create: {
      key: 'default_marks_per_question',
      value: 2,
      description: 'Default maximum marks per question (2=correct, 1=partial, 0=incorrect)',
      updatedBy: admin.id,
    },
  });

  // 8. Sample Examinations & Sessions (if none exist yet)
  const existingExamsCount = await prisma.examination.count();
  if (existingExamsCount === 0) {
    const now = new Date();
    const cs301 = subjectMap.get('CS301')!;
    const cs302 = subjectMap.get('CS302')!;
    const cs303 = subjectMap.get('CS303')!;

    // Exam A: ACTIVE Viva Examination in CS301 (ready for student01..student20 to take right now!)
    const activeExam = await prisma.examination.create({
      data: {
        subjectId: cs301.id,
        createdBy: cs301.facultyId,
        title: 'CS301 Midterm Viva – Algorithms & Trees',
        description: 'Automated 5-question viva covering sorting, trees, hashing, and complexity.',
        instructions:
          'Answer all 5 questions within 20 minutes. Your responses auto-save every few seconds.',
        startTime: new Date(now.getTime() - 2 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
        duration: 20,
        questionCount: 5,
        maximumMarks: 10,
        passingMarks: 4,
        maximumAttempts: 2,
        status: ExamStatus.ACTIVE,
        configuration: {
          difficultyDistribution: { EASY: 2, MEDIUM: 2, HARD: 1 },
          allowBacktracking: true,
          randomizeOrder: true,
        },
        enrollments: {
          create: students.map((st) => ({ studentId: st.id })),
        },
      },
    });

    // Exam B: SCHEDULED Viva Examination in CS303
    await prisma.examination.create({
      data: {
        subjectId: cs303.id,
        createdBy: cs303.facultyId,
        title: 'CS303 Operating Systems – Memory & Deadlocks Viva',
        description: 'Scheduled upcoming viva examination on virtual memory and synchronization.',
        instructions: 'Ensure a quiet environment before starting the timed assessment.',
        startTime: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() + 72 * 60 * 60 * 1000),
        duration: 15,
        questionCount: 5,
        maximumMarks: 10,
        passingMarks: 4,
        maximumAttempts: 1,
        status: ExamStatus.SCHEDULED,
        configuration: {
          difficultyDistribution: { EASY: 2, MEDIUM: 2, HARD: 1 },
          allowBacktracking: true,
          randomizeOrder: true,
        },
        enrollments: {
          create: students.map((st) => ({ studentId: st.id })),
        },
      },
    });

    // Exam C: PUBLISHED Completed Viva Examination in CS302 with 6 completed student sessions
    const publishedExam = await prisma.examination.create({
      data: {
        subjectId: cs302.id,
        createdBy: cs302.facultyId,
        title: 'CS302 DBMS Foundations Viva (Completed)',
        description: 'Completed and published viva assessment covering ACID, normalization, and B+ trees.',
        instructions: 'Standard 5-question viva assessment.',
        startTime: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
        duration: 20,
        questionCount: 5,
        maximumMarks: 10,
        passingMarks: 4,
        maximumAttempts: 1,
        status: ExamStatus.PUBLISHED,
        publishedAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
        configuration: {
          allowBacktracking: true,
          randomizeOrder: true,
        },
        enrollments: {
          create: students.slice(0, 10).map((st) => ({ studentId: st.id })),
        },
      },
    });

    // Create sample evaluated sessions for Published Exam (using deterministic auto-gradable CS302 questions)
    const cs302Questions = await prisma.question.findMany({
      where: {
        subjectId: cs302.id,
        questionType: {
          in: [
            QuestionType.MULTIPLE_CHOICE,
            QuestionType.TRUE_FALSE,
            QuestionType.EXACT_ANSWER,
            QuestionType.NUMERICAL,
            QuestionType.KEYWORD_SHORT_ANSWER,
          ],
        },
      },
      include: { options: true, evaluationRule: true },
    });

    const sampleAnswersByIndex = [
      // student01: strong answers
      (q: typeof cs302Questions[number]) => {
        if (q.questionType === QuestionType.MULTIPLE_CHOICE) {
          return { selectedOptionId: q.options.find((o) => o.isCorrect)?.id ?? null, answerText: null };
        }
        const cfg = q.evaluationRule?.configuration as Record<string, unknown>;
        if (q.questionType === QuestionType.TRUE_FALSE) {
          return { answerText: String(cfg.expectedBoolean), selectedOptionId: null };
        }
        if (q.questionType === QuestionType.NUMERICAL) {
          return { answerText: String(cfg.expectedNumber), selectedOptionId: null };
        }
        if (q.questionType === QuestionType.EXACT_ANSWER) {
          return { answerText: String(cfg.expectedAnswer), selectedOptionId: null };
        }
        return {
          answerText: 'Uses version number or timestamp to validate and detect conflict at commit using write ahead log',
          selectedOptionId: null,
        };
      },
      // student02: mixed answers
      (q: typeof cs302Questions[number], idx: number) => {
        if (idx % 2 === 1) {
          return { answerText: 'unsure', selectedOptionId: null };
        }
        if (q.questionType === QuestionType.MULTIPLE_CHOICE) {
          return { selectedOptionId: q.options.find((o) => o.isCorrect)?.id ?? null, answerText: null };
        }
        const cfg = q.evaluationRule?.configuration as Record<string, unknown>;
        if (q.questionType === QuestionType.TRUE_FALSE) {
          return { answerText: String(cfg.expectedBoolean), selectedOptionId: null };
        }
        if (q.questionType === QuestionType.NUMERICAL) {
          return { answerText: String(cfg.expectedNumber), selectedOptionId: null };
        }
        if (q.questionType === QuestionType.EXACT_ANSWER) {
          return { answerText: String(cfg.expectedAnswer), selectedOptionId: null };
        }
        return { answerText: 'version check only', selectedOptionId: null };
      },
    ];

    for (let sIdx = 0; sIdx < 6; sIdx++) {
      const student = students[sIdx];
      const selected = questionSelectionService.selectQuestions(
        cs302Questions,
        { questionCount: 5, randomizeOrder: true },
        new SeededRandomGenerator(100 + sIdx)
      );

      const start = new Date(now.getTime() - (7 - sIdx) * 24 * 60 * 60 * 1000);
      const session = await prisma.examSession.create({
        data: {
          examinationId: publishedExam.id,
          studentId: student.id,
          attemptNumber: 1,
          startTime: start,
          expiresAt: new Date(start.getTime() + 20 * 60 * 1000),
          submittedAt: new Date(start.getTime() + 12 * 60 * 1000),
          status: SessionStatus.EVALUATED,
          totalScore: 0,
        },
      });

      let totalScore = 0;
      let firstEvalId: string | null = null;
      let firstEvalScore = 0;

      for (let qIdx = 0; qIdx < selected.length; qIdx++) {
        const snap = selected[qIdx];
        const origQ = cs302Questions.find((q) => q.id === snap.originalQuestionId)!;
        const ansGenerator = sampleAnswersByIndex[sIdx % 2];
        const ansPayload = ansGenerator(origQ, qIdx);

        const sq = await prisma.sessionQuestion.create({
          data: {
            sessionId: session.id,
            originalQuestionId: snap.originalQuestionId,
            questionSnapshot: snap.questionSnapshot as unknown as Prisma.InputJsonValue,
            evaluationRuleSnapshot: snap.evaluationRuleSnapshot as unknown as Prisma.InputJsonValue,
            questionOrder: snap.questionOrder,
            maximumMarks: snap.maximumMarks,
          },
        });

        const ans = await prisma.answer.create({
          data: {
            sessionQuestionId: sq.id,
            answerText: ansPayload.answerText,
            selectedOptionId: ansPayload.selectedOptionId,
          },
        });

        const evalOut = evaluationEngine.evaluateAnswer(
          ansPayload,
          snap.questionSnapshot as unknown as QuestionSnapshot,
          snap.evaluationRuleSnapshot as unknown as EvaluationRuleSnapshot
        );

        const evalRes = await prisma.evaluationResult.create({
          data: {
            answerId: ans.id,
            awardedMarks: evalOut.awardedMarks,
            maximumMarks: evalOut.maximumMarks,
            explanation: evalOut.explanation,
            matchedRules: evalOut.matchedRules as unknown as Prisma.InputJsonValue,
            manualReviewRequired: false,
            evaluationStatus: EvaluationStatus.AUTO_EVALUATED,
          },
        });

        if (qIdx === 0) {
          firstEvalId = evalRes.id;
          firstEvalScore = evalOut.awardedMarks;
        }
        totalScore += evalOut.awardedMarks;
      }

      // Demonstrate one faculty score override + revision history on student02
      if (sIdx === 1 && firstEvalId && firstEvalScore < 2) {
        await prisma.evaluationResult.update({
          where: { id: firstEvalId },
          data: {
            awardedMarks: 2,
            evaluationStatus: EvaluationStatus.OVERRIDDEN,
            explanation: 'Awarded full credit after reviewing student clarification.',
          },
        });
        await prisma.evaluationRevision.create({
          data: {
            evaluationResultId: firstEvalId,
            previousScore: firstEvalScore,
            updatedScore: 2,
            modifiedBy: cs302.facultyId,
            reason: 'Clarified valid alternative phrasing during oral verification.',
          },
        });
        totalScore += 2 - firstEvalScore;
      }

      await prisma.examSession.update({
        where: { id: session.id },
        data: { totalScore: Math.round(totalScore * 100) / 100 },
      });
    }

    // Create one UNDER_REVIEW session on activeExam for student20 so faculty evaluation dashboard has a live pending item
    const cs301Questions = await prisma.question.findMany({
      where: { subjectId: cs301.id },
      include: { options: true, evaluationRule: true },
    });
    const descriptiveOrOral = cs301Questions.filter(
      (q) =>
        q.questionType === QuestionType.DESCRIPTIVE || q.questionType === QuestionType.ORAL_RESPONSE
    );
    const otherCs301 = cs301Questions.filter(
      (q) =>
        q.questionType !== QuestionType.DESCRIPTIVE && q.questionType !== QuestionType.ORAL_RESPONSE
    );
    const reviewCandidateSet = [...descriptiveOrOral.slice(0, 2), ...otherCs301.slice(0, 3)];
    const reviewSelected = questionSelectionService.selectQuestions(
      reviewCandidateSet,
      { questionCount: 5, randomizeOrder: false },
      new SeededRandomGenerator(999)
    );

    const reviewSession = await prisma.examSession.create({
      data: {
        examinationId: activeExam.id,
        studentId: students[19].id,
        attemptNumber: 1,
        startTime: new Date(now.getTime() - 30 * 60 * 1000),
        expiresAt: new Date(now.getTime() - 10 * 60 * 1000),
        submittedAt: new Date(now.getTime() - 15 * 60 * 1000),
        status: SessionStatus.UNDER_REVIEW,
        totalScore: 0,
      },
    });

    let pendingSessionScore = 0;
    for (const snap of reviewSelected) {
      const sq = await prisma.sessionQuestion.create({
        data: {
          sessionId: reviewSession.id,
          originalQuestionId: snap.originalQuestionId,
          questionSnapshot: snap.questionSnapshot as unknown as Prisma.InputJsonValue,
          evaluationRuleSnapshot: snap.evaluationRuleSnapshot as unknown as Prisma.InputJsonValue,
          questionOrder: snap.questionOrder,
          maximumMarks: snap.maximumMarks,
        },
      });
      const ans = await prisma.answer.create({
        data: {
          sessionQuestionId: sq.id,
          answerText:
            snap.questionSnapshot.questionType === QuestionType.DESCRIPTIVE ||
            snap.questionSnapshot.questionType === QuestionType.ORAL_RESPONSE
              ? 'AVL trees keep height strictly balanced within factor 1 for O(log n) lookups, whereas Red-Black trees allow slightly looser balance for faster insertions.'
              : 'Sample submitted response',
        },
      });
      const out = evaluationEngine.evaluateAnswer(
        { answerText: ans.answerText },
        snap.questionSnapshot as unknown as QuestionSnapshot,
        snap.evaluationRuleSnapshot as unknown as EvaluationRuleSnapshot
      );
      await prisma.evaluationResult.create({
        data: {
          answerId: ans.id,
          awardedMarks: out.awardedMarks,
          maximumMarks: out.maximumMarks,
          explanation: out.explanation,
          matchedRules: out.matchedRules as unknown as Prisma.InputJsonValue,
          manualReviewRequired: out.manualReviewRequired,
          evaluationStatus: out.evaluationStatus,
        },
      });
      pendingSessionScore += out.awardedMarks;
    }

    await prisma.examSession.update({
      where: { id: reviewSession.id },
      data: { totalScore: pendingSessionScore },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: 'SYSTEM_SEED_COMPLETED',
        entityType: 'System',
        metadata: {
          questionsSeeded: questionSpecs.length,
          studentsSeeded: students.length,
          facultySeeded: faculties.length,
        },
      },
    });
  }

  console.log('VivaX database seeding complete.');
  console.log('Dev accounts password:', DEV_PASSWORD);
  console.log('Admin: admin@vivax.edu');
  console.log('Faculty: faculty1@vivax.edu, faculty2@vivax.edu, faculty3@vivax.edu');
  console.log('Students: student01@vivax.edu .. student20@vivax.edu');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
