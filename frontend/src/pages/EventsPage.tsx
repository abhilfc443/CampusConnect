import { eventVisual, SubjectArt } from '@/components/SubjectArt';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { BarChart2, CalendarDays, CheckCircle2, MapPin, Plus, QrCode, Search, Star, Users, XCircle } from 'lucide-react';
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, LoadError, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import type { CampusEvent } from '@/types';

export const EventsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [view, setView] = useState<'discover' | 'calendar' | 'mine'>('discover');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  // QR Pass modal
  const [qrModalEvent, setQrModalEvent] = useState<CampusEvent | null>(null);

  // Check-in Validator modal (Faculty/Admin)
  const [checkInEventId, setCheckInEventId] = useState<string | null>(null);
  const [qrInput, setQrInput] = useState('');

  // Feedback modal
  const [feedbackEventId, setFeedbackEventId] = useState<string | null>(null);
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');

  // Create Event modal
  const [createOpen, setCreateOpen] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDesc, setEvtDesc] = useState('');
  const [evtCategory, setEvtCategory] = useState('Workshop');
  const [evtLocation, setEvtLocation] = useState('');
  const [evtStart, setEvtStart] = useState('');
  const [evtEnd, setEvtEnd] = useState('');
  const [evtDeadline, setEvtDeadline] = useState('');
  const [evtCapacity, setEvtCapacity] = useState('50');

  // Event Analytics modal
  const [analyticsEventId, setAnalyticsEventId] = useState<string | null>(null);

  const isStaff = user?.role === 'FACULTY' || user?.role === 'ADMIN';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['events', view, search, category],
    queryFn: async () => {
      const q = new URLSearchParams();
      if (search) q.set('search', search);
      if (category) q.set('category', category);
      if (view === 'mine') q.set('mine', 'true');
      return (await apiRequest<{ events: CampusEvent[] }>(`/events?${q.toString()}`)).data;
    },
  });

  const { data: analyticsData } = useQuery({
    queryKey: ['event-analytics', analyticsEventId],
    queryFn: async () =>
      (
        await apiRequest<{
          event: { id: string; title: string; capacity: number };
          summary: {
            confirmedSpots: number;
            attended: number;
            waitlisted: number;
            cancelled: number;
            attendanceRate: number;
            averageRating: number | null;
            feedbackCount: number;
          };
        }>(`/events/${analyticsEventId}/analytics`)
      ).data,
    enabled: Boolean(analyticsEventId),
  });

  const registerMutation = useMutation({
    mutationFn: (id: string) => apiRequest<{ registration: { status: string } }>(`/events/${id}/register`, { method: 'POST' }),
    onSuccess: (res) => {
      toast({
        title: res.data.registration.status === 'WAITLISTED' ? 'Added to waitlist' : 'Registration confirmed! QR pass ready.',
        variant: 'success',
      });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (e: Error) => toast({ title: 'Registration failed', description: e.message, variant: 'error' }),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/events/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast({ title: 'Registration cancelled', variant: 'info' });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (e: Error) => toast({ title: 'Cancellation failed', description: e.message, variant: 'error' }),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      apiRequest(`/events/${id}/review`, { method: 'PATCH', body: JSON.stringify({ decision }) }),
    onSuccess: (_res, vars) => {
      toast({ title: `Event ${vars.decision.toLowerCase()}`, variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (e: Error) => toast({ title: 'Action failed', description: e.message, variant: 'error' }),
  });

  const checkInMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ attendee: { fullName: string; email: string } }>(`/events/${checkInEventId}/check-in`, {
        method: 'POST',
        body: JSON.stringify({ qrToken: qrInput }),
      }),
    onSuccess: (res) => {
      toast({ title: `Checked in: ${res.data.attendee.fullName}`, variant: 'success' });
      setQrInput('');
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (e: Error) => toast({ title: 'Check-in rejected', description: e.message, variant: 'error' }),
  });

  const feedbackMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/events/${feedbackEventId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating: Number(rating), comment }),
      }),
    onSuccess: () => {
      toast({ title: 'Thank you for your feedback!', variant: 'success' });
      setFeedbackEventId(null);
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (e: Error) => toast({ title: 'Failed to submit feedback', description: e.message, variant: 'error' }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/events', {
        method: 'POST',
        body: JSON.stringify({
          title: evtTitle,
          description: evtDesc,
          category: evtCategory,
          location: evtLocation,
          startTime: new Date(evtStart).toISOString(),
          endTime: new Date(evtEnd).toISOString(),
          registrationDeadline: new Date(evtDeadline).toISOString(),
          capacity: Number(evtCapacity),
        }),
      }),
    onSuccess: () => {
      toast({
        title: user?.role === 'ADMIN' ? 'Event published' : 'Event submitted for Admin approval',
        variant: 'success',
      });
      setCreateOpen(false);
      setEvtTitle('');
      setEvtDesc('');
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (e: Error) => toast({ title: 'Create event failed', description: e.message, variant: 'error' }),
  });

  const events = data?.events ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-heading">Campus Events</h1>
          <p className="text-xs text-muted-foreground mt-1">Discover campus workshops, hackathons, cultural nights, and QR passes</p>
        </div>
        {isStaff && (
          <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />Create Event
          </Button>
        )}
      </div>

      {/* View & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          <Button size="sm" variant={view === 'discover' ? 'default' : 'outline'} onClick={() => setView('discover')}>Discover</Button>
          <Button size="sm" variant={view === 'calendar' ? 'default' : 'outline'} onClick={() => setView('calendar')}>Calendar</Button>
          <Button size="sm" variant={view === 'mine' ? 'default' : 'outline'} onClick={() => setView('mine')}>My Registrations</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative w-56">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input aria-label="Search events" className="pl-9" placeholder="Search events..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select aria-label="Category filter" className="w-36" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            <option value="Hackathon">Hackathon</option>
            <option value="Workshop">Workshop</option>
            <option value="Technical">Technical</option>
            <option value="Cultural">Cultural</option>
            <option value="Sports">Sports</option>
          </Select>
        </div>
      </div>

      {isError ? <LoadError title="Could not load events." retry={refetch} /> : isLoading ? (
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-52" /><Skeleton className="h-52" /></div>
      ) : events.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="No events found"
          description="No events match your current view or filters."
        />
      ) : view === 'calendar' ? (
        <Card className="divide-y">
          {events.map((evt) => (
            <div key={evt.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-4">
                <div className="rounded-lg bg-accent px-3 py-2 text-center shrink-0">
                  <p className="text-[10px] font-bold uppercase text-primary">
                    {new Date(evt.startTime).toLocaleString('en-US', { month: 'short' })}
                  </p>
                  <p className="text-lg font-bold leading-tight">{new Date(evt.startTime).getDate()}</p>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="default">{evt.category}</Badge>
                    <Badge variant={evt.status === 'APPROVED' ? 'success' : evt.status === 'PENDING' ? 'warning' : 'danger'}>
                      {evt.status}
                    </Badge>
                  </div>
                  <h3 className="text-sm font-semibold mt-1">{evt.title}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">{formatDateTime(evt.startTime)} · {evt.location}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {evt.myRegistration?.qrToken && (
                  <Button size="sm" variant="outline" onClick={() => setQrModalEvent(evt)} className="gap-1.5">
                    <QrCode className="h-3.5 w-3.5" />QR Pass
                  </Button>
                )}
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {events.map((evt) => {
            const reg = evt.myRegistration;
            const isRegistered = reg && reg.status !== 'CANCELLED';
            const canRegister = evt.status === 'APPROVED' && !isRegistered && new Date(evt.registrationDeadline) > new Date();
            const isFull = evt.registeredCount >= evt.capacity;

            return (
              <Card key={evt.id} className="module-art flex flex-col justify-start">
                <SubjectArt image={eventVisual(evt.category)} />
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="default">{evt.category}</Badge>
                      <Badge variant={evt.status === 'APPROVED' ? 'success' : evt.status === 'PENDING' ? 'warning' : 'danger'}>
                        {evt.status}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {evt.registeredCount}/{evt.capacity}
                      {evt.waitlistCount > 0 ? ` (+${evt.waitlistCount} wait)` : ''}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-semibold">{evt.title}</h2>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{evt.description}</p>
                  </div>

                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{formatDateTime(evt.startTime)}</p>
                    <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{evt.location}</p>
                  </div>

                  {isRegistered && (
                    <div className="rounded-lg bg-muted/60 px-3 py-2 flex items-center justify-between text-xs">
                      <span>
                        Status:{' '}
                        <strong className={reg.status === 'WAITLISTED' ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-800 dark:text-emerald-300'}>
                          {reg.status}
                        </strong>
                      </span>
                      {reg.qrToken && (
                        <Button size="sm" variant="outline" onClick={() => setQrModalEvent(evt)} className="h-7 gap-1 text-xs">
                          <QrCode className="h-3 w-3" />View QR Pass
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>

                <div className="border-t bg-muted/20 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {canRegister && (
                      <Button size="sm" onClick={() => registerMutation.mutate(evt.id)} disabled={registerMutation.isPending}>
                        {isFull ? 'Join Waitlist' : 'Register Now'}
                      </Button>
                    )}
                    {isRegistered && reg.status !== 'ATTENDED' && (
                      <Button size="sm" variant="outline" onClick={() => cancelMutation.mutate(evt.id)}>
                        Cancel Registration
                      </Button>
                    )}
                    {isRegistered && !reg.feedbackRating && (
                      <Button size="sm" variant="ghost" onClick={() => setFeedbackEventId(evt.id)} className="gap-1">
                        <Star className="h-3.5 w-3.5" />Rate
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {user?.role === 'ADMIN' && evt.status === 'PENDING' && (
                      <>
                        <Button size="sm" onClick={() => reviewMutation.mutate({ id: evt.id, decision: 'APPROVED' })} className="gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />Approve
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => reviewMutation.mutate({ id: evt.id, decision: 'REJECTED' })} className="gap-1">
                          <XCircle className="h-3.5 w-3.5" />Reject
                        </Button>
                      </>
                    )}
                    {isStaff && evt.status === 'APPROVED' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => setCheckInEventId(evt.id)} className="gap-1">
                          <QrCode className="h-3.5 w-3.5" />Check-In
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setAnalyticsEventId(evt.id)} aria-label="Event analytics">
                          <BarChart2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* QR Pass Modal */}
      <Modal open={Boolean(qrModalEvent)} onOpenChange={(o) => !o && setQrModalEvent(null)} title="Event Check-In QR Pass">
        {qrModalEvent?.myRegistration?.qrToken && (
          <div className="flex flex-col items-center text-center space-y-4 py-2">
            <div className="rounded-xl border bg-white p-4">
              <QRCodeSVG value={qrModalEvent.myRegistration.qrToken} size={180} />
            </div>
            <div>
              <p className="text-sm font-semibold">{qrModalEvent.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{formatDateTime(qrModalEvent.startTime)} · {qrModalEvent.location}</p>
            </div>
            <div className="w-full rounded-lg border bg-muted/50 p-2.5 text-xs">
              <span className="text-muted-foreground block mb-1">Single-use Check-In Token:</span>
              <code className="font-mono font-semibold select-all">{qrModalEvent.myRegistration.qrToken}</code>
            </div>
          </div>
        )}
      </Modal>

      {/* Check-In Scanner / Token Validator Modal */}
      <Modal open={Boolean(checkInEventId)} onOpenChange={(o) => !o && setCheckInEventId(null)} title="Validate Participant Check-In">
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Enter or scan the participant's single-use QR token (e.g. CC-EVT-...). Each token can only be redeemed once.
          </p>
          <div>
            <Label htmlFor="qr-token-input">QR Check-In Token</Label>
            <Input id="qr-token-input" placeholder="CC-EVT-..." value={qrInput} onChange={(e) => setQrInput(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCheckInEventId(null)}>Close</Button>
            <Button onClick={() => checkInMutation.mutate()} disabled={!qrInput.trim() || checkInMutation.isPending}>
              Validate Check-In
            </Button>
          </div>
        </div>
      </Modal>

      {/* Feedback Modal */}
      <Modal open={Boolean(feedbackEventId)} onOpenChange={(o) => !o && setFeedbackEventId(null)} title="Event Feedback">
        <div className="space-y-3">
          <div>
            <Label htmlFor="eventspage-rating-1-5-1">Rating (1–5)</Label>
            <Select id="eventspage-rating-1-5-1" value={rating} onChange={(e) => setRating(e.target.value)}>
              <option value="5">5 — Excellent</option>
              <option value="4">4 — Good</option>
              <option value="3">3 — Average</option>
              <option value="2">2 — Needs Improvement</option>
              <option value="1">1 — Poor</option>
            </Select>
          </div>
          <div><Label htmlFor="eventspage-comment-optional-1">Comment (optional)</Label><Textarea id="eventspage-comment-optional-1" value={comment} onChange={(e) => setComment(e.target.value)} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFeedbackEventId(null)}>Cancel</Button>
            <Button onClick={() => feedbackMutation.mutate()}>Submit Feedback</Button>
          </div>
        </div>
      </Modal>

      {/* Create Event Modal */}
      <Modal open={createOpen} onOpenChange={setCreateOpen} title="Create Campus Event">
        <div className="space-y-3">
          <div><Label htmlFor="eventspage-event-title-1">Event Title</Label><Input id="eventspage-event-title-1" value={evtTitle} onChange={(e) => setEvtTitle(e.target.value)} /></div>
          <div><Label htmlFor="eventspage-description-1">Description</Label><Textarea id="eventspage-description-1" value={evtDesc} onChange={(e) => setEvtDesc(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="eventspage-category-1">Category</Label>
              <Select id="eventspage-category-1" value={evtCategory} onChange={(e) => setEvtCategory(e.target.value)}>
                <option value="Workshop">Workshop</option>
                <option value="Hackathon">Hackathon</option>
                <option value="Technical">Technical</option>
                <option value="Cultural">Cultural</option>
                <option value="Sports">Sports</option>
              </Select>
            </div>
            <div><Label htmlFor="eventspage-capacity-1">Capacity</Label><Input id="eventspage-capacity-1" type="number" value={evtCapacity} onChange={(e) => setEvtCapacity(e.target.value)} /></div>
          </div>
          <div><Label htmlFor="eventspage-location-1">Location</Label><Input id="eventspage-location-1" value={evtLocation} onChange={(e) => setEvtLocation(e.target.value)} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div><Label htmlFor="eventspage-start-time-1">Start Time</Label><Input id="eventspage-start-time-1" type="datetime-local" value={evtStart} onChange={(e) => setEvtStart(e.target.value)} /></div>
            <div><Label htmlFor="eventspage-end-time-1">End Time</Label><Input id="eventspage-end-time-1" type="datetime-local" value={evtEnd} onChange={(e) => setEvtEnd(e.target.value)} /></div>
            <div><Label htmlFor="eventspage-reg-deadline-1">Reg. Deadline</Label><Input id="eventspage-reg-deadline-1" type="datetime-local" value={evtDeadline} onChange={(e) => setEvtDeadline(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
              {user?.role === 'ADMIN' ? 'Publish Event' : 'Submit for Approval'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Event Analytics Modal */}
      <Modal open={Boolean(analyticsEventId)} onOpenChange={(o) => !o && setAnalyticsEventId(null)} title={`Analytics · ${analyticsData?.event.title || ''}`}>
        {analyticsData && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <Card className="p-3"><p className="text-muted-foreground">Confirmed Spots</p><p className="text-lg font-bold">{analyticsData.summary.confirmedSpots}/{analyticsData.event.capacity}</p></Card>
            <Card className="p-3"><p className="text-muted-foreground">Checked-In</p><p className="text-lg font-bold">{analyticsData.summary.attended} ({analyticsData.summary.attendanceRate}%)</p></Card>
            <Card className="p-3"><p className="text-muted-foreground">Waitlisted</p><p className="text-lg font-bold">{analyticsData.summary.waitlisted}</p></Card>
            <Card className="p-3"><p className="text-muted-foreground">Average Rating</p><p className="text-lg font-bold">{analyticsData.summary.averageRating ?? 'N/A'}</p></Card>
          </div>
        )}
      </Modal>
    </div>
  );
};
