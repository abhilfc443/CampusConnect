import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Laptop, ShieldAlert, UserCheck } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, LoadError, Textarea } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';

export const ProfilePage: React.FC = () => {
  const { user, refreshUser, logout } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [hostelBlock, setHostelBlock] = useState(user?.studentProfile?.hostelBlock || '');
  const [officeRoom, setOfficeRoom] = useState(user?.facultyProfile?.officeRoom || '');
  const [interests, setInterests] = useState((user?.studentProfile?.interests || []).join(', '));

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  const { data: sessionsData, isPending: sessionsPending, isError: sessionsFailed, refetch: retrySessions } = useQuery({
    queryKey: ['auth-sessions'],
    queryFn: async () =>
      (await apiRequest<{ sessions: Array<{ id: string; userAgent?: string; ipAddress?: string; createdAt: string; expiresAt: string }> }>('/auth/sessions')).data,
  });

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      apiRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          phone: phone || null,
          bio: bio || null,
          ...(user?.studentProfile
            ? {
                hostelBlock: hostelBlock || null,
                interests: interests
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              }
            : {}),
          ...(user?.facultyProfile ? { officeRoom: officeRoom || null } : {}),
        }),
      }),
    onSuccess: async () => {
      await refreshUser();
      toast({ title: 'Profile updated', variant: 'success' });
    },
    onError: (e: Error) => toast({ title: 'Update failed', description: e.message, variant: 'error' }),
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: async () => {
      toast({ title: 'Password updated. Please sign in again.', variant: 'success' });
      await logout();
    },
    onError: (e: Error) => toast({ title: 'Password change failed', description: e.message, variant: 'error' }),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ title: 'Session revoked', variant: 'info' });
      queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
  });

  const selfDeactivateMutation = useMutation({
    mutationFn: () => apiRequest('/auth/deactivate', { method: 'POST' }),
    onSuccess: async () => {
      toast({ title: 'Account deactivated', variant: 'info' });
      await logout();
    },
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="page-heading">Profile & Security</h1>
        <p className="text-xs text-muted-foreground mt-1">Update your personal details and review your account sessions.</p>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><UserCheck className="h-4 w-4 text-primary" />Profile Details</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent font-bold text-accent-foreground">{user?.fullName.slice(0, 1)}</span>
              <div className="min-w-0"><p className="truncate text-sm font-semibold">{user?.fullName}</p><p className="truncate text-xs text-muted-foreground">{user?.email}</p></div>
            </div>
            <div><Label htmlFor="profile-fullName">Full Name</Label><Input id="profile-fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
            <div><Label htmlFor="profile-phone">Phone</Label><Input id="profile-phone" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            <div><Label htmlFor="profile-bio">Bio</Label><Textarea id="profile-bio" value={bio} onChange={(e) => setBio(e.target.value)} /></div>
            {user?.studentProfile && (
              <>
                <div><Label htmlFor="profile-hostelBlock">Hostel / Residence Block</Label><Input id="profile-hostelBlock" value={hostelBlock} onChange={(e) => setHostelBlock(e.target.value)} /></div>
                <div><Label htmlFor="profile-interests">Interests (comma-separated for Event Recommendations)</Label><Input id="profile-interests" value={interests} onChange={(e) => setInterests(e.target.value)} /></div>
              </>
            )}
            {user?.facultyProfile && (
              <div><Label htmlFor="profile-officeRoom">Office Room</Label><Input id="profile-officeRoom" value={officeRoom} onChange={(e) => setOfficeRoom(e.target.value)} /></div>
            )}
            <Button onClick={() => updateProfileMutation.mutate()} disabled={updateProfileMutation.isPending}>
              Save Profile
            </Button>
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" />Change Password</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div><Label htmlFor="profilepage-current-password-1">Current Password</Label><Input id="profilepage-current-password-1" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div>
              <div><Label htmlFor="profilepage-new-password-8-chars-upper-lower-number-1">New Password (8+ chars, upper, lower, number)</Label><Input id="profilepage-new-password-8-chars-upper-lower-number-1" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
              <Button variant="outline" onClick={() => changePasswordMutation.mutate()} disabled={changePasswordMutation.isPending}>
                Update Password
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Laptop className="h-4 w-4 text-primary" />Active Sessions</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {sessionsPending && <p role="status" className="text-sm text-muted-foreground">Loading account sessions…</p>}
              {sessionsFailed && <LoadError title="Could not load account sessions." retry={retrySessions} />}
              {Boolean(sessionsData?.sessions.length) && (
                <div className="max-h-72 space-y-2 overflow-auto p-1" role="region" aria-label="Active session list" tabIndex={0}>
                  {sessionsData?.sessions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{s.userAgent || 'Web Browser Session'}</p>
                        <p className="text-[11px] text-muted-foreground">Started {formatDateTime(s.createdAt)}</p>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => revokeSessionMutation.mutate(s.id)}>Revoke</Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-red-200 dark:border-red-900">
            <CardHeader><CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-300"><ShieldAlert className="h-4 w-4" />Account Status</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-medium">Current Status: <Badge variant="success">{user?.status}</Badge></p>
                <p className="text-muted-foreground mt-1">Deactivating revokes all sessions until reactivated by an Admin.</p>
              </div>
              <Button size="sm" variant="destructive" onClick={() => setDeactivateOpen(true)}>Deactivate</Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={deactivateOpen}
        onOpenChange={setDeactivateOpen}
        title="Deactivate Your Account?"
        description="You will be signed out immediately and will need a campus administrator to reactivate your account."
        confirmLabel="Deactivate Account"
        destructive
        onConfirm={() => selfDeactivateMutation.mutate()}
      />
    </div>
  );
};
