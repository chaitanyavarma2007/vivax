import React from 'react';
import { useAuth } from '../../features/auth/AuthContext';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Profile</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Your institutional account information.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Full Name</p>
            <p className="font-semibold">{user.name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Email</p>
            <p className="font-semibold">{user.email}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Role</p>
            <p className="font-semibold">{user.role}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Department</p>
            <p className="font-semibold">{user.department?.name ?? '—'}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
