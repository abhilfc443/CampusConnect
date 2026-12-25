import { useState } from 'react';
import { ArrowDown, ArrowRight, BarChart3, BookOpen, CalendarDays, GraduationCap, Megaphone, MessagesSquare, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SubjectArt } from '@/components/SubjectArt';
import { Logo } from '@/components/Logo';
import { ActionLink, Button } from '@/components/ui/primitives';
import { PalettePicker, useTheme } from '@/context/ThemeContext';
import { showDemoAccounts } from '@/lib/utils';

const portals = [
  { name: 'Student', image: 'student.webp', icon: GraduationCap, description: 'See your classes, attendance, deadlines, and campus notices in one workspace.' },
  { name: 'Faculty', image: 'faculty.webp', icon: BookOpen, description: 'Review course activity, record attendance, and work through submissions.' },
  { name: 'Administrator', image: 'administrator.webp', icon: ShieldCheck, description: 'Track campus operations, manage users, and review engagement and grievance trends.' },
];

const features = [
  { icon: BookOpen, title: 'Academics', tone: 'blue', art: 'systems', text: 'Coordinate classes, attendance, submissions, grades, and shared course resources.' },
  { icon: Megaphone, title: 'Announcements', tone: 'amber', text: 'Publish notices to the students, faculty, departments, or semesters they concern.' },
  { icon: CalendarDays, title: 'Events', tone: 'highlight', art: 'campus-event', text: 'Approve events, manage limited seats and waitlists, and validate single-use QR passes.' },
  { icon: MessagesSquare, title: 'Collaboration', tone: 'teal', text: 'Talk in course and department channels, share files, and continue in direct messages.' },
  { icon: ShieldCheck, title: 'Grievance desk', tone: 'pink', text: 'Route private reports to the right team and follow their progress through resolution.' },
  { icon: Sparkles, title: 'CampusAI', tone: 'violet', art: 'intelligence', text: 'Ask about campus policies and services and follow citations to permitted source material.' },
];

