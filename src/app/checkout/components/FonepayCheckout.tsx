'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, Loader2, ArrowLeft, ShieldCheck, Smartphone, Lock, Zap, Clock, CreditCard, MessageCircle, HelpCircle, FileText } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import PageTransitionWrapper from '@/components/PageTransitionWrapper';
import { SUPPORT_CONFIG } from '@/lib/config/support';

type Stage = 'idle' | 'generating' | 'awaiting' | 'success' | 'failed';

interface QrResponse {
  prn: string;
  amount: number;
  label: string;
  qrDataUrl: string;
}

export const PLAN_DETAILS: Record<
  string,
  { title: string; price: number; originalPrice?: number; validity: string; desc: string; balanceLaterNpr?: number }
> = {
  // New Unified CEE Monthly Tiers
  'cee-premium-monthly': { title: 'CEE Premium · Monthly Plan', price: 350, validity: '30 Days', desc: 'Complete Notes, 15K MCQs, Verified PYQs & 4 Grand Mocks' },
  'cee-ai-pro-monthly': { title: 'CEE AI Pro · Monthly Plan', price: 600, validity: '30 Days', desc: 'Everything in Premium + Unlimited Mocks, AI Mistake Diagnosis & 75 AI Requests/Day' },
  'cee-premium-yearly': { title: 'CEE Premium · Annual Plan', price: 3150, originalPrice: 4200, validity: '365 Days (1 Year)', desc: '1-Year Full Access to Notes, Question Bank, Verified PYQs & SM-2 Flashcards' },
  'cee-ai-pro-yearly': { title: 'CEE AI Pro · Annual Intensive', price: 5400, originalPrice: 7200, validity: '365 Days (1 Year)', desc: '1-Year Unlimited CEE Mocks, 75 AI Requests/Day, AI Flashcard Generator & Weak-Topic Reports' },

  // CEE Medical Entrance Flagships & Crash Courses
  'cee-mbbs-mastery-2026': { title: 'CEE MBBS Super Target Batch 2026', price: 7990, originalPrice: 14990, validity: '180 Days (Full Cycle)', desc: "Nepal's premier MECEE MBBS/BDS Entrance Batch with daily live masterclasses, 15K MCQs & -0.25 mock tests" },
  'cee-45-day-crash-course': { title: 'CEE 45-Day Ultimate Crash Course 2026', price: 2299, originalPrice: 4990, validity: '45 Days Intensive', desc: 'Complete Fast-Track Revision, 500 Formulae, and 20 Full-Length Timed Mocks' },
  'cee-crash-course-deposit': { title: 'CEE 45-Day Crash Course · Seat Reservation Deposit', price: 300, validity: '90 Days AI Pro Access', desc: 'NPR 300 refundable reservation deposit. 100% credited toward course fee. Remaining balance NPR 1,999 due within 7 days of batch launch.', balanceLaterNpr: 1999 },
  'cee-crash-course-balance': { title: 'CEE 45-Day Crash Course · Remaining Balance', price: 1999, originalPrice: 2299, validity: '45 Days Intensive', desc: 'Remaining balance after NPR 300 seat reservation deposit. Grants full access to live crash course batch.' },
  'crash-course': { title: 'CEE 45-Day Crash Course', price: 2299, originalPrice: 4990, validity: '45 Days', desc: 'Complete Revision Bootcamp & 100 High-Yield Derivations' },
  pro: { title: 'CEE 45-Day Crash Course', price: 2299, originalPrice: 4990, validity: '45 Days', desc: 'Complete Revision Bootcamp & 100 High-Yield Derivations' },
  'cee-physics-chemistry-booster': { title: 'CEE Physics & Chemistry Booster', price: 3990, originalPrice: 5990, validity: '90 Days', desc: 'High-Yield Formula Batch and Calculation Shortcuts' },

  // Preserved Legacy SKUs
  'pro-monthly': { title: 'CEE Pro · Monthly Plan', price: 1299, validity: '30 Days', desc: 'Full Access to 15K MCQs, Mocks & 24/7 AI Tutor' },
  'pro-yearly': { title: 'CEE Pro · Yearly Intensive', price: 11690, validity: '365 Days (1 Year)', desc: '1-Year Full Access to 15K MCQs, Grand Mocks, 1v1 Arena & Weak-Topic Reports' },
  'student-monthly': { title: 'CEE Student · Monthly Plan', price: 799, validity: '30 Days', desc: 'Monthly CEE Question Bank, Flashcards & Chapter Mocks' },
  'student-yearly': { title: 'CEE Student · Yearly Plan', price: 7190, validity: '365 Days (1 Year)', desc: 'Full-Year Access to CEE Question Bank & Chapter Tests' },

  // SEE Class 10 & NEB Class 11/12 Board
  'see-class-10-board-topper-batch': { title: 'SEE Class 10 Board Topper Batch 2082/2083', price: 4990, originalPrice: 7990, validity: '365 Days (Full Academic Year)', desc: 'Full Class 10 video curriculum, 10-year model paper bank, AI Vision Marker & Live Classes' },
  'see-opt-math-science-mastery': { title: 'SEE Optional Math & Science Score Booster', price: 2990, originalPrice: 4990, validity: '120 Days', desc: 'Targeted score booster for Class 10 Science & Optional Math' },
  'neb-class-11-science-mastery': { title: 'NEB Class 11 Science & Mathematics Foundation Batch', price: 3990, originalPrice: 5990, validity: '365 Days (Full Academic Year)', desc: 'Complete Class 11 Physics, Chemistry, Math & Biology with derivations and entrance bridge MCQs' },
  'neb-class-12-board-topper-batch': { title: 'NEB Class 12 Board Topper & Entrance Bridge Batch', price: 4490, originalPrice: 6990, validity: '365 Days (Full Academic Year)', desc: 'Complete Class 12 NEB Board derivations, solved Old-is-Gold vault & CEE/IOE entrance bridge' },

  // IOE Engineering & Lok Sewa Aayog
  'ioe-engineering-entrance-2026': { title: 'IOE / BE Engineering Entrance Super Target Batch 2026', price: 6990, originalPrice: 11990, validity: '180 Days (Full Entrance Cycle)', desc: 'TU IOE Pulchowk 140-Mark CBT Mocks, Calculus & Physics Shortcuts, and 10,000+ Engineering MCQs' },
  'lok-sewa-aayog-preparation-2082': { title: 'Lok Sewa Aayog (Kharidar / Nasu / Officer) GK & IQ Mastery', price: 3490, originalPrice: 5500, validity: '180 Days (6 Months)', desc: 'Complete PSC Nepal First Paper (GK + IQ) & Paper II Governance with -20% negative-marking mocks' },

  // Secondary Tracks
  'english-ielts-target-8-mastery': { title: 'IELTS Target Band 8.0+ Mastery', price: 3490, originalPrice: 5990, validity: '60 Days', desc: 'AI Speaking simulator, Writing Task 1 & 2 evaluation, IELTS-format practice tests' },
  'english-pte-academic-express': { title: 'PTE Academic 79+ Express Preparation', price: 2990, validity: '30 Days', desc: 'Intensive PTE Academic templates, pronunciation drills, and timed mock evaluations' },
  'english-spoken-fluency-pro': { title: 'Spoken English & Fluency Masterclass', price: 1990, validity: '60 Days', desc: 'Daily speaking practice and professional pronunciation drills' },
  'digital-ai-prompt-engineering': { title: 'AI Tools & Prompt Engineering', price: 1490, validity: '30 Days', desc: 'ChatGPT, Midjourney, Claude & Automation for Beginners' },
  'digital-python-programming-zero-to-hero': { title: 'Python Programming Zero to Hero', price: 2490, validity: '60 Days', desc: 'Hands-on Python coding, automation scripts and AI API integrations' },
  'digital-marketing-canva-freelancing': { title: 'Digital Marketing & Freelancing 101', price: 1990, validity: '45 Days', desc: 'Meta Ads, SEO, content creation, and Upwork/Fiverr setup' },
};

