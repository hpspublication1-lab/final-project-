/** Shared by server and browser code. */
export type ContentCounts = { notes: number | null; videoLectures: number | null; practiceQuestions: number | null };

/** "1,184 Sub-Chapter Notes", or just "Sub-Chapter Notes" when the count is unknown or zero. */
export function withCount(count: number | null, label: string): string {
  return typeof count === 'number' && count > 0 ? `${count.toLocaleString('en-US')} ${label}` : label;
}
