import React from 'react';

interface LoadingSkeletonProps {
  variant?: 'page' | 'cards' | 'table' | 'inline';
  rows?: number;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  variant = 'cards',
  rows = 4,
}) => {
  if (variant === 'inline') {
    return (
      <div className="space-y-2.5 animate-pulse" aria-label="Loading">
        <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded-lg w-3/4" />
        <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded-lg w-1/2" />
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="space-y-3 animate-pulse" aria-label="Loading table">
        <div className="h-9 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-full" />
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 bg-slate-100 dark:bg-slate-800/50 rounded-xl w-full" />
        ))}
      </div>
    );
  }

  if (variant === 'page') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="w-full max-w-2xl space-y-5 animate-pulse" aria-label="Loading CollegeHR Pro">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2 flex-1">
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-lg w-40" />
              <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-lg w-56" />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
          <div className="h-48 rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse" aria-label="Loading cards">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
      ))}
    </div>
  );
};
