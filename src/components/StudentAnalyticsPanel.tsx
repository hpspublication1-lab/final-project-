'use client';

import React from 'react';
import {
  TrendingUp, Clock, PlayCircle, CheckCircle2, Award, Flame,
  Target, AlertTriangle, ShieldCheck, Trophy, Sparkles, BarChart2
} from 'lucide-react';

interface StudentAnalyticsProps {
  displayName?: string;
  totalStudyHours?: number;
  videosCompleted?: number;
  totalVideos?: number;
  questionsSolved?: number;
  testScoreAvg?: number;
  weakChapters?: string[];
  improvementPct?: number;
  streakDays?: number;
  accuracyPct?: number;
  rankTitle?: string;
  predictedReadinessPct?: number;
}

export default function StudentAnalyticsPanel({
  displayName = 'Student',
  totalStudyHours,
  videosCompleted,
  totalVideos,
  questionsSolved,
  testScoreAvg,
  weakChapters = [],
  improvementPct,
  streakDays,
  accuracyPct,
  rankTitle,
  predictedReadinessPct,
}: StudentAnalyticsProps) {
  // Every figure is the student's own; anything not measured shows a dash
  // (these used to default to invented numbers such as "Rank #42 in Nepal").
  const has = (v: number | undefined | null): v is number => typeof v === 'number' && Number.isFinite(v);
  const dash = '—';
  return (
    <div className="card-luxury p-6 sm:p-7 shadow-luxury space-y-6 relative overflow-hidden">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/80">
        <div className="space-y-1">
          <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 font-mono">
            LEARNING INTELLIGENCE &amp; METRICS
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-foreground flex items-center gap-2">
            <BarChart2 size={22} className="text-primary" />
            Performance &amp; Accuracy Diagnostic
          </h2>
        </div>

        {/* Predicted Readiness Gauge */}
        {has(predictedReadinessPct) && (
          <div className="px-5 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center shrink-0">
            <span className="text-[9px] font-black uppercase text-emerald-600 block font-mono">PREDICTED READINESS</span>
            <span className="text-2xl font-black text-emerald-600 font-mono">🚀 {predictedReadinessPct}%</span>
          </div>
        )}
      </div>

      {/* 10 Core Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
        
        {/* 1. Total Study Hours */}
        <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-1">
          <span className="text-[9px] font-bold uppercase text-muted-foreground block font-sans">1. STUDY HOURS</span>
          <div className="text-xl font-black text-foreground flex items-center gap-1.5">
            <Clock size={16} className="text-emerald-600" />
            {has(totalStudyHours) ? `${totalStudyHours}h` : dash}
          </div>
          <span className="text-[9px] text-emerald-600 font-semibold font-sans">Active Learning</span>
        </div>

        {/* 2. Videos Completed */}
        <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-1">
          <span className="text-[9px] font-bold uppercase text-muted-foreground block font-sans">2. VIDEOS DONE</span>
          <div className="text-xl font-black text-foreground flex items-center gap-1.5">
            <PlayCircle size={16} className="text-blue-600" />
            {has(videosCompleted) && has(totalVideos) ? `${videosCompleted}/${totalVideos}` : dash}
          </div>
          <span className="text-[9px] text-muted-foreground font-semibold font-sans">
            {has(videosCompleted) && has(totalVideos) && totalVideos > 0 ? `${Math.round((videosCompleted / totalVideos) * 100)}% Completed` : 'Not tracked yet'}
          </span>
        </div>

        {/* 3. Questions Solved */}
        <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-1">
          <span className="text-[9px] font-bold uppercase text-muted-foreground block font-sans">3. QUESTIONS</span>
          <div className="text-xl font-black text-foreground flex items-center gap-1.5">
            <CheckCircle2 size={16} className="text-emerald-600" />
            {has(questionsSolved) ? questionsSolved : dash}
          </div>
          <span className="text-[9px] text-emerald-600 font-semibold font-sans">MCQs this week</span>
        </div>

        {/* 4. Test Scores */}
        <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-1">
          <span className="text-[9px] font-bold uppercase text-muted-foreground block font-sans">4. LATEST TEST</span>
          <div className="text-xl font-black text-foreground flex items-center gap-1.5">
            <Award size={16} className="text-purple-600" />
            {has(testScoreAvg) ? `${testScoreAvg}%` : dash}
          </div>
          <span className="text-[9px] text-purple-600 font-semibold font-sans">Mock Score</span>
        </div>

        {/* 5. Improvement % */}
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
          <span className="text-[9px] font-bold uppercase text-emerald-600 block font-sans">5. IMPROVEMENT</span>
          <div className="text-xl font-black text-emerald-600 flex items-center gap-1.5">
            <TrendingUp size={16} />
            {has(improvementPct) ? `${improvementPct >= 0 ? '+' : ''}${improvementPct}%` : dash}
          </div>
          <span className="text-[9px] text-emerald-600 font-semibold font-sans">This Month</span>
        </div>

        {/* 6. Streak */}
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-1">
          <span className="text-[9px] font-bold uppercase text-amber-600 block font-sans">6. ACTIVE STREAK</span>
          <div className="text-xl font-black text-amber-600 flex items-center gap-1.5">
            <Flame size={16} />
            {has(streakDays) ? `${streakDays} ${streakDays === 1 ? 'Day' : 'Days'}` : dash}
          </div>
          <span className="text-[9px] text-amber-600 font-semibold font-sans">Daily Active</span>
        </div>

        {/* 7. Accuracy */}
        <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-1">
          <span className="text-[9px] font-bold uppercase text-muted-foreground block font-sans">7. ACCURACY</span>
          <div className="text-xl font-black text-foreground flex items-center gap-1.5">
            <Target size={16} className="text-emerald-600" />
            {has(accuracyPct) ? `${accuracyPct}%` : dash}
          </div>
          <span className="text-[9px] text-emerald-600 font-semibold font-sans">Correct Answers</span>
        </div>

        {/* 8. Rank */}
        <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-1 col-span-2">
          <span className="text-[9px] font-bold uppercase text-indigo-600 block font-sans">8. NEPAL ELO RANK</span>
          <div className="text-base font-black text-indigo-600 flex items-center gap-1.5">
            <Trophy size={16} />
            {rankTitle || 'Not ranked yet'}
          </div>
        </div>

      </div>

      {/* 9. Weak Chapters & Recovery Breakdown */}
      <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/20 space-y-3 font-sans">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase text-red-600 tracking-wider flex items-center gap-1.5 font-mono">
            <AlertTriangle size={14} /> 9. DETECTED WEAK CHAPTERS
          </span>
          <span className="text-[10px] text-red-600 font-bold font-mono">High Priority</span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          {weakChapters.length === 0 && (
            <p className="text-muted-foreground sm:col-span-3">None detected yet. Weak chapters appear after you practise.</p>
          )}
          {weakChapters.map((chap, i) => (
            <div key={i} className="p-3 rounded-xl bg-card border border-red-500/20 flex items-center justify-between font-bold text-foreground">
              <span>{chap}</span>
              <span className="text-red-500 text-[10px] font-mono font-black">RECOVER</span>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}
