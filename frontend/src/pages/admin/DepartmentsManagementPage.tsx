import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { academicApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';

export const DepartmentsManagementPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['departments'],
    queryFn: academicApi.listDepartments,
  });

  const createMutation = useMutation({
    mutationFn: () => academicApi.createDepartment({ name, code }),
    onSuccess: () => {
      showToast('Department created', 'success');
      setName('');
      setCode('');
      void qc.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (err) => showToast('Failed to create department', 'error', getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Departments</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage academic departments in the institution.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3"
      >
        <input
          required
          placeholder="Department Name (e.g., Electrical Engineering)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Code (e.g., EEE)"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="w-36 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          Add Department
        </button>
      </form>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message="Failed to load departments" onRetry={refetch} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data?.map((dept) => (
            <div
              key={dept.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900 dark:text-white">{dept.name}</h3>
                <span className="rounded bg-brand-50 dark:bg-brand-950 px-2 py-0.5 text-xs font-semibold text-brand-700 dark:text-brand-300">
                  {dept.code}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {dept._count?.subjects ?? 0} subjects &middot; {dept._count?.users ?? 0} users
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
