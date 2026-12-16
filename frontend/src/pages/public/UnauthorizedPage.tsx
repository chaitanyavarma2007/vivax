import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

export const UnauthorizedPage: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
    <div className="max-w-md text-center space-y-4">
      <ShieldAlert className="mx-auto h-12 w-12 text-rose-600" />
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Unauthorized Access</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Your account does not have permission to view this resource.
      </p>
      <Link
        to="/"
        className="inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
      >
        Return to dashboard
      </Link>
    </div>
  </div>
);
