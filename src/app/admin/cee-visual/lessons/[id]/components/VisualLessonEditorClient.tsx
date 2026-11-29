'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Sparkles, Save, GitBranch, Send, ExternalLink,
  CheckCircle2, Clock, AlertTriangle, ShieldCheck, Plus, Trash2,
  Layers, HelpCircle, FileText, MoveRight, Eye
} from 'lucide-react';
import { toast } from 'sonner';

interface HotspotItem {
  id: string;
  label: string;
  explanation: string;
}

interface SimulationStepItem {
  label: string;
  note: string;
  drift: string;
}

interface QuestionChoice {
  id: string;
  text: string;
}

interface PracticeQuestionItem {
  id: string;
  prompt: string;
  choices: QuestionChoice[];
  correctAnswer: string;
  explanation: string;
  linkedHotspotId?: string;
}

interface LessonDetailData {
  id: string;
  title: string;
  slug: string;
  subject: string;
  chapter: string;
  topic: string;
  objectives: string[];
  manifest?: {
    kind: string;
    title: string;
    sourceUrl: string;
    fallbackUrl: string;
    thumbnailUrl: string;
    simulation?: {
      engine: string;
      steps: SimulationStepItem[];
    };
    hotspots?: HotspotItem[];
  };
  practiceQuestions?: PracticeQuestionItem[];
  currentRevisionNumber: number;
  status: 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'PUBLISHED' | 'SUPERSEDED' | 'ARCHIVED';
  publicationId?: string;
  publishedAt?: string;
  revisions?: Array<{
    id: string;
    revisionNumber: number;
    status: string;
    createdAt: string;
  }>;
}