// Poll Fonepay for up to ~5 minutes; a dynamic QR expires around then.
const POLL_INTERVAL_MS = 3000;
const MAX_POLL_MS = 5 * 60 * 1000;
const WHATSAPP_NUMBER = SUPPORT_CONFIG.whatsappNumber;

export default function FonepayCheckout({ plan }: { plan: string }) {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [qr, setQr] = useState<QrResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number>(0);

  const selectedPlanInfo = PLAN_DETAILS[plan] || PLAN_DETAILS['cee-mbbs-mastery-2026'];

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setIsAuthenticated(!!data.user));
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const startPolling = useCallback(
    (prn: string, label: string) => {
      startedAtRef.current = Date.now();
      stopPolling();
      pollRef.current = setInterval(async () => {
        if (Date.now() - startedAtRef.current > MAX_POLL_MS) {
          stopPolling();
          setStage('failed');
          setError('This payment QR session expired (5 minutes timeout). Generate a new QR code below.');
          return;
        }
        try {
          const res = await fetch('/api/payments/fonepay/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prn }),
          });
          const data = await res.json();
          if (data.status === 'completed') {
            stopPolling();
            setStage('success');
            const params = new URLSearchParams({
              plan: label,
              prn,
              ...(data.invoiceNumber ? { invoice: data.invoiceNumber } : {}),
            });
            router.push(`/payment-success?${params.toString()}`);
          } else if (data.status === 'failed') {
            stopPolling();
            setStage('failed');
            setError('The payment did not complete. Please try scanning again or contact support.');
          }
        } catch {
          // transient network blip — keep polling
        }
      }, POLL_INTERVAL_MS);
    },
    [router, stopPolling]
  );

  const handleGenerate = async () => {
    setStage('generating');
    setError(null);
    try {
      const res = await fetch('/api/payments/fonepay/qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStage('failed');
        setError(data.error ?? 'Could not generate the QR. Please try again.');
        return;
      }
      setQr(data as QrResponse);
      setStage('awaiting');
      startPolling(data.prn, data.label ?? plan);
    } catch {
      setStage('failed');
      setError('Connection error. Please verify your internet connection and try again.');
    }
  };

  const reset = () => {
    stopPolling();
    setQr(null);
    setError(null);
    setStage('idle');
  };

  const buildWhatsAppSupportUrl = () => {
    const prnStr = qr?.prn ? ` (PRN: ${qr.prn})` : '';
    const msg = `Hi! I need help with my payment on Samyak Tutor for *${selectedPlanInfo.title}*${prnStr}. Please guide me.`;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
  };

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 size={32} className="animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <PageTransitionWrapper>
        <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10">
          <div className="card-base max-w-md w-full text-center p-8 space-y-5">
            <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto text-primary">
              <ShieldCheck size={32} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-extrabold text-foreground">Sign in to Complete Checkout</h2>
              <p className="text-muted-foreground text-xs sm:text-sm leading-relaxed">
                Your selected program is saved below. Sign in or create a student account to continue directly to payment for this offer.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-muted/50 border border-border/80 text-left space-y-1.5 text-xs">
              <span className="text-[10px] font-mono font-bold uppercase text-primary block">
                Selected Offer Preserved
              </span>
              <p className="font-bold text-foreground text-sm">{selectedPlanInfo.title}</p>
              <div className="flex items-center justify-between text-muted-foreground pt-1 border-t border-border/60">
                <span>Validity: {selectedPlanInfo.validity}</span>
                <span className="font-black text-foreground font-mono">
                  NPR {selectedPlanInfo.price.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <Link
              href={`/login?redirect=${encodeURIComponent(`/checkout?plan=${plan}`)}`}
              className="btn-primary w-full justify-center py-3.5 text-sm font-bold shadow-md"
            >
              Sign In / Register to Continue
            </Link>

            <Link
              href="/courses"
              className="block text-xs text-muted-foreground hover:text-foreground underline"
            >
              ← Return to Course Catalogue
            </Link>
          </div>
        </div>
      </PageTransitionWrapper>
    );
  }

  return (
    <PageTransitionWrapper>
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl space-y-6">
          <div className="flex items-center justify-between">
            <Link
              href="/courses"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors font-medium"
            >
              <ArrowLeft size={15} />
              Back to Course Catalogue
            </Link>
            <Link
              href="/pricing"
              className="text-xs font-bold text-primary hover:underline"
            >
              Compare All Plans →
            </Link>
          </div>

          <div className="grid md:grid-cols-12 gap-6 items-start">
            {/* Left: Order Summary & Trust Badges */}
            <div className="md:col-span-5 bg-card border border-border/80 rounded-3xl p-6 space-y-5 shadow-sm">
              <div className="border-b border-border/60 pb-3">
                <span className="text-xs font-black uppercase text-muted-foreground font-mono">ORDER SUMMARY</span>
                <h2 className="text-lg font-black text-foreground mt-1">{selectedPlanInfo.title}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{selectedPlanInfo.desc}</p>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between items-center py-1">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Clock size={13} className="text-indigo-500" /> Validity Period
                  </span>
                  <span className="font-bold text-foreground">{selectedPlanInfo.validity}</span>
                </div>

                <div className="flex justify-between items-center py-1">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Zap size={13} className="text-amber-500" /> Access Activation
                  </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">Instant Upon Verification</span>
                </div>

                <div className="flex justify-between items-center py-1">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <CreditCard size={13} className="text-primary" /> Gateway Network
                  </span>
                  <span className="font-bold text-foreground">Fonepay Dynamic QR</span>
                </div>

                <div className="pt-3 border-t border-border/60 space-y-1.5">
                  <div className="flex justify-between items-center text-base font-black text-foreground">
                    <span>Payable Now</span>
                    <span className="text-primary font-mono">NPR {selectedPlanInfo.price.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-muted-foreground">
                    <span>Balance Payable Later</span>
                    <span className="font-bold text-foreground">
                      NPR {(selectedPlanInfo.balanceLaterNpr ?? 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Supported Banking Apps Banner */}
              <div className="bg-muted/40 border border-border/60 rounded-2xl p-3.5 space-y-2">
                <p className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                  <Smartphone size={13} className="text-primary" /> Supported Nepal Payment Apps:
                </p>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-bold text-muted-foreground">
                  <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/20">eSewa</span>
                  <span className="bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2 py-0.5 rounded-full border border-purple-500/20">Khalti</span>
                  <span className="bg-red-500/10 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full border border-red-500/20">IME Pay</span>
                  <span className="bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full border border-blue-500/20">50+ Bank Apps</span>
                </div>
              </div>

              {/* Compact Security & Refund Policy List */}
              <div className="space-y-1.5 text-[11px] text-muted-foreground pt-1">
                <div className="flex items-center gap-1.5">
                  <Lock size={12} className="text-emerald-500 shrink-0" />
                  <span>256-Bit TLS HTTPS-Encrypted Connection</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck size={12} className="text-primary shrink-0" />
                  <span>
                    7-Day Refund Policy ·{' '}
                    <Link href="/refund" className="underline hover:text-foreground">
                      Read Refund Terms
                    </Link>
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Payment Action Card */}
            <div className="md:col-span-7 bg-card border border-border rounded-3xl p-6 sm:p-8 shadow-md">
              {stage === 'success' ? (
                <div className="text-center space-y-4 py-4">
                  <div className="w-16 h-16 rounded-full bg-success-light border border-success/20 flex items-center justify-center mx-auto text-success">
                    <CheckCircle2 size={36} />
                  </div>
                  <h3 className="text-xl font-extrabold text-foreground">Payment Confirmed!</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed max-w-sm mx-auto">
                    Your enrollment in <strong>{selectedPlanInfo.title}</strong> has been server-verified. Redirecting to confirmation page…
                  </p>
                  <div className="flex items-center justify-center gap-2 text-xs text-primary font-bold">
                    <Loader2 size={15} className="animate-spin" />
                    Opening Dashboard…
                  </div>
                </div>
              ) : (
                <>
                  <div className="text-center mb-6">
                    <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-3 text-primary">
                      <Smartphone size={24} />
                    </div>
                    <h1 className="text-xl font-black text-foreground">Pay with Fonepay Dynamic QR</h1>
                    <p className="text-muted-foreground text-xs mt-1 leading-relaxed">
                      Scan the dynamic QR code with any mobile banking app or wallet supporting Fonepay.
                    </p>
                  </div>

                  {/* Error Alert */}
                  {error && (
                    <div className="bg-error-light border border-error/20 rounded-2xl p-4 flex items-start gap-3 mb-5 text-xs text-error">
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold">Payment Status Update</p>
                        <p>{error}</p>
                      </div>
                    </div>
                  )}

                  {/* Awaiting QR Payment */}
                  {stage === 'awaiting' && qr ? (
                    <div className="text-center space-y-4">
                      <div className="inline-block rounded-2xl border-2 border-primary/30 bg-white p-4 shadow-md">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={qr.qrDataUrl}
                          alt="Fonepay payment QR"
                          width={240}
                          height={240}
                          className="w-[240px] h-[240px] mx-auto"
                        />
                      </div>

                      <div>
                        <p className="text-2xl font-black text-foreground font-mono">NPR {qr.amount.toLocaleString('en-IN')}</p>
                        <p className="text-xs text-muted-foreground font-medium">{qr.label} · PRN: {qr.prn}</p>
                      </div>

                      <div className="bg-primary/10 border border-primary/20 rounded-xl p-3 text-xs text-primary font-bold flex items-center justify-center gap-2">
                        <Loader2 size={15} className="animate-spin shrink-0" />
                        <span>Checking Fonepay confirmation... Access activates automatically upon payment.</span>
                      </div>

                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        🔒 Safe &amp; Idempotent: Do not make a duplicate payment while waiting.
                      </p>

                      <div className="flex gap-2 pt-2">
                        <button onClick={reset} className="btn-secondary flex-1 justify-center text-xs py-2.5">
                          Cancel &amp; Reset
                        </button>
                        <a
                          href={buildWhatsAppSupportUrl()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary flex-1 justify-center text-xs py-2.5 gap-1.5 bg-emerald-600 hover:bg-emerald-700 border-none"
                        >
                          <MessageCircle size={14} />
                          Need Help?
                        </a>
                      </div>
                    </div>
                  ) : (
                    /* Initial Generate Action */
                    <div className="space-y-5">
                      <div className="bg-muted/40 border border-border/60 rounded-2xl p-4 space-y-2 text-xs">
                        <p className="font-bold text-foreground">How to Pay:</p>
                        <ol className="list-decimal list-inside space-y-1 text-muted-foreground text-[11px] leading-relaxed">
                          <li>Click <strong>Generate Fonepay QR</strong> below.</li>
                          <li>Open your eSewa, Khalti, IME Pay, or Bank app.</li>
                          <li>Scan the QR code and confirm the exact amount.</li>
                          <li>Course access activates automatically upon verification.</li>
                        </ol>
                      </div>

                      <button
                        onClick={handleGenerate}
                        disabled={stage === 'generating'}
                        className="btn-primary w-full justify-center py-3.5 text-sm font-black shadow-md disabled:opacity-50"
                      >
                        {stage === 'generating' ? (
                          <>
                            <Loader2 size={16} className="animate-spin mr-2" />
                            Generating Fonepay Dynamic QR…
                          </>
                        ) : stage === 'failed' ? (
                          'Generate New Fonepay QR'
                        ) : (
                          'Generate Fonepay QR Code'
                        )}
                      </button>

                      <div className="text-center space-y-1.5 text-[11px] text-muted-foreground">
                        <div className="flex items-center justify-center gap-1.5 font-medium">
                          <ShieldCheck size={13} className="text-emerald-500" />
                          <span>Direct server-side verification with Fonepay.</span>
                        </div>
                        <p className="text-[10px]">
                          By continuing, you agree to Samyak CEE{' '}
                          <Link href="/terms" target="_blank" className="underline hover:text-foreground">Terms</Link>{' '}
                          &amp;{' '}
                          <Link href="/refund" target="_blank" className="underline hover:text-foreground">Refund Policy</Link>.
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </PageTransitionWrapper>
  );
}
