import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ExamInterfacePage } from '../src/pages/student/ExamInterfacePage';
import { ToastProvider } from '../src/components/ui/Toast';
import { sessionsApi } from '../src/services/endpoints';

jest.mock('../src/services/endpoints', () => ({
  sessionsApi: {
    get: jest.fn(),
    status: jest.fn(),
    saveAnswer: jest.fn(),
    submit: jest.fn(),
    uploadRecording: jest.fn(),
  },
}));

describe('ExamInterfacePage', () => {
  it('renders assigned questions, supports navigation, and opens submit confirmation dialog', async () => {
    const future = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    (sessionsApi.get as jest.Mock).mockResolvedValue({
      id: 'sess-1',
      examinationId: 'exam-1',
      studentId: 'stu-1',
      attemptNumber: 1,
      startTime: new Date().toISOString(),
      expiresAt: future,
      status: 'IN_PROGRESS',
      version: 1,
      examination: {
        id: 'exam-1',
        title: 'CS301 Midterm Viva',
        maximumMarks: 4,
        passingMarks: 2,
        configuration: { allowBacktracking: true },
      },
      sessionQuestions: [
        {
          id: 'sq-1',
          originalQuestionId: 'q-1',
          questionOrder: 1,
          maximumMarks: 2,
          questionSnapshot: {
            id: 'q-1',
            topic: 'Trees',
            questionText: 'What is the height of a balanced BST with 7 nodes?',
            questionType: 'NUMERICAL',
            difficulty: 'EASY',
            maximumMarks: 2,
            options: [],
          },
          answer: { id: 'a-1', answerText: '2', savedAt: new Date().toISOString(), version: 1 },
        },
        {
          id: 'sq-2',
          originalQuestionId: 'q-2',
          questionOrder: 2,
          maximumMarks: 2,
          questionSnapshot: {
            id: 'q-2',
            topic: 'Stacks',
            questionText: 'Which structure is FIFO?',
            questionType: 'EXACT_ANSWER',
            difficulty: 'EASY',
            maximumMarks: 2,
            options: [],
          },
          answer: null,
        },
      ],
    });
    (sessionsApi.status as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      status: 'IN_PROGRESS',
      expiresAt: future,
      remainingSeconds: 900,
    });
    (sessionsApi.saveAnswer as jest.Mock).mockResolvedValue({ id: 'a-1', version: 2 });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/student/sessions/sess-1']}>
            <Routes>
              <Route path="/student/sessions/:sessionId" element={<ExamInterfacePage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    );

    expect(await screen.findByText('CS301 Midterm Viva')).toBeInTheDocument();
    expect(screen.getByText(/What is the height of a balanced BST/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('2')).toBeInTheDocument();

    // Navigate to Question 2
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(await screen.findByText(/Which structure is FIFO/i)).toBeInTheDocument();

    // Open confirmation dialog
    await user.click(screen.getByRole('button', { name: /submit viva/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/Confirm Submission/i)).toBeInTheDocument();
    });
  });
});