export default function VisualLessonEditorClient({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const [lesson, setLesson] = useState<LessonDetailData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'METADATA' | 'SIMULATION' | 'HOTSPOTS' | 'QUESTIONS'>('METADATA');

  // Form State
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [subject, setSubject] = useState('Biology — Zoology');
  const [chapter, setChapter] = useState('Human Physiology');
  const [topic, setTopic] = useState('');
  const [objectives, setObjectives] = useState<string[]>([]);
  const [newObjective, setNewObjective] = useState('');

  // Simulation steps
  const [steps, setSteps] = useState<SimulationStepItem[]>([]);
  // Hotspots
  const [hotspots, setHotspots] = useState<HotspotItem[]>([]);
  // Practice Questions
  const [questions, setQuestions] = useState<PracticeQuestionItem[]>([]);

  const fetchLesson = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/cee/admin/lessons/${lessonId}`);
      const json = await res.json();
      if (res.ok && json.data) {
        const d: LessonDetailData = json.data;
        setLesson(d);
        setTitle(d.title || '');
        setSlug(d.slug || '');
        setSubject(d.subject || 'Biology — Zoology');
        setChapter(d.chapter || 'Human Physiology');
        setTopic(d.topic || '');
        setObjectives(d.objectives || []);
        setSteps(d.manifest?.simulation?.steps || []);
        setHotspots(d.manifest?.hotspots || []);
        setQuestions(d.practiceQuestions || []);
      } else {
        toast.error(json.error?.message || 'Failed to load visual lesson details');
      }
    } catch {
      toast.error('Network error loading lesson details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLesson();
  }, [lessonId]);

  const handleSaveDraft = async () => {
    setIsSaving(true);
    try {
      const updatedManifest = {
        ...(lesson?.manifest || {}),
        simulation: {
          engine: lesson?.manifest?.simulation?.engine || 'stage_drift',
          steps,
        },
        hotspots,
      };

      const res = await fetch(`/api/cee/admin/lessons/${lessonId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          subject,
          chapter,
          topic,
          objectives,
          manifest: updatedManifest,
          practiceQuestions: questions,
        }),
      });

      const json = await res.json();
      if (res.ok) {
        toast.success('Visual lesson draft saved successfully!');
        fetchLesson();
      } else if (res.status === 409) {
        toast.error(
          json.error?.message || 'Published revisions are immutable. Please branch a new revision.'
        );
      } else {
        toast.error(json.error?.message || 'Failed to save lesson draft.');
      }
    } catch {
      toast.error('Network error while saving draft.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBranchRevision = async () => {
    try {
      const res = await fetch(`/api/cee/admin/lessons/${lessonId}/revisions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const json = await res.json();
      if (res.ok && json.data) {
        toast.success(`Branched new Revision ${json.data.revisionNumber} (DRAFT)!`);
        fetchLesson();
      } else {
        toast.error(json.error?.message || 'Failed to branch revision.');
      }
    } catch {
      toast.error('Network error while branching revision.');
    }
  };

  const handleSubmitForReview = async () => {
    if (!lesson) return;
    try {
      const revId = `rev_${lesson.id}_v${lesson.currentRevisionNumber}`;
      const res = await fetch(`/api/cee/admin/lesson-revisions/${revId}/submit`, {
        method: 'POST',
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(
          `Submitted '${lesson.title}' Revision ${lesson.currentRevisionNumber} to Academic Review Queue!`
        );
        fetchLesson();
      } else {
        toast.error(json.error?.message || 'Failed to submit for review.');
      }
    } catch {
      toast.error('Network error submitting revision.');
    }
  };

  const handleAddObjective = () => {
    if (!newObjective.trim()) return;
    setObjectives([...objectives, newObjective.trim()]);
    setNewObjective('');
  };

  const handleRemoveObjective = (index: number) => {
    setObjectives(objectives.filter((_, i) => i !== index));
  };

  const handleAddStep = () => {
    setSteps([
      ...steps,
      {
        label: `Step ${steps.length + 1}`,
        note: 'Describe physiological state or transition mechanics...',
        drift: 'along',
      },
    ]);
  };

  const handleRemoveStep = (index: number) => {
    setSteps(steps.filter((_, i) => i !== index));
  };

  const handleAddHotspot = () => {
    const id = `hp_${Date.now().toString(36)}`;
    setHotspots([
      ...hotspots,
      { id, label: 'New Anatomical Landmark', explanation: 'Detailed physiological function...' },
    ]);
  };

  const handleRemoveHotspot = (index: number) => {
    setHotspots(hotspots.filter((_, i) => i !== index));
  };

  const handleAddQuestion = () => {
    const id = `q_${Date.now().toString(36)}`;
    setQuestions([
      ...questions,
      {
        id,
        prompt: 'Enter high-yield CEE multiple choice question prompt...',
        choices: [
          { id: 'a', text: 'Correct Answer Choice' },
          { id: 'b', text: 'Plausible Distractor B' },
          { id: 'c', text: 'Plausible Distractor C' },
          { id: 'd', text: 'Plausible Distractor D' },
        ],
        correctAnswer: 'a',
        explanation: 'Step-by-step conceptual logic and scientific rationale...',
      },
    ]);
  };

  const handleRemoveQuestion = (index: number) => {
    setQuestions(questions.filter((_, i) => i !== index));
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-slate-400 font-mono">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
          Loading CEE Visual Lesson Editor...
        </div>
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 p-8">
        <div className="max-w-2xl mx-auto text-center space-y-4 pt-16">
          <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
          <h2 className="text-xl font-bold">Lesson Not Found</h2>
          <p className="text-sm text-slate-400">Could not find visual lesson with ID &apos;{lessonId}&apos;.</p>
          <Link
            href="/admin/cee-visual/lessons"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 text-xs font-semibold hover:bg-slate-700"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Lesson Studio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Top Header & Breadcrumbs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
              <Link href="/admin" className="hover:underline text-slate-400">Admin</Link>
              <span>/</span>
              <Link href="/admin/cee-visual/lessons" className="hover:underline text-slate-400">Lessons</Link>
              <span>/</span>
              <span className="text-emerald-400 font-bold">{lesson.slug}</span>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
                <Sparkles className="w-7 h-7 text-emerald-400" />
                {lesson.title}
              </h1>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-900 border border-slate-700 text-slate-300">
                Rev {lesson.currentRevisionNumber}
              </span>
              {lesson.status === 'PUBLISHED' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Published Live
                </span>
              )}
              {lesson.status === 'IN_REVIEW' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                  <Clock className="w-3.5 h-3.5" /> In Academic Review
                </span>
              )}
              {lesson.status === 'DRAFT' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-800 text-slate-400 border border-slate-700">
                  Draft Revision
                </span>
              )}
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href={`/learn/visual/${lesson.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition"
              title="Preview in student visual player"
            >
              <Eye className="w-4 h-4 text-emerald-400" />
              Live Player Preview
              <ExternalLink className="w-3 h-3 text-slate-500" />
            </Link>

            {lesson.status === 'PUBLISHED' ? (
              <button
                type="button"
                onClick={handleBranchRevision}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition"
                title="Published lessons are immutable; branch a new draft revision to make edits"
              >
                <GitBranch className="w-4 h-4 text-emerald-400" />
                Branch Revision {lesson.currentRevisionNumber + 1}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleSubmitForReview}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-bold text-amber-300 transition"
                >
                  <Send className="w-4 h-4" />
                  Submit for Review
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-emerald-500/20"
                >
                  <Save className="w-4 h-4" />
                  {isSaving ? 'Saving...' : 'Save Draft'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Editor Navigation Tabs */}
        <div className="flex border-b border-slate-800 gap-2">
          <button
            onClick={() => setActiveTab('METADATA')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'METADATA'
                ? 'border-emerald-400 text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            Metadata &amp; Objectives
          </button>
          <button
            onClick={() => setActiveTab('SIMULATION')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'SIMULATION'
                ? 'border-emerald-400 text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            Simulation Stages ({steps.length})
          </button>
          <button
            onClick={() => setActiveTab('HOTSPOTS')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'HOTSPOTS'
                ? 'border-emerald-400 text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <MoveRight className="w-4 h-4" />
            Interactive Hotspots ({hotspots.length})
          </button>
          <button
            onClick={() => setActiveTab('QUESTIONS')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'QUESTIONS'
                ? 'border-emerald-400 text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            CEE Entrance MCQs ({questions.length})
          </button>
        </div>

        {/* Tab 1: Metadata & Objectives */}
        {activeTab === 'METADATA' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-6 rounded-2xl bg-slate-900/40 border border-slate-800">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Lesson Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={lesson.status === 'PUBLISHED'}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">URL Identifier (Slug)</label>
                <input
                  type="text"
                  value={slug}
                  disabled
                  className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800/80 rounded-xl text-xs text-slate-400 font-mono cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  disabled={lesson.status === 'PUBLISHED'}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Chapter &amp; Topic</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={chapter}
                    onChange={(e) => setChapter(e.target.value)}
                    disabled={lesson.status === 'PUBLISHED'}
                    placeholder="Chapter"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white"
                  />
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    disabled={lesson.status === 'PUBLISHED'}
                    placeholder="Topic"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white"
                  />
                </div>
              </div>
            </div>

            {/* Learning Objectives */}
            <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">CEE High-Yield Learning Objectives</h3>
                  <p className="text-xs text-slate-400">Core competencies tested in MEC medical entrance examination.</p>
                </div>
              </div>

              <div className="space-y-2">
                {objectives.map((obj, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-xs">
                    <span className="text-emerald-400 font-mono font-bold shrink-0">{idx + 1}.</span>
                    <span className="text-slate-200 flex-1">{obj}</span>
                    {lesson.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveObjective(idx)}
                        className="text-slate-500 hover:text-red-400 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {lesson.status !== 'PUBLISHED' && (
                <div className="flex gap-2 pt-2">
                  <input
                    type="text"
                    value={newObjective}
                    onChange={(e) => setNewObjective(e.target.value)}
                    placeholder="Add a new high-yield learning objective..."
                    className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddObjective();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddObjective}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Simulation Stages */}
        {activeTab === 'SIMULATION' && (
          <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Simulation Stages &amp; Timeline Steps</h3>
                <p className="text-xs text-slate-400">Step-by-step kinetic transitions rendered in the interactive viewer.</p>
              </div>
              {lesson.status !== 'PUBLISHED' && (
                <button
                  type="button"
                  onClick={handleAddStep}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Stage Step
                </button>
              )}
            </div>

            <div className="space-y-3">
              {steps.map((st, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-[10px] font-bold text-emerald-400">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={st.label}
                        disabled={lesson.status === 'PUBLISHED'}
                        onChange={(e) => {
                          const updated = [...steps];
                          updated[idx].label = e.target.value;
                          setSteps(updated);
                        }}
                        className="font-bold text-xs bg-transparent border-b border-slate-800 text-white focus:outline-none focus:border-emerald-500 px-1 py-0.5"
                      />
                    </div>
                    {lesson.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveStep(idx)}
                        className="text-slate-500 hover:text-red-400 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Pedagogical Explanatory Note</label>
                    <textarea
                      rows={2}
                      value={st.note}
                      disabled={lesson.status === 'PUBLISHED'}
                      onChange={(e) => {
                        const updated = [...steps];
                        updated[idx].note = e.target.value;
                        setSteps(updated);
                      }}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Interactive Hotspots */}
        {activeTab === 'HOTSPOTS' && (
          <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Anatomical Hotspots &amp; Landmarks</h3>
                <p className="text-xs text-slate-400">Interactive clickable pins highlighting critical morphological structures.</p>
              </div>
              {lesson.status !== 'PUBLISHED' && (
                <button
                  type="button"
                  onClick={handleAddHotspot}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Hotspot
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {hotspots.map((hp, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-emerald-400 font-bold bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                      ID: {hp.id}
                    </span>
                    {lesson.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveHotspot(idx)}
                        className="text-slate-500 hover:text-red-400 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Landmark Label</label>
                    <input
                      type="text"
                      value={hp.label}
                      disabled={lesson.status === 'PUBLISHED'}
                      onChange={(e) => {
                        const updated = [...hotspots];
                        updated[idx].label = e.target.value;
                        setHotspots(updated);
                      }}
                      className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Scientific Explanation</label>
                    <textarea
                      rows={3}
                      value={hp.explanation}
                      disabled={lesson.status === 'PUBLISHED'}
                      onChange={(e) => {
                        const updated = [...hotspots];
                        updated[idx].explanation = e.target.value;
                        setHotspots(updated);
                      }}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: CEE Entrance MCQs */}
        {activeTab === 'QUESTIONS' && (
          <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">CEE High-Yield Entrance Practice Questions</h3>
                <p className="text-xs text-slate-400">Integrated formative assessment MCQs linked directly to visual states.</p>
              </div>
              {lesson.status !== 'PUBLISHED' && (
                <button
                  type="button"
                  onClick={handleAddQuestion}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add CEE Question
                </button>
              )}
            </div>

            <div className="space-y-4">
              {questions.map((q, qIdx) => (
                <div key={qIdx} className="p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      Question #{qIdx + 1}
                    </span>
                    {lesson.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveQuestion(qIdx)}
                        className="text-slate-500 hover:text-red-400 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Question Prompt</label>
                    <textarea
                      rows={2}
                      value={q.prompt}
                      disabled={lesson.status === 'PUBLISHED'}
                      onChange={(e) => {
                        const updated = [...questions];
                        updated[qIdx].prompt = e.target.value;
                        setQuestions(updated);
                      }}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* 4 Choices */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.choices.map((ch, chIdx) => (
                      <div key={chIdx} className="flex items-center gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <input
                          type="radio"
                          name={`correct_${qIdx}`}
                          checked={q.correctAnswer === ch.id}
                          disabled={lesson.status === 'PUBLISHED'}
                          onChange={() => {
                            const updated = [...questions];
                            updated[qIdx].correctAnswer = ch.id;
                            setQuestions(updated);
                          }}
                          className="text-emerald-500"
                        />
                        <span className="text-xs font-bold text-emerald-400 uppercase font-mono">{ch.id}.</span>
                        <input
                          type="text"
                          value={ch.text}
                          disabled={lesson.status === 'PUBLISHED'}
                          onChange={(e) => {
                            const updated = [...questions];
                            updated[qIdx].choices[chIdx].text = e.target.value;
                            setQuestions(updated);
                          }}
                          className="flex-1 bg-transparent text-xs text-slate-200 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">High-Yield Explanation &amp; Rationale</label>
                    <textarea
                      rows={2}
                      value={q.explanation}
                      disabled={lesson.status === 'PUBLISHED'}
                      onChange={(e) => {
                        const updated = [...questions];
                        updated[qIdx].explanation = e.target.value;
                        setQuestions(updated);
                      }}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
