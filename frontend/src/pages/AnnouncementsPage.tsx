import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Check, Megaphone, Pin, Plus, Search, Sparkles } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input, Label, LoadError, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import type { Announcement, Department, Semester } from '@/types';

export const AnnouncementsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [summaries, setSummaries] = useState<Record<string, string>>({});

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [newPriority, setNewPriority] = useState('NORMAL');
  const [scope, setScope] = useState('CAMPUS');
  const [targetDepartmentId, setTargetDepartmentId] = useState('');
  const [targetSemesterId, setTargetSemesterId] = useState('');
  const [targetRole, setTargetRole] = useState('STUDENT');
  const [isPinned, setIsPinned] = useState(false);

  const canPublish = user?.role === 'ADMIN' || user?.role === 'FACULTY';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['announcements', search, priority, bookmarkedOnly],
    queryFn: async () => {
      const q = new URLSearchParams();
      if (search) q.set('search', search);
      if (priority) q.set('priority', priority);
      if (bookmarkedOnly) q.set('bookmarked', 'true');
      return (await apiRequest<{ announcements: Announcement[] }>(`/announcements?${q.toString()}`)).data;
    },
  });

  const { data: meta } = useQuery({
    queryKey: ['academics-meta'],
    queryFn: async () => (await apiRequest<{ departments: Department[]; semesters: Semester[] }>('/academics/meta')).data,
    enabled: canPublish,
  });

  const bookmarkMutation = useMutation({
    mutationFn: (id: string) => apiRequest<{ isBookmarked: boolean }>(`/announcements/${id}/bookmark`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['announcements'] }),
  });

  const readMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/announcements/${id}/read`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['announcements'] }),
  });

  const summarizeMutation = useMutation({
    mutationFn: (announcementId: string) =>
      apiRequest<{ summary: string }>('/ai/summarize-announcement', {
        method: 'POST',
        body: JSON.stringify({ announcementId }),
      }),
    onSuccess: (res, id) => {
      setSummaries((prev) => ({ ...prev, [id]: res.data.summary }));
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          content,
          priority: newPriority,
          scope,
          targetDepartmentId: scope === 'DEPARTMENT' ? targetDepartmentId || null : null,
          targetSemesterId: scope === 'SEMESTER' ? targetSemesterId || null : null,
          targetRole: scope === 'ROLE' ? targetRole : null,
          isPinned,
        }),
      }),
    onSuccess: () => {
      toast({ title: 'Announcement published', variant: 'success' });
      setCreateOpen(false);
      setTitle('');
      setContent('');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (e: Error) => toast({ title: 'Publish failed', description: e.message, variant: 'error' }),
  });

  const announcements = data?.announcements ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-heading">Campus Announcements</h1>
          <p className="text-xs text-muted-foreground mt-1">Audience-targeted notices, pinned bulletins, and bookmarks</p>
        </div>
        {canPublish && (
          <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />Publish Announcement
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search announcements" className="pl-9" placeholder="Search announcements..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-40" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All Priorities</option>
          <option value="URGENT">Urgent</option>
          <option value="HIGH">High</option>
          <option value="NORMAL">Normal</option>
          <option value="LOW">Low</option>
        </Select>
        <Button
          size="sm"
          variant={bookmarkedOnly ? 'default' : 'outline'}
          onClick={() => setBookmarkedOnly((p) => !p)}
          className="gap-1.5"
        >
          <Bookmark className="h-3.5 w-3.5" />Bookmarked
        </Button>
      </div>

      {/* List */}
      {isError ? <LoadError title="Could not load announcements." retry={refetch} /> : isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : announcements.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="h-5 w-5" />}
          title="No announcements match your filters"
          description="Try clearing search filters or check back later for new campus notices."
        />
      ) : (
        <div className="space-y-4">
          {announcements.map((a) => (
            <Card key={a.id} data-priority={a.priority} className="notice-panel p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {a.isPinned && (
                    <Badge variant="default" className="gap-1"><Pin className="h-3 w-3" />Pinned</Badge>
                  )}
                  <Badge variant={a.priority === 'URGENT' ? 'danger' : a.priority === 'HIGH' ? 'warning' : 'neutral'}>
                    {a.priority}
                  </Badge>
                  <Badge variant="neutral">
                    {a.scope}
                    {a.targetDepartment ? ` · ${a.targetDepartment.code}` : ''}
                    {a.targetRole ? ` · ${a.targetRole}` : ''}
                  </Badge>
                  {!a.isRead && <Badge variant="success">Unread</Badge>}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => summarizeMutation.mutate(a.id)} className="gap-1 text-xs">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-600" />Summarize
                  </Button>
                  {!a.isRead && (
                    <Button size="sm" variant="ghost" onClick={() => readMutation.mutate(a.id)} aria-label="Mark as read">
                      <Check className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => bookmarkMutation.mutate(a.id)}
                    aria-label={a.isBookmarked ? 'Remove bookmark' : 'Bookmark announcement'}
                  >
                    <Bookmark className={`h-4 w-4 ${a.isBookmarked ? 'fill-indigo-600 text-indigo-600' : ''}`} />
                  </Button>
                </div>
              </div>

              <div>
                <h2 className="text-lg font-extrabold">{a.title}</h2>
                <p className="mt-1.5 text-sm text-muted-foreground whitespace-pre-line">{a.content}</p>
              </div>

              {summaries[a.id] && (
                <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 text-xs space-y-1">
                  <p className="font-semibold text-indigo-700 dark:text-indigo-300">CampusAI Summary</p>
                  <p className="whitespace-pre-line text-foreground">{summaries[a.id]}</p>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t">
                <span>Published by {a.author.fullName} ({a.author.role})</span>
                <span>{formatDateTime(a.publishAt)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Announcement Modal */}
      <Modal open={createOpen} onOpenChange={setCreateOpen} title="Publish Announcement">
        <div className="space-y-3">
          <div><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div><Label>Content</Label><Textarea value={content} onChange={(e) => setContent(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Priority</Label>
              <Select value={newPriority} onChange={(e) => setNewPriority(e.target.value)}>
                <option value="LOW">LOW</option>
                <option value="NORMAL">NORMAL</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </Select>
            </div>
            <div>
              <Label>Audience Scope</Label>
              <Select value={scope} onChange={(e) => setScope(e.target.value)}>
                {user?.role === 'ADMIN' && <option value="CAMPUS">Campus-Wide</option>}
                <option value="DEPARTMENT">Department</option>
                <option value="SEMESTER">Semester</option>
                {user?.role === 'ADMIN' && <option value="ROLE">Role</option>}
              </Select>
            </div>
          </div>

          {scope === 'DEPARTMENT' && (
            <div>
              <Label>Target Department</Label>
              <Select value={targetDepartmentId} onChange={(e) => setTargetDepartmentId(e.target.value)}>
                <option value="">Select department</option>
                {(meta?.departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </Select>
            </div>
          )}

          {scope === 'SEMESTER' && (
            <div>
              <Label>Target Semester</Label>
              <Select value={targetSemesterId} onChange={(e) => setTargetSemesterId(e.target.value)}>
                <option value="">Select semester</option>
                {(meta?.semesters ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </div>
          )}

          {scope === 'ROLE' && (
            <div>
              <Label>Target Role</Label>
              <Select value={targetRole} onChange={(e) => setTargetRole(e.target.value)}>
                <option value="STUDENT">STUDENT</option>
                <option value="FACULTY">FACULTY</option>
                <option value="ADMIN">ADMIN</option>
              </Select>
            </div>
          )}

          {user?.role === 'ADMIN' && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
              Pin announcement to top
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Publish</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
