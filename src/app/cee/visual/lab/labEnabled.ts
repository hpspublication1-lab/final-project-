/** The player lab is for previews and local development only. Production always gets a 404. */
export function labEnabled(): boolean {
  if (process.env.VERCEL_ENV === 'production') return false;
  return (
    process.env.VERCEL_ENV === 'preview' ||
    process.env.NODE_ENV === 'development' ||
    process.env.CEE_VISUAL_LAB === '1'
  );
}
