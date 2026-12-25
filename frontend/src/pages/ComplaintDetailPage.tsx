import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, RotateCcw, Send, Sparkles } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Label, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiDownload, apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import type { Complaint, ComplaintPriority, ComplaintStatus, Department } from '@/types';

const NEXT_STATUSES: Record<ComplaintStatus, ComplaintStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'ASSIGNED', 'RESOLVED'],
  UNDER_REVIEW: ['ASSIGNED', 'IN_PROGRESS', 'RESOLVED'],
  ASSIGNED: ['IN_PROGRESS', 'RESOLVED'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: ['IN_PROGRESS'],
};

export const ComplaintDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [commentBody, setCommentBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignPriority, setAssignPriority] = useState<ComplaintPriority>('MEDIUM');
  const [statusNote, setStatusNote] = useState('');
  const [rating, setRating] = useState('5');
  const [ratingFeedback, setRatingFeedback] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['complaint', id],
    queryFn: async () => (await apiRequest<{ complaint: Complaint }>(`/complaints/${id}`)).data,
    enabled: Boolean(id),
  });

  const { data: meta } = useQuery({
    queryKey: ['academics-meta'],
    queryFn: async () => (await apiRequest<{ departments: Department[] }>('/academics/meta')).data,
    enabled: user?.role === 'ADMIN',
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/complaints/${id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedDepartmentId: assignDeptId || null,
          priority: assignPriority,
        }),
      }),
    onSuccess: () => {
      toast({ title: 'Complaint assignment updated', variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['complaint', id] });
    },
    onError: (e: Error) => toast({ title: 'Assignment failed', description: e.message, variant: 'error' }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ status, note }: { status: ComplaintStatus; note?: string }) =>
      apiRequest(`/complaints/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, note }) }),
    onSuccess: () => {
      toast({ title: 'Status updated', variant: 'success' });
      setStatusNote('');
      queryClient.invalidateQueries({ queryKey: ['complaint', id] });
    },
    onError: (e: Error) => toast({ title: 'Status update failed', description: e.message, variant: 'error' }),
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/complaints/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody, isInternal }),
      }),
    onSuccess: () => {
      setCommentBody('');
      queryClient.invalidateQueries({ queryKey: ['complaint', id] });
    },
    onError: (e: Error) => toast({ title: 'Failed to post comment', description: e.message, variant: 'error' }),
  });

  const feedbackMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/complaints/${id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating: Number(rating), feedback: ratingFeedback }),
      }),
    onSuccess: () => {
      toast({ title: 'Resolution feedback saved', variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['complaint', id] });
    },
  });

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (error || !data?.complaint) {
    return (
      <Card className="p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-red-700 dark:text-red-300">Unable to load this complaint (missing or unauthorized).</p>
        <Link to="/complaints"><Button variant="outline" size="sm">Back to Complaints</Button></Link>
      </Card>
    );
  }

  const c = data.complaint;
  const isStaff = user?.role === 'ADMIN' || user?.role === 'FACULTY';
  const canStudentReopen =
    user?.id === c.student.id && (c.status === 'RESOLVED' || c.status === 'CLOSED');

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/complaints"><Button variant="ghost" size="sm" className="gap-1"><ArrowLeft className="h-4 w-4" />Back</Button></Link>
        <span className="text-xs font-mono font-semibold text-primary">{c.ticketNumber}</span>
        <Badge variant={c.status === 'RESOLVED' || c.status === 'CLOSED' ? 'success' : 'default'}>{c.status.replace(/_/g, ' ')}</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <Badge variant="neutral">{c.category.replace(/_/g, ' ')}</Badge>
                <Badge variant={c.priority === 'CRITICAL' || c.priority === 'HIGH' ? 'danger' : 'warning'}>{c.priority}</Badge>
                {c.isOverdue && <Badge variant="danger">Overdue SLA</Badge>}
              </div>
              <span className="text-xs text-muted-foreground">Submitted {formatDateTime(c.createdAt)}</span>
            </div>

            <h1 className="text-xl font-bold">{c.title}</h1>
            <p className="text-sm text-muted-foreground whitespace-pre-line">{c.description}</p>

            {c.aiConfidenceNote && (
              <div className="rounded-lg border border-border bg-accent p-3 text-xs flex items-start gap-2">
                <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">AI Suggestion:</span> {c.aiSuggestedCategory?.replace(/_/g, ' ')} · {c.aiSuggestedPriority}
                  <p className="text-muted-foreground mt-0.5">{c.aiConfidenceNote}</p>
                </div>
              </div>
            )}

            {c.attachmentUrls.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {c.attachmentUrls.map((url, idx) => (
                  <Button
                    key={url}
                    size="sm"
                    variant="outline"
                    onClick={() => apiDownload(url.replace('/api/v1', ''), `attachment-${idx + 1}`)}
                    className="gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" />Attachment {idx + 1}
                  </Button>
                ))}
              </div>
            )}
          </Card>

          {/* Comments Thread */}
          <Card>
            <CardHeader><CardTitle>Updates & Comments</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                {(c.comments ?? []).map((cm) => (
                  <div key={cm.id} className="rounded-lg border p-3.5 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold">{cm.author.fullName} ({cm.author.role})</span>
                      <span className="text-muted-foreground">{formatDateTime(cm.createdAt)}</span>
                    </div>
                    {cm.isInternal && <Badge variant="warning" className="mb-1">Internal Staff Note</Badge>}
                    <p className="text-foreground whitespace-pre-line">{cm.body}</p>
                  </div>
                ))}
                {(c.comments ?? []).length === 0 && (
                  <p className="text-xs text-muted-foreground">No comments posted yet.</p>
                )}
              </div>

              <div className="border-t pt-4 space-y-2">
                <Textarea aria-label="Comment" placeholder="Write an update or reply..." value={commentBody} onChange={(e) => setCommentBody(e.target.value)} />
                <div className="flex items-center justify-between">
                  {isStaff ? (
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
                      Internal staff note (hidden from student)
                    </label>
                  ) : <span />}
                  <Button size="sm" onClick={() => commentMutation.mutate()} disabled={!commentBody.trim() || commentMutation.isPending} className="gap-1.5">
                    <Send className="h-3.5 w-3.5" />Post Comment
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Sidebar: Workflow, Assignment, Timeline */}
        <div className="space-y-6">
          {user?.role === 'ADMIN' && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold">Assign Department & Priority</h3>
              <div>
                <Label htmlFor="complaintdetailpage-department-1">Department</Label>
                <Select id="complaintdetailpage-department-1" value={assignDeptId} onChange={(e) => setAssignDeptId(e.target.value)}>
                  <option value="">Unassigned</option>
                  {(meta?.departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="complaintdetailpage-override-priority-1">Override Priority</Label>
                <Select id="complaintdetailpage-override-priority-1" value={assignPriority} onChange={(e) => setAssignPriority(e.target.value as ComplaintPriority)}>
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </Select>
              </div>
              <Button size="sm" className="w-full" onClick={() => assignMutation.mutate()}>Save Assignment</Button>
            </Card>
          )}

          {isStaff && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold">Update Ticket Status</h3>
              <Textarea aria-label="Status transition note" placeholder="Status transition note (optional)..." value={statusNote} onChange={(e) => setStatusNote(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                {NEXT_STATUSES[c.status].map((nextSt) => (
                  <Button key={nextSt} size="sm" variant="outline" onClick={() => statusMutation.mutate({ status: nextSt, note: statusNote })}>
                    Move to {nextSt.replace(/_/g, ' ')}
                  </Button>
                ))}
              </div>
            </Card>
          )}

          {canStudentReopen && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold">Resolution Controls</h3>
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5"
                onClick={() => statusMutation.mutate({ status: 'IN_PROGRESS', note: 'Reopened by student' })}
              >
                <RotateCcw className="h-3.5 w-3.5" />Reopen Ticket
              </Button>
              {!c.satisfactionRating && (
                <div className="space-y-2 border-t pt-3">
                  <Label htmlFor="complaintdetailpage-rate-resolution-1-5-1">Rate Resolution (1–5)</Label>
                  <Select id="complaintdetailpage-rate-resolution-1-5-1" value={rating} onChange={(e) => setRating(e.target.value)}>
                    <option value="5">5 — Resolved Greatly</option>
                    <option value="4">4 — Good</option>
                    <option value="3">3 — Okay</option>
                    <option value="2">2 — Slow</option>
                    <option value="1">1 — Unsatisfactory</option>
                  </Select>
                  <Textarea aria-label="Feedback" placeholder="Feedback..." value={ratingFeedback} onChange={(e) => setRatingFeedback(e.target.value)} />
                  <Button size="sm" className="w-full" onClick={() => feedbackMutation.mutate()}>Submit Rating</Button>
                </div>
              )}
            </Card>
          )}

          <Card className="p-5">
            <h3 className="text-sm font-semibold mb-3">Status Timeline</h3>
            <div className="complaint-timeline space-y-3 border-l-2 border-border pl-4">
              {(c.statusHistory ?? []).map((h) => (
                <div key={h.id} className="text-xs">
                  <p className="font-semibold">{h.toStatus.replace(/_/g, ' ')}</p>
                  {h.note && <p className="text-muted-foreground">{h.note}</p>}
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {h.changedBy.fullName} · {formatDateTime(h.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
