import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { academicApi } from '../../services/endpoints';
import { getApiErrorMessage } from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorState } from '../../components/ui/ErrorState';

export const SettingsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [description, setDescription] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: academicApi.listSettings,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      let parsedValue: unknown = value;
      try {
        parsedValue = JSON.parse(value);
      } catch {
        parsedValue = value;
      }
      return academicApi.upsertSetting({ key, value: parsedValue, description });
    },
    onSuccess: () => {
      showToast('System setting saved', 'success');
      setKey('');
      setValue('');
      setDescription('');
      void qc.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err) => showToast('Save failed', 'error', getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">System Configuration</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage institutional examination defaults and system parameters.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
      >
        <input
          required
          placeholder="Setting Key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Value (JSON or string)"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Save Setting
        </button>
      </form>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message="Failed to load settings" onRetry={refetch} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {data?.map((s) => (
            <div key={s.key} className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-mono text-sm font-semibold">{s.key}</p>
                {s.description && <p className="text-xs text-slate-500 mt-0.5">{s.description}</p>}
              </div>
              <div className="font-mono text-sm bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded">
                {JSON.stringify(s.value)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
