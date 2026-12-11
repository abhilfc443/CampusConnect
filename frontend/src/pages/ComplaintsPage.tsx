import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, MessageSquareWarning, Plus, Search, Sparkles } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input, Label, LoadError, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import type { Complaint, ComplaintCategory, ComplaintPriority } from '@/types';

const CATEGORIES: ComplaintCategory[] = [
  'INFRASTRUCTURE',
  'HOSTEL',
  'ACADEMICS',
  'TRANSPORT',
  'IT_SERVICES',
  'CLEANLINESS',
  'ADMINISTRATIVE',
  'OTHER',
];

export const ComplaintsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Create Complaint Modal
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('INFRASTRUCTURE');
  const [priority, setPriority] = useState<ComplaintPriority>('MEDIUM');
  const [files, setFiles] = useState<FileList | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['complaints', search, statusFilter, categoryFilter],
    queryFn: async () => {
      const q = new URLSearchParams();
      if (search) q.set('search', search);
      if (statusFilter) q.set('status', statusFilter);
      if (categoryFilter) q.set('category', categoryFilter);
      return (await apiRequest<{ complaints: Complaint[] }>(`/complaints?${q.toString()}`)).data;
    },
  });

  const suggestMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ suggestion: { category: ComplaintCategory; priority: ComplaintPriority; note: string; source: string } }>(
        '/complaints/suggest',
        { method: 'POST', body: JSON.stringify({ title, description }) }
      ),
    onSuccess: (res) => {
      setCategory(res.data.suggestion.category);
      setPriority(res.data.suggestion.priority);
      setAiNote(res.data.suggestion.note);
      toast({ title: 'AI suggestion applied (you can adjust before submitting)', variant: 'info' });
    },
    onError: (e: Error) => toast({ title: 'Suggestion failed', description: e.message, variant: 'error' }),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      fd.append('category', category);
      fd.append('priority', priority);
      if (files) {
        Array.from(files).forEach((f) => fd.append('attachments', f));
      }
      return apiRequest<{ complaint: Complaint }>('/complaints', { method: 'POST', body: fd });
    },
    onSuccess: (res) => {
      toast({ title: `Complaint ${res.data.complaint.ticketNumber} submitted`, variant: 'success' });
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setAiNote(null);
      setFiles(null);
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
    },
    onError: (e: Error) => toast({ title: 'Submission failed', description: e.message, variant: 'error' }),
  });

  const complaints = data?.complaints ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-heading">Complaints & Grievance Desk</h1>
          <p className="text-xs text-muted-foreground mt-1">
            {user?.role === 'ADMIN'
              ? 'Manage, assign, and monitor SLA resolution across all campus tickets'
              : 'Private ticket tracking with status history and AI-assisted categorization'}
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
          <Plus className="h-3.5 w-3.5" />Submit Complaint
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search tickets" className="pl-9" placeholder="Search ticket ID or title..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select aria-label="Filter complaints by status" className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
        </Select>
        <Select aria-label="Filter complaints by category" className="w-44" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>
          ))}
        </Select>
      </div>

      {isError ? <LoadError title="Could not load tickets." retry={refetch} /> : isLoading ? (
        <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      ) : complaints.length === 0 ? (
        <EmptyState
          icon={<MessageSquareWarning className="h-5 w-5" />}
          title="No complaints found"
          description="No grievance tickets match your current filters."
        />
      ) : (
        <div className="space-y-3">
          {complaints.map((c) => (
            <Link key={c.id} to={`/complaints/${c.id}`} className="block">
              <Card data-priority={c.priority} className="notice-panel p-4 transition-colors hover:border-primary/50">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-xs font-mono font-semibold text-primary">{c.ticketNumber}</span>
                      <Badge variant="neutral">{c.category.replace(/_/g, ' ')}</Badge>
                      <Badge variant={c.priority === 'CRITICAL' || c.priority === 'HIGH' ? 'danger' : 'warning'}>{c.priority}</Badge>
                      {c.isOverdue && (
                        <Badge variant="danger" className="gap-1"><AlertTriangle className="h-3 w-3" />Overdue SLA</Badge>
                      )}
                    </div>
                    <h2 className="text-sm font-semibold text-foreground">{c.title}</h2>
                    <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{c.description}</p>
                  </div>
                  <div className="flex sm:flex-col items-end justify-between gap-1 shrink-0">
                    <Badge variant={c.status === 'RESOLVED' || c.status === 'CLOSED' ? 'success' : 'default'}>
                      {c.status.replace(/_/g, ' ')}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">{formatDateTime(c.createdAt)}</span>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* Create Complaint Modal */}
      <Modal open={createOpen} onOpenChange={setCreateOpen} title="Submit New Complaint">
        <div className="space-y-3">
          <div>
            <Label htmlFor="cmp-title">Issue Title</Label>
            <Input id="cmp-title" placeholder="e.g. Wi-Fi drops in Horizon Hall Block B" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="cmp-desc">Detailed Description</Label>
            <Textarea id="cmp-desc" placeholder="Provide location, time, and impact..." value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2">
            <span className="text-xs text-muted-foreground">Auto-classify category & priority using AI</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => suggestMutation.mutate()}
              disabled={title.trim().length < 3 || description.trim().length < 5 || suggestMutation.isPending}
              className="gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />Suggest (AI)
            </Button>
          </div>
          {aiNote && <p className="text-[11px] text-primary">{aiNote}</p>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="complaintspage-category-1">Category</Label>
              <Select id="complaintspage-category-1" aria-label="Category filter" value={category} onChange={(e) => setCategory(e.target.value as ComplaintCategory)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="complaintspage-priority-1">Priority</Label>
              <Select id="complaintspage-priority-1" aria-label="Priority filter" value={priority} onChange={(e) => setPriority(e.target.value as ComplaintPriority)}>
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="complaintspage-attachments-optional-up-to-3-files-1">Attachments (optional, up to 3 files)</Label>
            <Input id="complaintspage-attachments-optional-up-to-3-files-1" type="file" multiple onChange={(e) => setFiles(e.target.files)} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Submit Ticket</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