const faqs = [
  ['Who can access each workspace?', 'The API checks both the user’s role and access to the requested record. Instructors and campus teams see the actions and data relevant to their work.'],
  ['How does event registration work?', 'PostgreSQL transactions enforce event capacity. When an eligible spot opens, the next participant on the waitlist can be promoted.'],
  ['Does CampusAI need a Gemini key?', 'Gemini adds generated answers. Without it, CampusAI returns relevant excerpts from campus sources the signed-in user is allowed to see.'],
];

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [active, setActive] = useState(0);
  const portal = portals[active];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#landing-main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3">Skip to content</a>
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-16 max-w-[1320px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-8">
          <Link to="/"><Logo className="max-[420px]:gap-1.5 max-[420px]:[&_svg]:size-6 max-[420px]:[&_span]:text-xs" /></Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex" aria-label="Main navigation">
            <a className="hover:text-primary" href="#product">Workspaces</a>
            <a className="hover:text-primary" href="#features">Features</a>
            <a className="hover:text-primary" href="#architecture">Architecture</a>
            <a className="hover:text-primary" href="#faq">FAQ</a>
          </nav>
          <div className="flex items-center gap-1.5 max-[420px]:gap-0">
            <details className="relative md:hidden">
              <summary className="cursor-pointer rounded-lg px-2 py-2 text-xs font-bold text-muted-foreground hover:text-primary">Menu</summary>
              <nav aria-label="Mobile navigation" className="absolute right-0 top-full z-30 mt-2 grid min-w-36 gap-1 rounded-xl border bg-card p-2 text-xs font-semibold shadow-lg">
                <a className="rounded-md p-2 hover:bg-muted" href="#product">Workspaces</a>
                <a className="rounded-md p-2 hover:bg-muted" href="#features">Features</a>
                <a className="rounded-md p-2 hover:bg-muted" href="#architecture">Architecture</a>
                <a className="rounded-md p-2 hover:bg-muted" href="#faq">FAQ</a>
              </nav>
            </details>
            <PalettePicker />
            <Button variant="ghost" size="icon" className="max-[420px]:size-8" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
            <ActionLink to="/login" variant="outline" size="sm" className="max-[420px]:px-2">Sign in</ActionLink>
          </div>
        </div>
      </header>
      <main id="landing-main">
        <section className="mx-auto max-w-[1320px] px-4 pt-10 sm:px-8 sm:pt-16">
          <div className="landing-hero grid items-center gap-8 px-5 py-9 sm:px-9 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14 lg:px-12 lg:py-12">
            <div className="space-y-5">
              <p className="workspace-label mocha-hero-eyebrow">Campus management and collaboration</p>
              <h1 className="max-w-xl text-4xl font-extrabold leading-[1.04] tracking-[-0.065em] sm:text-5xl xl:text-[4rem]">
                One intelligent workspace for campus life.
              </h1>
              <p className="max-w-md text-sm leading-relaxed mocha-hero-secondary sm:text-base">
                Connect the work students, faculty, and administrators do every day, from coursework and events to campus services and support.
              </p>
              <div className="flex flex-wrap gap-3">
                <ActionLink to="/login" size="lg" className="workspace-hero-action">
                  {showDemoAccounts ? 'Explore the demo' : 'Open your workspace'} <ArrowRight size={17} />
                </ActionLink>
                <a href="#features" className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-white hover:bg-white/10">See features <ArrowDown size={15} /></a>
              </div>
            </div>
            <div id="product" className="landing-preview min-w-0 scroll-mt-6 p-2.5 sm:p-3">
              <div role="group" aria-label="Workspace preview" className="mb-2.5 flex flex-wrap gap-1">
                {portals.map(({ name, icon: Icon }, index) => (
                  <button key={name} type="button" aria-pressed={index === active} onClick={() => setActive(index)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold mocha-hero-secondary hover:bg-white/10 aria-pressed:bg-[var(--mocha-end)] aria-pressed:text-[color:var(--mocha-ink)] sm:px-3">
                    <Icon size={15} />{name}
                  </button>
                ))}
              </div>
              <img key={portal.image} className="aspect-[3/2] w-full rounded-lg border border-white/15 bg-card object-cover object-top" src={'/product/' + portal.image}
                width="1440" height="960" alt={'CampusConnect ' + portal.name.toLowerCase() + ' workspace with fictional demo data'} />
              <p aria-live="polite" className="px-1 pb-1 pt-3 text-xs leading-relaxed mocha-hero-secondary">{portal.description}</p>
            </div>
          </div>
        </section>
        <section id="features" className="mx-auto max-w-[1320px] scroll-mt-8 px-4 py-14 sm:px-8 sm:py-20">
          <h2 className="page-heading">Run campus work in one place</h2>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text, art, tone }) => (
              <article key={title} className={'product-card landing-feature data-' + tone}>
                {art && <SubjectArt image={art} className="landing-feature-art" />}
                <div className="landing-feature-icon"><Icon size={20} /></div>
                <h3 className="mt-4 text-lg font-extrabold tracking-tight">{title}</h3>
                <p className="mt-1.5 max-w-[32ch] text-sm leading-relaxed text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="architecture" className="border-y bg-card px-4 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto grid max-w-[1256px] items-start gap-6 lg:grid-cols-2">
            <div>
              <BarChart3 className="mb-3 text-primary" size={24} />
              <h2 className="page-heading">Architecture</h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">A role-aware React client, an Express API, and a PostgreSQL source of truth. Reporting uses stored records, and Socket.IO carries live messages and notification updates.</p>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              {[['Interface', 'React · TypeScript · Tailwind'], ['API', 'Express · Zod'], ['Persistence', 'PostgreSQL · Prisma'], ['Real time', 'Socket.IO']].map(([label, value]) => (
                <div key={label} className="rounded-xl border bg-background p-4"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>
              ))}
            </dl>
          </div>
        </section>
        <section id="faq" className="mx-auto grid max-w-[1320px] gap-6 px-4 py-14 sm:px-8 lg:grid-cols-[1fr_1.5fr]">
          <h2 className="page-heading">Frequently asked questions</h2>
          <div className="divide-y rounded-xl border bg-card px-5">
            {faqs.map(([question, answer]) => <details key={question} className="py-4"><summary className="cursor-pointer text-sm font-semibold">{question}</summary><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{answer}</p></details>)}
          </div>
        </section>
      </main>
      <footer className="border-t bg-card px-4 py-6 sm:px-8">
        <div className="mx-auto flex max-w-[1256px] flex-wrap items-center justify-between gap-4">
          <Link to="/" aria-label="CampusConnect home"><Logo compact /></Link>
          <nav className="flex flex-wrap items-center gap-5 text-sm text-muted-foreground" aria-label="Footer">
            <a href="#product" className="hover:text-primary">Workspaces</a>
            <a href="#faq" className="hover:text-primary">FAQ</a>
            <Link to="/login" className="font-semibold text-primary">Sign in</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
