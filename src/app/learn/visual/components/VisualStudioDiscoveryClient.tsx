'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import DashboardLayout from '@/components/DashboardLayout';
import { type VisualLessonPublishedPayload } from '@/lib/cee/visual/canonicalLessons';
import {
  Sparkles,
  Search,
  ArrowRight,
  Layers,
  Activity,
  CheckCircle2,
  ShieldCheck,
  Eye,
  Zap,
  Filter,
  Flame,
  HelpCircle,
  Stethoscope,
  BookOpen,
} from 'lucide-react';

interface VisualStudioDiscoveryClientProps {
  lessons: VisualLessonPublishedPayload[];
}

type FilterCategory = 'ALL' | 'CARDIO_RESPIRATORY' | 'RENAL_EXCRETORY' | 'NEURO_SENSE';

const CATEGORY_TABS: { id: FilterCategory; label: string; countPredicate: (l: VisualLessonPublishedPayload) => boolean }[] = [
  { id: 'ALL', label: 'All Modules', countPredicate: () => true },
  {
    id: 'CARDIO_RESPIRATORY',
    label: 'Cardiovascular & Respiratory',
    countPredicate: (l) => l.slug === 'human-heart' || l.slug === 'gas-exchange',
  },
  {
    id: 'RENAL_EXCRETORY',
    label: 'Renal & Excretory',
    countPredicate: (l) => l.slug === 'nephron',
  },
  {
    id: 'NEURO_SENSE',
    label: 'Neurobiology & Sense Organs',
    countPredicate: (l) =>
      ['synapse', 'reflex-arc', 'neuron', 'human-brain', 'sense-organs'].includes(l.slug),
  },
];

