import React from 'react';
import { AlertCircle } from 'lucide-react';

export const ErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-col items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-6 py-10 text-center"
  >
    <AlertCircle className="h-8 w-8 text-rose-600 dark:text-rose-400" />
    <p className="mt-2 text-sm font-medium text-rose-900 dark:text-rose-200">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-lg bg-rose-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-rose-700"
      >
        Retry
      </button>
    )}
  </div>
);
