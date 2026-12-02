import React from 'react';

/** Page placeholder while an admin page loads. The menu comes from the admin layout. */
export default function Loading() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <div className="h-7 w-64 rounded-lg bg-muted" />
        <div className="h-4 w-96 max-w-full rounded bg-muted/60" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-card border border-border" />
        ))}
      </div>
      <div className="h-80 rounded-2xl bg-card border border-border" />
    </div>
  );
}
