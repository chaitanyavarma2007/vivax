import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'VivaX – Automated Viva Examination and Management System API',
      version: '1.0.0',
      description:
        'Versioned REST API for deterministic automated viva examination administration, randomized question selection, rule-based evaluation, faculty review, and analytics.',
    },
    servers: [
      {
        url: '/api/v1',
        description: 'Version 1 API base path',
      },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        ApiError: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'VALIDATION_ERROR' },
                message: { type: 'string', example: 'Request validation failed' },
                correlationId: { type: 'string' },
              },
            },
          },
        },
      },
    },
    security: [{ BearerAuth: [] }],
    paths: {
      '/health': {
        get: { tags: ['Health'], summary: 'Check API and PostgreSQL health', security: [], responses: { 200: { description: 'Healthy' } } },
      },
      '/auth/login': {
        post: { tags: ['Authentication'], summary: 'Authenticate user and issue JWT + refresh cookie', security: [], responses: { 200: { description: 'Authenticated' }, 401: { description: 'Invalid credentials' } } },
      },
      '/auth/refresh': {
        post: { tags: ['Authentication'], summary: 'Rotate refresh token and issue new access JWT', security: [], responses: { 200: { description: 'Refreshed' } } },
      },
      '/auth/logout': {
        post: { tags: ['Authentication'], summary: 'Revoke refresh token and clear session cookies', responses: { 200: { description: 'Logged out' } } },
      },
      '/auth/me': {
        get: { tags: ['Authentication'], summary: 'Get authenticated user profile and subject relations', responses: { 200: { description: 'User profile' } } },
      },
      '/users': {
        get: { tags: ['Users'], summary: 'List users (Admin)', responses: { 200: { description: 'Paginated users' } } },
        post: { tags: ['Users'], summary: 'Create user account (Admin)', responses: { 201: { description: 'User created' } } },
      },
      '/users/{id}': {
        get: { tags: ['Users'], summary: 'Get user by ID (Admin or Self)', responses: { 200: { description: 'User record' } } },
        patch: { tags: ['Users'], summary: 'Update or activate/deactivate user (Admin)', responses: { 200: { description: 'User updated' } } },
      },
      '/departments': {
        get: { tags: ['Academic'], summary: 'List departments', responses: { 200: { description: 'Departments list' } } },
        post: { tags: ['Academic'], summary: 'Create department (Admin)', responses: { 201: { description: 'Created' } } },
      },
      '/subjects': {
        get: { tags: ['Subjects'], summary: 'List subjects scoped to user role', responses: { 200: { description: 'Paginated subjects' } } },
        post: { tags: ['Subjects'], summary: 'Create subject (Admin)', responses: { 201: { description: 'Created' } } },
      },
      '/subjects/{id}': {
        get: { tags: ['Subjects'], summary: 'Get subject details', responses: { 200: { description: 'Subject details' } } },
        patch: { tags: ['Subjects'], summary: 'Update subject (Admin)', responses: { 200: { description: 'Updated' } } },
      },
      '/questions': {
        get: { tags: ['Questions'], summary: 'List/filter/paginate question bank (Admin/Faculty)', responses: { 200: { description: 'Paginated questions' } } },
        post: { tags: ['Questions'], summary: 'Create question with deterministic evaluation rule', responses: { 201: { description: 'Created' } } },
      },
      '/questions/import': {
        post: { tags: ['Questions'], summary: 'Import questions from JSON or CSV with duplicate/validation reporting', responses: { 201: { description: 'Import report' } } },
      },
      '/questions/{id}': {
        get: { tags: ['Questions'], summary: 'Get question by ID', responses: { 200: { description: 'Question details' } } },
        patch: { tags: ['Questions'], summary: 'Update question (preserves historical session snapshots)', responses: { 200: { description: 'Updated' } } },
        delete: { tags: ['Questions'], summary: 'Delete or archive question when historical references exist', responses: { 200: { description: 'Archived or deleted' } } },
      },
      '/exams': {
        get: { tags: ['Examinations'], summary: 'List examinations scoped by role', responses: { 200: { description: 'Paginated examinations' } } },
        post: { tags: ['Examinations'], summary: 'Create examination in DRAFT status', responses: { 201: { description: 'Created' } } },
      },
      '/exams/{id}': {
        get: { tags: ['Examinations'], summary: 'Get examination details', responses: { 200: { description: 'Examination details' } } },
        patch: { tags: ['Examinations'], summary: 'Update DRAFT/SCHEDULED examination', responses: { 200: { description: 'Updated' } } },
      },
      '/exams/{id}/schedule': {
        post: { tags: ['Examinations'], summary: 'Transition examination from DRAFT to SCHEDULED/ACTIVE', responses: { 200: { description: 'Scheduled' } } },
      },
      '/exams/{id}/enrollments': {
        post: { tags: ['Examinations'], summary: 'Enroll eligible students in examination', responses: { 200: { description: 'Enrolled' } } },
      },
      '/exams/{id}/start': {
        post: { tags: ['Examinations'], summary: 'Start or resume student viva session with randomized selection', responses: { 201: { description: 'Session started' } } },
      },
      '/exams/{id}/close': {
        post: { tags: ['Examinations'], summary: 'Close active examination', responses: { 200: { description: 'Closed' } } },
      },
      '/exams/{id}/publish': {
        post: { tags: ['Examinations'], summary: 'Publish evaluated results (blocked if manual reviews are pending)', responses: { 200: { description: 'Published' } } },
      },
      '/sessions/{id}': {
        get: { tags: ['Sessions'], summary: 'Retrieve examination session (strips expected answers for students)', responses: { 200: { description: 'Session details' } } },
      },
      '/sessions/{id}/status': {
        get: { tags: ['Sessions'], summary: 'Get server-authoritative status and remaining seconds', responses: { 200: { description: 'Session status' } } },
      },
      '/sessions/{id}/answers/{questionId}': {
        put: { tags: ['Sessions'], summary: 'Auto-save student answer with optimistic concurrency check', responses: { 200: { description: 'Answer saved' } } },
      },
      '/sessions/{id}/recordings': {
        post: { tags: ['Sessions'], summary: 'Upload oral response audio recording', responses: { 201: { description: 'Uploaded' } } },
      },
      '/sessions/{id}/submit': {
        post: { tags: ['Sessions'], summary: 'Idempotently submit session and trigger deterministic evaluation', responses: { 200: { description: 'Submitted' } } },
      },
      '/evaluations/pending': {
        get: { tags: ['Evaluation'], summary: 'List sessions pending manual faculty review', responses: { 200: { description: 'Pending sessions' } } },
      },
      '/evaluations/{sessionId}': {
        get: { tags: ['Evaluation'], summary: 'Inspect full session evaluation details and rubrics', responses: { 200: { description: 'Evaluation details' } } },
      },
      '/evaluations/{sessionId}/review': {
        post: { tags: ['Evaluation'], summary: 'Submit manual evaluation scores with mandatory reasons', responses: { 200: { description: 'Reviewed' } } },
      },
      '/evaluations/results/{id}/score': {
        patch: { tags: ['Evaluation'], summary: 'Override score with mandatory explanation and revision history', responses: { 200: { description: 'Overridden' } } },
      },
      '/reports/dashboard': {
        get: { tags: ['Reports'], summary: 'Role-specific live dashboard summary metrics', responses: { 200: { description: 'Dashboard data' } } },
      },
      '/reports/student/{id}': {
        get: { tags: ['Reports'], summary: 'Student scorecard and topic/difficulty breakdown', responses: { 200: { description: 'Student report' } } },
      },
      '/reports/exam/{id}': {
        get: { tags: ['Reports'], summary: 'Examination statistics, distribution, topic & question analytics', responses: { 200: { description: 'Exam report' } } },
      },
      '/reports/exam/{id}/export': {
        get: { tags: ['Reports'], summary: 'Export examination report as CSV or printable HTML', responses: { 200: { description: 'Exported file' } } },
      },
      '/audit-logs': {
        get: { tags: ['Audit'], summary: 'Query immutable audit log trail (Admin)', responses: { 200: { description: 'Paginated audit logs' } } },
      },
    },
  },
  apis: [],
};

export const swaggerSpec = swaggerJsdoc(options);
