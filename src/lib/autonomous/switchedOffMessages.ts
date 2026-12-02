// Plain text only, so the admin page can show the same reasons.
/**
 * The automations on /admin/autonomous write to what students see, so they
 * are switched off until each one is rebuilt with real data and human review.
 * Platform audit, 2 Dec 2026 (docs/platform/SECURITY_AUDIT.md, S10).
 *
 * Until then they were unreachable only by accident: their routes checked
 * `user.role`, which on a Supabase user is always 'authenticated'.
 */
export const SWITCHED_OFF = {
  questions:
    'Question generation is switched off. It fills templates with numbers, marks a rotating option as correct ' +
    '(so most answer keys are wrong), labels them as past-year questions and publishes them without review. ' +
    'Add questions through the question bank, where they are reviewed.',
  reminders:
    'Automatic reminders are switched off. They message every student with fixed text, including ' +
    '"Live class in 30 minutes" whether or not a class is scheduled. Use Announcements to message students.',
  daemon:
    'The background worker is switched off. Each cycle creates AI-written notes and questions and publishes them ' +
    'without review, and mints activation codes. Use the question bank, notes and activation codes pages instead.',
} as const;

export type SwitchedOffFeature = keyof typeof SWITCHED_OFF;
