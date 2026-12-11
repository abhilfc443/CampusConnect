import { SubjectArt } from '@/components/SubjectArt';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BookOpen, CalendarDays, Eye, EyeOff, Lock, Mail, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Badge, Button, Card, Input, Label } from '@/components/ui/primitives';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { showDemoAccounts } from '@/lib/utils';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  { role: 'Student', email: 'aarav.sharma@campusconnect.edu', pass: 'Student@123', name: 'Aarav Sharma (CSE)' },
  { role: 'Faculty', email: 'priya.menon@campusconnect.edu', pass: 'Faculty@123', name: 'Dr. Priya Menon' },
  { role: 'Admin', email: 'vikram.rao@campusconnect.edu', pass: 'Admin@123', name: 'Vikram Rao' },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      toast({ title: `Welcome back, ${user.fullName}`, variant: 'success' });
      navigate('/dashboard');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to sign in';
      setServerError(msg);
    }
  };

  const fillDemo = (email: string, pass: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', pass, { shouldValidate: true });
    setServerError(null);
  };

  return (
    <main className="mx-auto grid min-h-screen max-w-[1400px] items-center gap-8 px-4 py-8 sm:px-8 lg:grid-cols-2 lg:py-12">
      <aside className="workspace-hero hidden min-h-[36rem] flex-col justify-center gap-5 p-12 lg:flex">
        <p className="workspace-label text-violet-200">CampusConnect</p>
        <p className="max-w-md text-5xl font-semibold leading-[1.06] tracking-[-0.06em]">Campus work, all in one place.</p>
        <ul className="mt-4 space-y-4 text-sm text-violet-100">
          <li className="flex items-center gap-3"><BookOpen size={18} /> Coursework and teaching</li>
          <li className="flex items-center gap-3"><CalendarDays size={18} /> Announcements and events</li>
          <li className="flex items-center gap-3"><ShieldCheck size={18} /> Campus operations and support</li>
        </ul>
        <SubjectArt image="systems" className="mt-2 max-h-48 rounded-xl border border-blue-300/30" eager />
      </aside>
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex justify-end">
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </Button>
        </div>
        <div className="flex flex-col items-center text-center">
          <Link to="/" className="mb-4">
            <Logo />
          </Link>
          <h1 className="page-heading">Sign in to CampusConnect</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Access your Student, Faculty, or Administrator portal
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {serverError && (
              <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                {serverError}
              </div>
            )}

            <div>
              <Label htmlFor="email">Campus Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  type="email"
                  autoComplete="email"
                  placeholder="name@campusconnect.edu"
                  className="pl-9"
                  {...register('email')}
                />
              </div>
              {errors.email && <p id="email-error" className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label htmlFor="password" className="mb-0">Password</Label>
                <Link to="/forgot-password" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="pl-9 pr-10"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground p-0.5"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p id="password-error" className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <div className="mt-4 pt-4 border-t text-center text-xs text-muted-foreground">
            Have an invitation token?{' '}
            <Link to="/activate-account" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              Activate account
            </Link>
          </div>
        </Card>

        {showDemoAccounts && <Card className="p-4 bg-muted/40">
          <div className="flex items-center justify-between mb-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Development / Demo Accounts (Fictional Data)
            </span>
            <Badge variant="neutral">Click to fill</Badge>
          </div>
          <div className="space-y-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => fillDemo(acc.email, acc.pass)}
                className="w-full flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-left text-xs hover:border-indigo-400 transition-colors"
              >
                <div>
                  <span className="font-semibold text-foreground">{acc.role}:</span>{' '}
                  <span className="text-muted-foreground">{acc.name}</span>
                  <div className="text-[11px] text-muted-foreground">{acc.email}</div>
                </div>
                <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">Use</span>
              </button>
            ))}
          </div>
        </Card>}
      </div>
    </main>
  );
};