export default function VisualStudioDiscoveryClient({ lessons }: VisualStudioDiscoveryClientProps) {
  const [isDark, setIsDark] = useState(false);
  const [activeCategory, setActiveCategory] = useState<FilterCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Filter lessons based on category and search query
  const filteredLessons = useMemo(() => {
    return lessons.filter((lesson) => {
      // Category filter
      if (activeCategory === 'CARDIO_RESPIRATORY' && !['human-heart', 'gas-exchange'].includes(lesson.slug)) {
        return false;
      }
      if (activeCategory === 'RENAL_EXCRETORY' && lesson.slug !== 'nephron') {
        return false;
      }
      if (
        activeCategory === 'NEURO_SENSE' &&
        !['synapse', 'reflex-arc', 'neuron', 'human-brain', 'sense-organs'].includes(lesson.slug)
      ) {
        return false;
      }

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = lesson.title.toLowerCase().includes(q);
        const matchesTopic = lesson.topic.toLowerCase().includes(q);
        const matchesChapter = lesson.chapter.toLowerCase().includes(q);
        const matchesObjectives = lesson.objectives.some((o) => o.toLowerCase().includes(q));
        const matchesHotspots = (lesson.manifest.hotspots ?? []).some(
          (h) => h.label.toLowerCase().includes(q) || (h.explanation ?? '').toLowerCase().includes(q)
        );
        return matchesTitle || matchesTopic || matchesChapter || matchesObjectives || matchesHotspots;
      }

      return true;
    });
  }, [lessons, activeCategory, searchQuery]);

  // Aggregate Metrics
  const totalStages = useMemo(
    () => lessons.reduce((sum, l) => sum + (l.manifest.simulation?.steps.length ?? 0), 0),
    [lessons]
  );
  const totalHotspots = useMemo(
    () => lessons.reduce((sum, l) => sum + (l.manifest.hotspots?.length ?? 0), 0),
    [lessons]
  );
  const totalQuestions = useMemo(
    () => lessons.reduce((sum, l) => sum + (l.practiceQuestions.length ?? 0), 0),
    [lessons]
  );

  return (
    <DashboardLayout isDark={isDark} onToggleDark={() => setIsDark(!isDark)}>
      <div className="max-w-7xl mx-auto space-y-8 pb-16">
        {/* Hero Section */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950/70 to-slate-950 border border-indigo-500/20 p-6 md:p-10 shadow-2xl">
          {/* Subtle Ambient Background Gradients */}
          <div className="absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/3 -mb-20 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold tracking-wide uppercase">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Nepal Medical Education Commission (MEC) Verified Curriculum</span>
            </div>

            <h1 className="text-3xl md:text-5xl font-black text-white tracking-tight leading-[1.1]">
              CEE 3D Visual <br className="hidden sm:inline" />
              <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-indigo-400 bg-clip-text text-transparent">
                Intelligence Studio
              </span>
            </h1>

            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              Explore high-yield physiological mechanisms through interactive 3D WebGL anatomical models,
              kinetic stage simulations, raycasted landmarks, and verified MEC CEE entrance drills.
            </p>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80">
              <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="text-2xl font-black font-mono text-emerald-400">
                  {lessons.length}
                </div>
                <div className="text-xs text-slate-400 font-medium mt-0.5">Canonical Modules</div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="text-2xl font-black font-mono text-indigo-400">
                  {totalStages}
                </div>
                <div className="text-xs text-slate-400 font-medium mt-0.5">Kinetic Stages</div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="text-2xl font-black font-mono text-amber-400">
                  {totalHotspots}
                </div>
                <div className="text-xs text-slate-400 font-medium mt-0.5">Interactive Hotspots</div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="text-2xl font-black font-mono text-sky-400">
                  {totalQuestions}
                </div>
                <div className="text-xs text-slate-400 font-medium mt-0.5">MEC CEE Drills</div>
              </div>
            </div>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-card border border-border p-4 rounded-2xl shadow-sm">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
            {CATEGORY_TABS.map((tab) => {
              const count = lessons.filter(tab.countPredicate).length;
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-border text-muted-foreground'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="relative min-w-[240px] md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search organ, topic, landmark..."
              className="w-full pl-9 pr-4 py-2 text-xs bg-muted/60 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
          </div>
        </div>

        {/* Lessons Grid */}
        {filteredLessons.length === 0 ? (
          <div className="bg-card border border-border rounded-3xl p-12 text-center space-y-3">
            <HelpCircle className="w-10 h-10 text-muted-foreground mx-auto" />
            <h3 className="text-base font-bold text-foreground">No Visual Lessons Match Your Criteria</h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Try refining your search keyword or switch back to the "All Modules" tab.
            </p>
            <button
              onClick={() => {
                setActiveCategory('ALL');
                setSearchQuery('');
              }}
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredLessons.map((lesson) => {
              const stepsCount = lesson.manifest.simulation?.steps.length ?? 0;
              const hotspotsCount = lesson.manifest.hotspots?.length ?? 0;
              const questionsCount = lesson.practiceQuestions.length ?? 0;

              return (
                <div
                  key={lesson.lessonId}
                  className="group bg-card border border-border rounded-3xl overflow-hidden hover:border-primary/40 hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
                >
                  {/* Card Visual Header / Thumbnail */}
                  <div className="relative aspect-[16/10] bg-slate-950 overflow-hidden">
                    {/* Thumbnail Image */}
                    <img
                      src={lesson.manifest.thumbnailUrl || lesson.manifest.fallbackUrl || '/art/heart.png'}
                      alt={lesson.title}
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />

                    {/* Top Badges */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur border border-slate-700/60 text-[10px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-emerald-400" />
                        <span>3D Interactive</span>
                      </span>

                      <span className="px-2 py-0.5 rounded-full bg-slate-900/80 backdrop-blur border border-slate-700/60 text-[10px] font-mono text-slate-300">
                        Rev #{lesson.revisionNumber}
                      </span>
                    </div>

                    {/* Bottom Metadata inside thumbnail */}
                    <div className="absolute bottom-3 left-3 right-3">
                      <p className="text-[11px] font-medium text-emerald-300 uppercase tracking-wider">
                        {lesson.chapter}
                      </p>
                      <h3 className="text-base font-bold text-white leading-snug line-clamp-2 mt-0.5">
                        {lesson.title}
                      </h3>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    {/* High-Yield Objectives */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                        High-Yield CEE Objectives
                      </p>
                      <ul className="space-y-1">
                        {lesson.objectives.slice(0, 2).map((obj, i) => (
                          <li key={i} className="text-xs text-muted-foreground flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span className="line-clamp-2">{obj}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Interactive Spec Chips */}
                    <div className="grid grid-cols-3 gap-2 py-2 border-y border-border/60 text-center">
                      <div className="p-1.5 rounded-xl bg-muted/40">
                        <div className="text-xs font-mono font-bold text-foreground">
                          {stepsCount}
                        </div>
                        <div className="text-[10px] text-muted-foreground">Stages</div>
                      </div>
                      <div className="p-1.5 rounded-xl bg-muted/40">
                        <div className="text-xs font-mono font-bold text-foreground">
                          {hotspotsCount}
                        </div>
                        <div className="text-[10px] text-muted-foreground">Hotspots</div>
                      </div>
                      <div className="p-1.5 rounded-xl bg-muted/40">
                        <div className="text-xs font-mono font-bold text-foreground">
                          {questionsCount}
                        </div>
                        <div className="text-[10px] text-muted-foreground">MCQs</div>
                      </div>
                    </div>

                    {/* Action Button */}
                    <Link
                      href={`/learn/visual/${lesson.slug}`}
                      className="w-full py-2.5 px-4 rounded-2xl bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center gap-2 group-hover:bg-primary/95 transition shadow-sm hover:shadow"
                    >
                      <span>Launch 3D Simulator</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pedagogical Safety & Quality Commitment Banner */}
        <div className="rounded-3xl bg-card border border-border p-6 md:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-500 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                Samyak CEE Visual Intelligence Quality Standards
              </h2>
              <p className="text-xs text-muted-foreground">
                Built strictly to Nepal Medical Education Commission (MEC) entrance requirements.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
            <div className="p-4 rounded-2xl bg-muted/30 border border-border/60 space-y-1.5">
              <div className="font-bold text-foreground flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                <span>60 FPS Dynamic WebGL & 2D</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Powered by Three.js OrbitControls, responsive layer slicing, and fluid drift dynamics for smooth interaction on any device.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-muted/30 border border-border/60 space-y-1.5">
              <div className="font-bold text-foreground flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-indigo-500" />
                <span>100% Accessible Fallback</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                High-contrast diagrams, full screen-reader descriptions, and reduced-motion modes ensure zero student is left behind.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-muted/30 border border-border/60 space-y-1.5">
              <div className="font-bold text-foreground flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" />
                <span>Idempotent Telemetry</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Every landmark inspection and formative MCQ is tracked idempotently to update your topic mastery percentage in real time.
              </p>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
