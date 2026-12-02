'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, BarChart2, FileBarChart, Users, UserCheck, Layers, Phone, CalendarCheck,
  ShoppingCart, Receipt, TicketPercent, KeyRound, Library, BookOpen, ListTree, PlayCircle, HelpCircle,
  ClipboardList, FileText, Copy, Upload, Map, FileInput, Box, CheckCircle2, Image, BookMarked, UserCog,
  GraduationCap, Radio, MessageSquare, Bot, Megaphone, Bell, Swords, Trophy, Settings, Shield, ScrollText,
  Cpu, LogOut, Menu, X,
} from 'lucide-react';
import AppLogo from '@/components/ui/AppLogo';
import { createClient } from '@/lib/supabase/client';
import { activeAdminHref, adminNavFor, type AdminNavIcon } from '@/lib/admin/adminNav';
import type { AdminArea } from '@/lib/admin/adminAccess';

const ICONS: Record<AdminNavIcon, React.ComponentType<{ size?: number; className?: string }>> = {
  overview: LayoutDashboard, analytics: BarChart2, reports: FileBarChart,
  users: Users, enrollments: UserCheck, batches: Layers, leads: Phone, prebookings: CalendarCheck,
  orders: ShoppingCart, billing: Receipt, coupons: TicketPercent, codes: KeyRound,
  courses: Library, subjects: BookOpen, chapters: ListTree, lessons: PlayCircle, questions: HelpCircle,
  exams: ClipboardList, resources: FileText, flashcards: Copy, uploads: Upload, curriculum: Map, importer: FileInput,
  visual: Box, reviews: CheckCircle2, assets: Image, syllabus: BookMarked, reviewers: UserCog,
  teachers: GraduationCap, live: Radio, doubts: MessageSquare, aiReview: Bot, announcements: Megaphone, notifications: Bell,
  arena: Swords, championship: Trophy,
  settings: Settings, roles: Shield, audit: ScrollText, automations: Cpu,
};

const AREA_LABEL: Record<AdminArea, string> = {
  full: 'Administrator',
  finance: 'Payments staff',
  support: 'Support staff',
  content: 'Content & teaching',
};

/**
 * The admin area's frame: one menu for every staff role, showing only the
 * pages that role may open (the same rules the middleware enforces).
 * Signed-out pages (/admin/login) and anyone without an admin area get the
 * page alone.
 */
export default function AdminShell({
  area,
  email,
  children,
}: {
  area: AdminArea | null;
  email: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/admin';
  const [open, setOpen] = useState(false);

  // Close the phone menu after navigating.
  useEffect(() => setOpen(false), [pathname]);

  if (!area || pathname === '/admin/login' || pathname.startsWith('/admin/login/')) return <>{children}</>;

  const groups = adminNavFor(area);
  const active = activeAdminHref(pathname);

  const signOut = async () => {
    try {
      await createClient().auth.signOut();
    } catch {}
    window.location.href = '/admin/login';
  };

  const menu = (
    <nav aria-label="Admin" className="flex flex-col h-full bg-card border-r border-border w-64">
      <div className="flex items-center gap-2.5 h-14 px-4 border-b border-border shrink-0">
        <AppLogo size={28} />
        <div className="leading-tight min-w-0">
          <p className="font-extrabold text-sm text-foreground">Samyak Admin</p>
          <p className="text-[11px] text-muted-foreground truncate">{AREA_LABEL[area]}</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="px-2.5 pb-1 text-[11px] font-semibold text-muted-foreground">{g.label}</p>
            <ul>
              {g.items.map((item) => {
                const Icon = ICONS[item.icon];
                const isActive = item.href === active;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
                        isActive
                          ? 'bg-secondary text-primary font-semibold'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                      }`}
                    >
                      <Icon size={16} className="shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-border p-2 shrink-0">
        {email && (
          <p className="px-2.5 py-1.5 text-xs font-semibold text-foreground truncate" title={email}>
            {email}
          </p>
        )}
        <button
          type="button"
          onClick={signOut}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium text-error hover:bg-error-light transition-colors"
        >
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="lg:flex min-h-screen bg-background">
      {/* Desktop: the menu stays in view while the page scrolls. */}
      <div className="hidden lg:block sticky top-0 h-screen shrink-0">{menu}</div>

      {/* Phones and tablets: a bar with a menu button. */}
      <div className="lg:hidden sticky top-0 z-40 flex items-center gap-3 h-12 px-3 bg-card border-b border-border">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open admin menu"
          aria-expanded={open}
          className="p-2 -ml-1 rounded-lg text-foreground hover:bg-muted"
        >
          <Menu size={18} />
        </button>
        <span className="text-sm font-bold text-foreground">Samyak Admin</span>
      </div>
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" aria-label="Close admin menu" className="fixed inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="relative z-10 h-full">
            {menu}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close admin menu"
              className="absolute top-3 right-3 p-1.5 rounded-lg text-muted-foreground hover:bg-muted"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
