import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '@/components/Logo';
import { Button, Card, Input, Label } from '@/components/ui/primitives';
import { useToast } from '@/context/ToastContext';
import { apiRequest, ApiError } from '@/lib/api';

export const ActivateAccountPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [token, setToken] = useState(params.get('token') || '');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest('/auth/activate', {
        method: 'POST',
        body: JSON.stringify({ token, password, ...(fullName.trim() ? { fullName: fullName.trim() } : {}) }),
      });
      toast({ title: 'Account activated! Please sign in.', variant: 'success' });
      navigate('/login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Activation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <Link to="/" className="mb-3"><Logo /></Link>
          <h1 className="page-heading">Activate Invited Account</h1>
          <p className="text-xs text-muted-foreground mt-1">Enter your invitation token and set a strong password.</p>
        </div>
        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
            <div>
              <Label htmlFor="invite-token">Invitation Token</Label>
              <Input id="invite-token" value={token} onChange={(e) => setToken(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="full-name">Full Name (optional override)</Label>
              <Input id="full-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="new-password">Password (8+ chars, upper, lower, number)</Label>
              <Input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Activating...' : 'Activate Account'}
            </Button>
          </form>
          <div className="mt-4 text-center text-xs">
            <Link to="/login" className="text-indigo-600 hover:underline">Back to Sign In</Link>
          </div>
        </Card>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ message: string; devResetToken?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; devResetToken?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setResult(res.data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to request a password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <Link to="/" className="mb-3"><Logo /></Link>
          <h1 className="page-heading">Reset Password</h1>
          <p className="text-xs text-muted-foreground mt-1">Use your campus email to request help accessing your account.</p>
        </div>
        <Card className="p-6 space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="reset-email">Campus Email</Label>
              <Input id="reset-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Processing...' : 'Request Reset Token'}
            </Button>
          </form>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {result && (
            <div className="rounded-lg border bg-muted/50 p-3 text-xs space-y-2">
              <p>{result.message}</p>
              {result.devResetToken && (
                <div className="space-y-1">
                  <p className="font-semibold">Development Reset Token:</p>
                  <code className="block break-all rounded bg-card p-2 border">{result.devResetToken}</code>
                  <Link
                    to={`/reset-password?token=${result.devResetToken}`}
                    className="inline-block font-medium text-indigo-600 hover:underline"
                  >
                    Continue to Reset Password →
                  </Link>
                </div>
              )}
            </div>
          )}
          <div className="text-center text-xs">
            <Link to="/login" className="text-indigo-600 hover:underline">Back to Sign In</Link>
          </div>
        </Card>
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      toast({ title: 'Password reset complete. Sign in with your new password.', variant: 'success' });
      navigate('/login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <Link to="/" className="mb-3"><Logo /></Link>
          <h1 className="page-heading">Set New Password</h1>
        </div>
        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
            <div>
              <Label htmlFor="token">Reset Token</Label>
              <Input id="token" value={token} onChange={(e) => setToken(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="password">New Password</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Saving...' : 'Update Password'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};
