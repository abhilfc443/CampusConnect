import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Megaphone,
  MessageSquareWarning,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { DAY_NAMES, formatDate, formatDateTime } from '@/lib/utils';
import type { Announcement, CampusEvent, Complaint } from '@/types';

function PanelStatus({
  query,
  empty,
  message,
}: {
  query: { isPending: boolean; isError: boolean; refetch: () => unknown };
  empty: boolean;
  message: string;
}) {
  if (query.isPending) return <Skeleton className="h-16 w-full" />;
  if (query.isError) return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm text-muted-foreground">
      <span>Unable to load this section.</span>
      <Button size="sm" variant="outline" onClick={() => query.refetch()}>Retry</Button>
    </div>
  );
  return empty ? <p className="py-4 text-sm text-muted-foreground">{message}</p> : null;
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();

  if (!user) return null;
  if (user.role === 'ADMIN') return <AdminDashboard />;
  if (user.role === 'FACULTY') return <FacultyDashboard />;
  return <StudentDashboard />;
};

const StudentDashboard: React.FC = () => {
  const { user } = useAuth();

  const attendanceQuery = useQuery({
    queryKey: ['student-attendance'],
    queryFn: async () => (await apiRequest<{ overallPercentage: number | null; subjects: Array<{ courseCode: string; courseName: string; percentage: number }> }>('/academics/attendance')).data,
  });

  const timetableQuery = useQuery({
    queryKey: ['timetable'],
    queryFn: async () => (await apiRequest<{ slots: Array<{ id: string; dayOfWeek: number; startTime: string; endTime: string; room: string; course: { code: string; name: string } }> }>('/academics/timetable')).data,
  });

  const assignmentsQuery = useQuery({
    queryKey: ['assignments'],
    queryFn: async () => (await apiRequest<{ assignments: Array<{ id: string; title: string; dueDate: string; course: { code: string }; submissions: unknown[] }> }>('/academics/assignments')).data,
  });

  const announcementsQuery = useQuery({
    queryKey: ['announcements-preview'],
    queryFn: async () => (await apiRequest<{ announcements: Announcement[] }>('/announcements?limit=4')).data,
  });

  const eventsQuery = useQuery({
    queryKey: ['events-preview'],
    queryFn: async () => apiRequest<{ events: CampusEvent[] }>('/events?upcoming=true&limit=3'),
  });

  const complaintsQuery = useQuery({
    queryKey: ['complaints-preview'],
    queryFn: async () => apiRequest<{ complaints: Complaint[] }>('/complaints?active=true&limit=1'),
  });

  const resourcesQuery = useQuery({
    queryKey: ['resources-preview'],
    queryFn: async () => (await apiRequest<{ resources: Array<{ id: string; title: string; category: string; course: { code: string } }> }>('/academics/resources')).data,
  });

  const { data: attendance } = attendanceQuery;
  const { data: timetable } = timetableQuery;
  const { data: assignments } = assignmentsQuery;
  const { data: announcements } = announcementsQuery;
  const { data: resources } = resourcesQuery;
  const events = eventsQuery.data?.data;

  const pendingAssignments = (assignments?.assignments ?? []).filter((a) => a.submissions.length === 0);


  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-card p-5 sm:flex-row sm:items-center sm:p-7">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Welcome, {user?.fullName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {user?.studentProfile?.department.name} · {user?.studentProfile?.semester.name} · Roll No:{' '}
            <span className="font-medium text-foreground">{user?.studentProfile?.rollNumber}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/complaints?new=1"><Button size="sm" variant="outline">Submit Complaint</Button></Link>
          <Link to="/ai-assistant"><Button size="sm" className="gap-1.5"><Sparkles className="h-3.5 w-3.5" />Ask CampusAI</Button></Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Overall Attendance</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            {attendanceQuery.isPending ? (
              <Skeleton className="h-8 w-20 mt-2" />
            ) : (
              <p className="mt-2 text-2xl font-bold">{attendanceQuery.isError || attendance?.overallPercentage == null ? '—' : attendance.overallPercentage + '%'}</p>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">{attendanceQuery.isError ? 'Attendance unavailable' : attendance?.overallPercentage === null ? 'No sessions recorded' : 'Minimum required: 75%'}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Pending Assignments</span>
              <ClipboardList className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{assignments && !assignmentsQuery.isError ? pendingAssignments.length : '—'}</p>
            <Link to="/academics?tab=assignments" className="text-[11px] text-primary hover:underline mt-1 inline-block">
              View coursework →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Active Complaints</span>
              <MessageSquareWarning className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{complaintsQuery.isError ? '—' : String(complaintsQuery.data?.meta?.total ?? '—')}</p>
            <Link to="/complaints" className="text-[11px] text-primary hover:underline mt-1 inline-block">
              Track tickets →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Upcoming Events</span>
              <CalendarDays className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{eventsQuery.isError ? '—' : String(eventsQuery.data?.meta?.total ?? '—')}</p>
            <Link to="/events" className="text-[11px] text-primary hover:underline mt-1 inline-block">
              Discover events →
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Timetable & Subject Attendance */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Clock className="h-4 w-4 text-indigo-600" />Weekly Class Schedule</CardTitle>
            <Link to="/academics?tab=timetable" className="text-xs text-primary hover:underline">Full Academics</Link>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              <PanelStatus query={timetableQuery} empty={!timetable?.slots.length} message="No scheduled classes." />
            {(timetable?.slots ?? []).slice(0, 6).map((slot) => (
                <div key={slot.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-semibold text-foreground">{slot.course.code}</span>{' '}
                    <span className="text-muted-foreground">— {slot.course.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="neutral">{DAY_NAMES[slot.dayOfWeek]}</Badge>
                    <span className="text-muted-foreground">{slot.startTime}–{slot.endTime}</span>
                    <Badge variant="default">{slot.room}</Badge>
                  </div>
                </div>
              ))}

            </div>
          </CardContent>
        </Card>

        {/* Recent Announcements */}
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-indigo-600" />Announcements</CardTitle>
            <Link to="/announcements" className="text-xs text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <PanelStatus query={announcementsQuery} empty={!announcements?.announcements.length} message="No announcements to show." />
            {(announcements?.announcements ?? []).map((a) => (
              <div key={a.id} className="rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <Badge variant={a.priority === 'URGENT' ? 'danger' : a.priority === 'HIGH' ? 'warning' : 'neutral'}>
                    {a.priority}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">{formatDate(a.publishAt)}</span>
                </div>
                <p className="text-xs font-semibold line-clamp-1">{a.title}</p>
                <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">{a.content}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Events + Resources */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Upcoming Campus Events</CardTitle>
            <Link to="/events" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              Explore <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <PanelStatus query={eventsQuery} empty={!events?.events.length} message="No upcoming events." />
            {(events?.events ?? []).slice(0, 3).map((evt) => (
              <div key={evt.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{evt.title}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {formatDateTime(evt.startTime)} · {evt.location}
                  </p>
                </div>
                <Badge variant={evt.myRegistration?.status === 'REGISTERED' ? 'success' : 'neutral'}>
                  {evt.myRegistration?.status === 'REGISTERED' ? 'Registered' : `${evt.registeredCount}/${evt.capacity}`}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4 text-indigo-600" />Academic Resources</CardTitle>
            <Link to="/academics?tab=resources" className="text-xs text-primary hover:underline">All resources</Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <PanelStatus query={resourcesQuery} empty={!resources?.resources.length} message="No shared resources yet." />
            {(resources?.resources ?? []).slice(0, 4).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium truncate">{r.title}</p>
                  <p className="text-[11px] text-muted-foreground">{r.course.code} · {r.category}</p>
                </div>
                <Link to="/academics?tab=resources"><Button size="sm" variant="outline">Open</Button></Link>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

const FacultyDashboard: React.FC = () => {
  const { user } = useAuth();

  const coursesQuery = useQuery({
    queryKey: ['faculty-courses'],
    queryFn: async () => (await apiRequest<{ courses: Array<{ id: string; code: string; name: string; _count?: { enrollments: number; assignments: number } }> }>('/academics/courses')).data,
  });

  const assignmentsQuery = useQuery({
    queryKey: ['faculty-assignments'],
    queryFn: async () => (await apiRequest<{ assignments: Array<{ id: string; title: string; dueDate: string; course: { code: string }; submissions: Array<{ marks: number | null }> }> }>('/academics/assignments')).data,
  });

  const timetableQuery = useQuery({
    queryKey: ['timetable'],
    queryFn: async () => (await apiRequest<{ slots: Array<{ id: string; dayOfWeek: number; startTime: string; endTime: string; room: string; course: { code: string; name: string } }> }>('/academics/timetable')).data,
  });

  const { data: courses } = coursesQuery;
  const { data: timetable } = timetableQuery;
  const { data: assignments } = assignmentsQuery;
  const pendingToGrade = (assignments?.assignments ?? []).reduce(
    (sum, a) => sum + a.submissions.filter((s) => s.marks === null).length,
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-card p-5 sm:flex-row sm:items-center sm:p-7">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Faculty Workspace</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {user?.fullName} · {user?.facultyProfile?.designation} · {user?.facultyProfile?.department.name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/academics?tab=attendance"><Button size="sm">Record Attendance</Button></Link>
          <Link to="/analytics"><Button size="sm" variant="outline">View Analytics</Button></Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Assigned Courses</span>
              <BookOpen className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{coursesQuery.isError ? '—' : courses?.courses.length ?? '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Pending Submissions to Grade</span>
              <ClipboardList className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{assignments && !assignmentsQuery.isError ? pendingToGrade : '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Weekly Teaching Slots</span>
              <Clock className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{timetableQuery.isError ? '—' : timetable?.slots.length ?? '—'}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Grading Queue</CardTitle>
          <Link to="/academics?tab=assignments" className="text-sm text-primary hover:underline">Open coursework</Link>
        </CardHeader>
        <CardContent className="space-y-3">
          <PanelStatus query={assignmentsQuery} empty={!pendingToGrade} message="All submitted work is graded." />
          {assignments?.assignments.filter((assignment) => assignment.submissions.some((submission) => submission.marks === null)).map((assignment) => (
            <div key={assignment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <span className="text-sm font-medium">{assignment.course.code} · {assignment.title}</span>
              <Badge variant="warning">{assignment.submissions.filter((submission) => submission.marks === null).length} to grade</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Your Assigned Courses</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <PanelStatus query={coursesQuery} empty={!courses?.courses.length} message="No courses assigned to you." />
            {(courses?.courses ?? []).map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-lg border p-3.5">
                <div>
                  <p className="text-sm font-semibold">{c.code} — {c.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {c._count?.enrollments ?? 0} enrolled students · {c._count?.assignments ?? 0} assignments
                  </p>
                </div>
                <Link to="/academics"><Button size="sm" variant="outline">Manage</Button></Link>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Teaching Schedule</CardTitle></CardHeader>
          <CardContent className="divide-y">
            <PanelStatus query={timetableQuery} empty={!timetable?.slots.length} message="No scheduled classes." />
            {(timetable?.slots ?? []).map((slot) => (
              <div key={slot.id} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium">{slot.course.code} · {slot.course.name}</span>
                <span className="text-muted-foreground">{DAY_NAMES[slot.dayOfWeek]} {slot.startTime}–{slot.endTime} ({slot.room})</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

const AdminDashboard: React.FC = () => {
  const overviewQuery = useQuery({
    queryKey: ['admin-overview'],
    queryFn: async () =>
      (
        await apiRequest<{
          metrics: {
            totalStudents: number;
            totalFaculty: number;
            activeUsers: number;
            departmentsCount: number;
            upcomingEvents: number;
            pendingEvents: number;
            openComplaints: number;
            resolvedComplaints: number;
          };
          recentAuditLogs: Array<{ id: string; action: string; entityType: string; createdAt: string; actor?: { fullName: string } | null }>;
          recentComplaints: Array<{ id: string; ticketNumber: string; title: string; status: string; priority: string }>;
        }>('/admin/overview')
      ).data,
  });

  const { data, isPending } = overviewQuery;
  const m = data?.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-card p-5 sm:flex-row sm:items-center sm:p-7">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Campus Administration Control Center</h1>
          <p className="mt-2 text-sm text-muted-foreground">Real-time operational overview across users, events, and grievance SLAs</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin"><Button size="sm" className="gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Manage Campus</Button></Link>
          <Link to="/analytics"><Button size="sm" variant="outline">Full Analytics</Button></Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Active Students', value: m?.totalStudents ?? 0, sub: `${m?.departmentsCount ?? 0} departments`, icon: Users },
          { label: 'Active Faculty', value: m?.totalFaculty ?? 0, sub: `${m?.activeUsers ?? 0} total active users`, icon: BookOpen },
          { label: 'Upcoming / Pending Events', value: `${m?.upcomingEvents ?? 0} / ${m?.pendingEvents ?? 0}`, sub: 'Pending items require review', icon: CalendarDays },
          { label: 'Open / Resolved Complaints', value: `${m?.openComplaints ?? 0} / ${m?.resolvedComplaints ?? 0}`, sub: 'Live grievance pipeline', icon: MessageSquareWarning },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{card.label}</span>
                  <Icon className="h-4 w-4 text-indigo-600" />
                </div>
                {isPending ? <Skeleton className="h-8 w-24 mt-2" /> : <p className="mt-2 text-2xl font-bold">{m && !overviewQuery.isError ? card.value : '—'}</p>}
                <p className="text-[11px] text-muted-foreground mt-1">{m && !overviewQuery.isError && card.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent Complaints</CardTitle>
            <Link to="/complaints" className="text-xs text-primary hover:underline">Manage all</Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <PanelStatus query={overviewQuery} empty={!data?.recentComplaints.length} message="No recent complaints." />
            {(data?.recentComplaints ?? []).map((c) => (
              <Link key={c.id} to={`/complaints/${c.id}`} className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/50 transition-colors">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{c.ticketNumber} · {c.title}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={c.priority === 'CRITICAL' || c.priority === 'HIGH' ? 'danger' : 'neutral'}>{c.priority}</Badge>
                  <Badge variant="default">{c.status.replace(/_/g, ' ')}</Badge>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent Audit Activity</CardTitle>
            <Link to="/admin" className="text-xs text-primary hover:underline">Full audit logs</Link>
          </CardHeader>
          <CardContent className="divide-y">
            <PanelStatus query={overviewQuery} empty={!data?.recentAuditLogs.length} message="No audit activity yet." />
            {(data?.recentAuditLogs ?? []).slice(0, 6).map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">{log.action}</span>{' '}
                  <span className="text-muted-foreground">({log.entityType})</span>
                  {log.actor && <span className="text-muted-foreground"> · {log.actor.fullName}</span>}
                </div>
                <span className="text-[11px] text-muted-foreground">{formatDateTime(log.createdAt)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
