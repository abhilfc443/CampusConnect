import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  ChevronDown,
  MessageSquareWarning,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { useTheme } from '@/context/ThemeContext';
import { Moon, Sun } from 'lucide-react';
import { showDemoAccounts } from '@/lib/utils';

const FAQS = [
  {
    q: 'How are Student, Faculty, and Administrator permissions enforced?',
    a: 'Every API endpoint validates JWT credentials and enforces role-based and object-level authorization on the Express backend before querying or mutating PostgreSQL records.',
  },
  {
    q: 'How does CampusConnect prevent event overbooking?',
    a: 'Event registration runs inside a PostgreSQL transaction using row-level locking (SELECT ... FOR UPDATE) to ensure capacity limits, duplicate checks, and FIFO waitlist promotions remain race-free.',
  },
  {
    q: 'Does CampusConnect work if the Gemini AI API key is not configured?',
    a: 'Yes. CampusAI and complaint classification automatically degrade gracefully to deterministic keyword categorization and access-controlled grounded document retrieval.',
  },
  {
    q: 'Are the demo accounts connected to real student records?',
    a: 'No. All demo profiles, courses, complaints, and analytics are strictly fictional demonstration data seeded for evaluation.',
  },
];

export const LandingPage: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#roles" className="hover:text-foreground transition-colors">Portals</a>
            <a href="#how-it-works" className="hover:text-foreground transition-colors">Workflow</a>
            <a href="#faq" className="hover:text-foreground transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Link to="/login">
              <Button size="sm">Sign in</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-14 pb-16">
        <div className="max-w-3xl">
          <Badge variant="default" className="mb-4">Unified Digital Campus Ecosystem</Badge>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-foreground leading-[1.15]">
            One intelligent workspace for campus academics, operations, and collaboration.
          </h1>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl">
            CampusConnect replaces fragmented emails, spreadsheets, notice boards, and manual grievance tracking with a
            role-aware platform powered by PostgreSQL, real-time Socket.IO channels, and access-controlled CampusAI.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link to="/login">
              <Button size="lg" className="gap-2">
                {showDemoAccounts ? 'Launch Demo Workspace' : 'Open Campus Workspace'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <a href="#features">
              <Button variant="outline" size="lg">Explore Features</Button>
            </a>
          </div>
        </div>

        {/* Product Dashboard Preview */}
        <div className="mt-12 rounded-2xl border bg-card p-3 sm:p-5 shadow-xl">
          <div className="flex items-center justify-between border-b pb-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="ml-2 text-xs font-medium text-muted-foreground">CampusConnect workspace features</span>
            </div>
            <Badge variant="neutral">Role-Based Portals</Badge>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="p-4 bg-muted/40">
              <p className="text-xs font-medium text-muted-foreground">Attendance & Academics</p>
              <p className="mt-1 text-xl font-semibold">Subject-wise Tracking</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Real-time course rosters, timetables, assignment grading, and CSV attendance exports.
              </p>
            </Card>
            <Card className="p-4 bg-muted/40">
              <p className="text-xs font-medium text-muted-foreground">Grievance Resolution</p>
              <p className="mt-1 text-xl font-semibold">Tracked SLA Lifecycle</p>
              <p className="mt-2 text-xs text-muted-foreground">
                AI-suggested categorization, private ticket isolation, department routing, and audit timelines.
              </p>
            </Card>
            <Card className="p-4 bg-muted/40">
              <p className="text-xs font-medium text-muted-foreground">Events & Real-Time Chat</p>
              <p className="mt-1 text-xl font-semibold">QR Check-In & Channels</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Transactional capacity locking, FIFO waitlists, single-use QR passes, and WebSocket rooms.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* Feature Overview */}
      <section id="features" className="border-t bg-muted/30 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl font-bold tracking-tight">Built for real campus workflows</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Every module is backed by normalized PostgreSQL models, server-side validation, and strict access controls.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: BookOpen,
                title: 'Academic Management',
                desc: 'Course enrollments, weekly timetables, faculty attendance sessions, assignment submissions, and resource libraries.',
              },
              {
                icon: MessageSquareWarning,
                title: 'Intelligent Grievance Desk',
                desc: 'Ticket numbers, SLA deadlines, overdue alerts, privacy protection, and AI-assisted priority suggestions.',
              },
              {
                icon: CalendarCheck2,
                title: 'Events & QR Check-In',
                desc: 'Approval workflows, deadlock-safe registration transactions, automatic waitlist promotion, and single-use QR validation.',
              },
              {
                icon: MessagesSquare,
                title: 'Socket.IO Collaboration',
                desc: 'Authenticated direct messages, department forums, course channels, typing indicators, online presence, and file sharing.',
              },
              {
                icon: Sparkles,
                title: 'CampusAI Assistant',
                desc: 'Retrieval-augmented answers grounded in authorized campus handbooks, announcements, and events with source citations.',
              },
              {
                icon: ShieldCheck,
                title: 'Security & Auditability',
                desc: 'HttpOnly rotating refresh sessions, bcrypt password hashing, object-level authorization, and immutable audit logs.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <Card key={feat.title} className="p-5">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-semibold">{feat.title}</h3>
                  <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{feat.desc}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Role Benefits */}
      <section id="roles" className="py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight mb-8">Tailored portals for every campus role</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <Card className="p-6">
              <Badge variant="default">Students</Badge>
              <h3 className="mt-3 text-base font-semibold">Stay on top of classes & campus life</h3>
              <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
                <li>• Track subject-wise attendance and weekly timetable</li>
                <li>• Submit assignments and download course materials</li>
                <li>• Register for events with instant QR passes</li>
                <li>• File private complaints and ask CampusAI policies</li>
              </ul>
            </Card>
            <Card className="p-6">
              <Badge variant="success">Faculty</Badge>
              <h3 className="mt-3 text-base font-semibold">Streamline teaching & student engagement</h3>
              <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
                <li>• Record attendance sessions and export CSV reports</li>
                <li>• Publish assignments, review work, and grade submissions</li>
                <li>• Share course resources and department announcements</li>
                <li>• Validate event check-ins and monitor course analytics</li>
              </ul>
            </Card>
            <Card className="p-6">
              <Badge variant="warning">Administrators</Badge>
              <h3 className="mt-3 text-base font-semibold">Govern campus operations with clarity</h3>
              <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
                <li>• Manage users, invitations, departments, and courses</li>
                <li>• Approve events and assign grievance tickets to staff</li>
                <li>• Curate CampusAI knowledge-base documents by role</li>
                <li>• Inspect real-time analytics, SLA trends, and audit logs</li>
              </ul>
            </Card>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t bg-muted/30 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight mb-8">How CampusConnect works</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { step: '01', title: 'Invite & Authenticate', desc: 'Administrators provision accounts via secure activation tokens; users sign in with rotating HttpOnly sessions.' },
              { step: '02', title: 'Collaborate in Real Time', desc: 'Students and faculty manage coursework, events, complaints, and Socket.IO discussions from one workspace.' },
              { step: '03', title: 'Analyze & Assist', desc: 'CampusAI retrieves authorized guidance while live PostgreSQL dashboards surface attendance and SLA trends.' },
            ].map((s) => (
              <div key={s.step} className="rounded-xl border bg-card p-5">
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">STEP {s.step}</span>
                <h3 className="mt-2 text-sm font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight mb-6">Frequently asked questions</h2>
          <div className="divide-y rounded-xl border bg-card">
            {(showDemoAccounts ? FAQS : FAQS.slice(0, -1)).map((item, idx) => (
              <div key={item.q} className="p-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="flex w-full items-center justify-between text-left text-sm font-medium"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === idx && (
                  <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{item.a}</p>
                )}
              </div>
            ))}
          </div>

          {showDemoAccounts && <div className="mt-10 rounded-xl border bg-indigo-50/60 dark:bg-indigo-950/30 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Explore Demo Environment
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Sign in with clearly labeled fictional Student, Faculty, or Administrator demo accounts.
              </p>
            </div>
            <Link to="/login">
              <Button>Open Demo Login</Button>
            </Link>
          </div>}
        </div>
      </section>

      <footer className="border-t py-8 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-6xl px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <Logo compact />
          {showDemoAccounts && <p>Fictional demonstration environment</p>}
        </div>
      </footer>
    </div>
  );
};
