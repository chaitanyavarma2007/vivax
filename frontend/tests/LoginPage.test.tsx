import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '../src/pages/public/LoginPage';
import { ToastProvider } from '../src/components/ui/Toast';

const mockLogin = jest.fn();
const mockNavigate = jest.fn();

jest.mock('../src/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    login: mockLogin,
    logout: jest.fn(),
    refreshUser: jest.fn(),
  }),
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

describe('LoginPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders login form and validates invalid inputs', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/valid institutional email/i)).toBeInTheDocument();
    expect(await screen.findByText(/at least 6 characters/i)).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('submits valid credentials and redirects based on role', async () => {
    mockLogin.mockResolvedValueOnce({
      id: 'u1',
      name: 'Prof. Elena',
      email: 'faculty1@vivax.edu',
      role: 'FACULTY',
      isActive: true,
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: 'Faculty' }));
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('faculty1@vivax.edu', 'VivaX@Dev2026!');
      expect(mockNavigate).toHaveBeenCalledWith('/faculty', { replace: true });
    });
  });
});
