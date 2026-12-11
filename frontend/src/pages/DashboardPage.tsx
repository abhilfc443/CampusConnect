import React, { useState } from 'react';
import { eventVisual, SubjectArt, subjectVisual } from '@/components/SubjectArt';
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
import { ActionLink, Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { DAY_NAMES, formatDate, formatDateTime } from '@/lib/utils';
import type { Announcement, CampusEvent, Complaint, NotificationItem } from '@/types';

type Slot = { id: string; dayOfWeek: number; startTime: string; endTime: string; room: string; course: { code: string; name: string } };

function WeeklySchedule({ slots, timeline = false }: { slots: Slot[]; timeline?: boolean }) {
  const [day, setDay] = useState(new Date().getDay() || 7);
  const classes = slots.filter((slot) => slot.dayOfWeek === day);
  return (
    <>
      <div className="mb-3 grid grid-cols-7 gap-1 rounded-xl bg-muted p-1" role="group" aria-label="Day of the week">
        {DAY_NAMES.slice(1).map((name, index) => (
          <button key={name} type="button" aria-label={name} aria-pressed={day === index + 1}
            onClick={() => setDay(index + 1)}
            className="min-h-10 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm">
            {name.slice(0, 3)}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {timeline && classes.length > 0 ? (
          <ol className="student-schedule" aria-label="Classes for the selected day">
            {classes.map((slot) => (
              <li key={slot.id}>
                <div className="text-xs font-bold tabular-nums">
                  <time>{slot.startTime}</time>
                  <time className="mt-1 block text-[11px] font-medium text-muted-foreground">{slot.endTime}</time>
                </div>
                <div className="min-w-0 ps-2">
                  <p className="text-sm font-bold">{slot.course.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{slot.course.code} · {slot.room}</p>
                </div>
              </li>
            ))}
          </ol>
        ) : classes.length ? classes.map((slot) => (
          <div key={slot.id} className="flex flex-wrap items-center gap-3 border-b py-3 last:border-b-0">
            <div className="min-w-[5.25rem] rounded-lg bg-accent px-2 py-2 text-center text-xs font-semibold tabular-nums text-accent-foreground">
              {slot.startTime}<span className="block text-[10px] font-medium">{slot.endTime}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{slot.course.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">{slot.course.code} · {slot.room}</p>
            </div>
          </div>
        )) : <p className="py-4 text-sm text-muted-foreground">No classes scheduled on {DAY_NAMES[day]}.</p>}
      </div>
    </>
  );
}

function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return <progress className="workspace-progress" aria-label={label} value={value} max={max} />;
}

type SubjectAttendance = {
  courseCode: string;
  courseName: string;
  percentage: number | null;
  records: Array<{ status: 'PRESENT' | 'LATE' | 'EXCUSED' | 'ABSENT' }>;
};

const attendanceStatuses = [
  { code: 'PRESENT', label: 'Present', color: 'var(--chart-emerald)' },
  { code: 'LATE', label: 'Late', color: 'var(--data-amber)' },
  { code: 'EXCUSED', label: 'Excused', color: 'var(--chart-teal)' },
  { code: 'ABSENT', label: 'Absent', color: 'var(--data-pink)' },
] as const;

function AttendanceRing({ percentage, subjects }: { percentage: number | null; subjects: SubjectAttendance[] }) {
  const records = subjects.flatMap((subject) => subject.records);
  if (percentage === null || !records.length) return null;
  const segments = attendanceStatuses.map((entry) => ({
    ...entry,
    count: records.filter((record) => record.status === entry.code).length,
  }));
  let offset = 0;
  const stops = segments.filter(({ count }) => count).map(({ color, count }) => {
    const start = offset;
    offset += count / records.length * 100;
    return color + ' ' + start + '% ' + offset + '%';
  });
  return (
    <>
      <figure className="attendance-dial" aria-label={'Overall attendance ' + percentage + '% across ' + records.length + ' records'}>
        <div className="attendance-wheel" style={{ backgroundImage: 'conic-gradient(from -90deg, ' + stops.join(', ') + ')' }} aria-hidden="true">
          <div><strong>{percentage}%</strong><span>Attendance</span></div>
        </div>
      </figure>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        {segments.map(({ code, label, color, count }) => (
          <div key={code} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            <dt className="text-muted-foreground">{label}</dt><dd className="ml-auto font-bold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function CourseTile({ name, code, children }: { name: string; code: string; children: React.ReactNode }) {
  const { image, tone } = subjectVisual(name);
  return (
    <article className={'course-tile data-' + tone}>
      <div className="course-cover">
        <SubjectArt image={image} eager />
        <span>{code}</span>
      </div>
      <div className="course-body">
        <h3 title={name}>{name}</h3>
        {children}
      </div>
    </article>
  );
}

function DashboardInsights({ admin = false }: { admin?: boolean }) {
  const query = useQuery({
    queryKey: ['dashboard-insights', '30'],
    queryFn: async () => (await apiRequest<{
      attendanceTrend: Array<{ date: string; course: string; attendancePct: number }>;
      departmentStats: Array<{ code: string; name: string; students: number; faculty: number }>;
      assignmentSubmissionRates: Array<{ assignment: string; submitted: number; enrolled: number; ratePct: number | null }>;
      complaintSummary: { open: number; resolved: number; avgResolutionHours: number | null };
      eventRegistrationTrends: Array<{ title: string; capacity: number; confirmed: number; waitlisted: number }>;
      engagement: { messagesSent: number; announcementsRead: number; eventCheckIns: number };
    }>('/analytics/overview?days=30')).data,
  });
  const data = query.data;
  const sessions = data?.attendanceTrend.slice(-6) ?? [];
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Recent Attendance</CardTitle><p className="text-xs text-muted-foreground">Recorded sessions in the last 30 days</p></CardHeader>
        <CardContent className="space-y-3">
          <PanelStatus query={query} empty={!sessions.length} message="No attendance recorded in this period." />
          {sessions.length > 0 && <div className="attendance-columns">
            {sessions.map((session, index) => (
              <div key={session.date + session.course + index} className={'attendance-column data-' + ['blue', 'violet', 'mint'][index % 3]}>
                <span className="text-[11px] font-extrabold tabular-nums">{session.attendancePct}%</span>
                <div className="attendance-column-track" role="img" aria-label={session.course + ' on ' + session.date + ': ' + session.attendancePct + '% attendance'}>
                  <span style={{ height: session.attendancePct + '%' }} />
                </div>
                <strong className="truncate text-[10px]">{session.course}</strong>
                <span className="text-[10px] text-muted-foreground">{session.date.slice(5)}</span>
              </div>
            ))}
          </div>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{admin ? 'Department Directory' : 'Assignment Submissions'}</CardTitle></CardHeader>
        <CardContent className="divide-y">
          <PanelStatus query={query} empty={!(admin ? data?.departmentStats.length : data?.assignmentSubmissionRates.length)} message="No records to show." />
          {admin ? data?.departmentStats.map((department) => (
            <div key={department.code} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span className="font-medium">{department.name}</span>
              <span className="text-xs text-muted-foreground">{department.students} students · {department.faculty} faculty</span>
            </div>
          )) : data?.assignmentSubmissionRates.slice(0, 5).map((assignment, index) => (
            <div key={assignment.assignment + index} className="py-3">
              <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs"><span className="font-medium">{assignment.assignment}</span><span className="text-muted-foreground">{assignment.enrolled ? assignment.submitted + ' of ' + assignment.enrolled + ' submitted' : 'No enrollment'}</span></div>
              {assignment.ratePct !== null && <Progress label={assignment.assignment + ' submission rate'} value={assignment.ratePct} max={100} />}
            </div>
          ))}
        </CardContent>
      </Card>
      {admin && data && <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Campus Engagement and Resolution</CardTitle><p className="text-xs text-muted-foreground">Last 30 days</p></CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ['Event check-ins', data.engagement.eventCheckIns],
            ['Announcement reads', data.engagement.announcementsRead],
            ['Messages sent', data.engagement.messagesSent],
            ['Average ticket resolution', data.complaintSummary.avgResolutionHours === null ? '—' : data.complaintSummary.avgResolutionHours + ' hr'],
          ].map(([label, value]) => <div key={label} className="engagement-stat rounded-xl bg-muted p-4"><p className="text-xl font-extrabold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div>)}
        </CardContent>
      </Card>}
      {admin && data && data.eventRegistrationTrends.length > 0 && (
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row justify-between gap-2">
            <CardTitle>Event Participation</CardTitle>
            <Link to="/analytics" className="shrink-0 text-xs font-bold text-primary hover:underline">Full report</Link>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {data.eventRegistrationTrends.slice(0, 4).map((event, index) => (
              <div key={event.title + index} className="event-utilization space-y-2 rounded-xl bg-muted/60 p-3">
                <p className="text-sm font-bold">{event.title}</p>
                <Progress value={event.confirmed} max={event.capacity} label={event.title + ' confirmed registrations'} />
                <p className="text-xs text-muted-foreground">{event.confirmed} / {event.capacity} confirmed · {event.waitlisted} waitlisted</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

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
    queryKey: ['academics-attendance', 'dashboard'],
    queryFn: async () => (await apiRequest<{ overallPercentage: number | null; subjects: SubjectAttendance[] }>('/academics/attendance')).data,
  });

  const timetableQuery = useQuery({
    queryKey: ['academics-timetable', 'dashboard'],
    queryFn: async () => (await apiRequest<{ slots: Slot[] }>('/academics/timetable')).data,
  });

  const assignmentsQuery = useQuery({
    queryKey: ['academics-assignments', 'dashboard'],
    queryFn: async () => (await apiRequest<{ assignments: Array<{ id: string; title: string; dueDate: string; course: { code: string }; submissions: unknown[] }> }>('/academics/assignments')).data,
  });

  const announcementsQuery = useQuery({
    queryKey: ['announcements', 'dashboard'],
    queryFn: async () => (await apiRequest<{ announcements: Announcement[] }>('/announcements?limit=4')).data,
  });

  const eventsQuery = useQuery({
    queryKey: ['events', 'dashboard'],
    queryFn: async () => apiRequest<{ events: CampusEvent[] }>('/events?upcoming=true&limit=3'),
  });

  const complaintsQuery = useQuery({
    queryKey: ['complaints', 'dashboard'],
    queryFn: async () => apiRequest<{ complaints: Complaint[] }>('/complaints?active=true&limit=3'),
  });

  const resourcesQuery = useQuery({
    queryKey: ['academics-resources', 'dashboard'],
    queryFn: async () => (await apiRequest<{ resources: Array<{ id: string; title: string; category: string; course: { code: string } }> }>('/academics/resources')).data,
  });

  const activityQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/notifications?limit=15')).data,
  });

  const { data: attendance } = attendanceQuery;
  const { data: timetable } = timetableQuery;
  const { data: assignments } = assignmentsQuery;
  const { data: announcements } = announcementsQuery;
  const { data: resources } = resourcesQuery;
  const events = eventsQuery.data?.data;

  const pendingAssignments = (assignments?.assignments ?? []).filter((a) => a.submissions.length === 0)
    .sort((first, second) => Date.parse(first.dueDate) - Date.parse(second.dueDate));
  const totalAssignments = assignments?.assignments.length ?? 0;
  const completedAssignments = totalAssignments - pendingAssignments.length;


  return (
    <div className="dashboard-v2 student-dashboard space-y-6">
      <header className="student-welcome flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-primary">Student workspace</p>
          <h1 className="page-heading mt-1 lg:text-[2.1rem]">Welcome, {user?.fullName}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {[user?.studentProfile?.department.name, user?.studentProfile?.semester.name, user?.studentProfile?.rollNumber].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionLink to="/complaints?new=1" variant="outline" size="sm">Submit Complaint</ActionLink>
          <ActionLink to="/ai-assistant" size="sm" className="sm:hidden"><Sparkles size={14} /> Ask CampusAI</ActionLink>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 min-[360px]:grid-cols-2 min-[720px]:grid-cols-4">
        <Card className="metric-tile data-mint">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
              <span>Overall Attendance</span>
              <span className="metric-icon metric-icon-emerald" aria-hidden="true"><CheckCircle2 size={17} /></span>
            </div>
            {attendanceQuery.isPending ? (
              <Skeleton className="h-8 w-20 mt-2" />
            ) : (
              <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{attendanceQuery.isError || attendance?.overallPercentage == null ? '—' : attendance.overallPercentage + '%'}</p>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">{attendanceQuery.isError ? 'Attendance unavailable' : attendance?.overallPercentage === null ? 'No sessions recorded' : 'Minimum required: 75%'}</p>
          </CardContent>
        </Card>

        <Card className="metric-tile data-amber">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
              <span>Pending Assignments</span>
              <span className="metric-icon metric-icon-amber" aria-hidden="true"><ClipboardList size={17} /></span>
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{assignments && !assignmentsQuery.isError ? pendingAssignments.length : '—'}</p>
            <Link to="/academics?tab=assignments" className="text-[11px] text-primary hover:underline mt-1 inline-block">
              View coursework →
            </Link>
          </CardContent>
        </Card>

        <Card className="metric-tile data-pink">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
              <span>Active Complaints</span>
              <span className="metric-icon" aria-hidden="true"><MessageSquareWarning size={17} /></span>
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{complaintsQuery.isError ? '—' : String(complaintsQuery.data?.meta?.total ?? '—')}</p>
            <Link to="/complaints" className="text-[11px] text-primary hover:underline mt-1 inline-block">
              Track tickets →
            </Link>
          </CardContent>
        </Card>

        <Card className="metric-tile data-blue">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
              <span>Upcoming Events</span>
              <span className="metric-icon" aria-hidden="true"><CalendarDays size={17} /></span>
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{eventsQuery.isError ? '—' : String(eventsQuery.data?.meta?.total ?? '—')}</p>
            <Link to="/events" className="text-[11px] text-primary hover:underline mt-1 inline-block">
              Discover events →
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="dashboard-primary">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="course-heading">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="course-heading" className="text-lg font-extrabold tracking-tight">Your Courses</h2>
              <Link to="/academics" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">View all <ArrowRight size={13} /></Link>
            </div>
            <PanelStatus query={attendanceQuery} empty={!attendance?.subjects.length} message="No courses are linked to your enrollment." />
            <div className="course-grid">
              {attendance?.subjects.map((course) => (
                <CourseTile key={course.courseCode} name={course.courseName} code={course.courseCode}>
                  <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Attendance</span><strong className="text-foreground">{course.percentage === null ? 'No sessions' : course.percentage + '%'}</strong>
                  </div>
                  {course.percentage !== null && <Progress value={course.percentage} max={100} label={course.courseCode + ' attendance'} />}
                </CourseTile>
              ))}
            </div>
          </section>
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle>Assignment Deadlines</CardTitle>
            <Link to="/academics?tab=assignments" className="shrink-0 text-xs text-primary hover:underline">All assignments</Link>
          </CardHeader>
          <CardContent>
            <PanelStatus query={assignmentsQuery} empty={!pendingAssignments.length} message="No outstanding assignments." />
            {totalAssignments > 0 && <>
              <div className="mb-2 flex justify-between gap-2 text-xs text-muted-foreground"><span>Submitted coursework</span><strong className="text-foreground">{completedAssignments} of {totalAssignments}</strong></div>
              <Progress value={completedAssignments} max={totalAssignments} label="Coursework submitted" />
            </>}
            <div className="mt-2 divide-y">
              {pendingAssignments.slice(0, 3).map((assignment) => {
                const hours = (Date.parse(assignment.dueDate) - Date.now()) / 3_600_000;
                return <div key={assignment.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div><p className="text-sm font-semibold">{assignment.title}</p><p className="mt-1 text-xs text-muted-foreground">{assignment.course.code} · {formatDateTime(assignment.dueDate)}</p></div>
                  <Badge variant={hours < 0 ? 'danger' : hours <= 48 ? 'warning' : 'neutral'}>{hours < 0 ? 'Overdue' : hours <= 48 ? 'Due soon' : 'Upcoming'}</Badge>
                </div>;
              })}
            </div>
          </CardContent>
        </Card>
        </div>
        <aside className="min-w-0 space-y-6" aria-label="Attendance and campus assistance">
          <Card className="attendance-panel">
            <CardHeader className="flex-row items-center justify-between gap-2">
              <CardTitle>Attendance by Course</CardTitle>
              <Link to="/academics?tab=attendance" className="shrink-0 text-xs font-semibold text-primary hover:underline">Records</Link>
            </CardHeader>
            <CardContent>
              <PanelStatus query={attendanceQuery} empty={attendance?.overallPercentage == null} message="No attendance records yet." />
              {attendance && <AttendanceRing percentage={attendance.overallPercentage} subjects={attendance.subjects} />}
            </CardContent>
          </Card>
        <Card role="region" aria-labelledby="weekly-schedule-heading">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-2">
            <CardTitle id="weekly-schedule-heading" className="flex items-center gap-2"><span className="metric-icon metric-icon-emerald" aria-hidden="true"><Clock size={17} /></span>Weekly Class Schedule</CardTitle>
            <Link to="/academics?tab=timetable" className="text-xs text-primary hover:underline">Timetable</Link>
          </CardHeader>
          <CardContent>
            <PanelStatus query={timetableQuery} empty={!timetable?.slots.length} message="No scheduled classes." />
            {timetable?.slots.length ? <WeeklySchedule slots={timetable.slots} timeline /> : null}
          </CardContent>
        </Card>
          <Link to="/ai-assistant" className="assistant-card">
            <SubjectArt image="intelligence" />
            <div><Sparkles size={18} className="mb-2 text-emerald-200" /><h2>Ask CampusAI</h2><p>Find answers in campus resources.</p></div>
            <ArrowRight size={17} className="relative shrink-0" aria-hidden="true" />
          </Link>
        </aside>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Announcements */}
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-2">
            <CardTitle className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" />Announcements</CardTitle>
            <Link to="/announcements" className="text-xs text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <PanelStatus query={announcementsQuery} empty={!announcements?.announcements.length} message="No announcements to show." />
            {(announcements?.announcements ?? []).map((a) => (
              <div key={a.id} className="rounded-xl border p-3">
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
        <Card>
          <CardHeader><CardTitle>Recent Activity</CardTitle></CardHeader>
          <CardContent className="divide-y">
            <PanelStatus query={activityQuery} empty={!activityQuery.data?.notifications.length} message="No recent activity." />
            {activityQuery.data?.notifications.slice(0, 4).map((item) => (
              <div key={item.id} className="flex items-baseline justify-between gap-3 py-3 text-sm">
                {item.link ? <Link className="font-medium hover:text-primary" to={item.link}>{item.title}</Link> : <span>{item.title}</span>}
                <span className="shrink-0 text-xs text-muted-foreground">{formatDate(item.createdAt)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Events + Resources */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-2">
            <CardTitle>Upcoming Campus Events</CardTitle>
            <Link to="/events" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              Explore <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            <PanelStatus query={eventsQuery} empty={!events?.events.length} message="No upcoming events." />
            <div className="grid gap-3">
              {(events?.events ?? []).map((evt) => (
                <article key={evt.id} className="event-mini">
                  <SubjectArt image={eventVisual(evt.category)} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold">{evt.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(evt.startTime)} · {evt.location}</p>
                    <p className="mt-1 text-xs font-bold text-primary">
                      {evt.myRegistration?.status === 'REGISTERED' ? 'Registered' : evt.registeredCount + ' / ' + evt.capacity + ' registered'}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-2">
            <CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary" />Academic Resources</CardTitle>
            <Link to="/academics?tab=resources" className="text-xs text-primary hover:underline">All resources</Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <PanelStatus query={resourcesQuery} empty={!resources?.resources.length} message="No shared resources yet." />
            {(resources?.resources ?? []).slice(0, 4).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border p-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium truncate">{r.title}</p>
                  <p className="text-[11px] text-muted-foreground">{r.course.code} · {r.category}</p>
                </div>
                <ActionLink to="/academics?tab=resources" size="sm" variant="outline">Open</ActionLink>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Active Tickets</CardTitle></CardHeader>
          <CardContent className="divide-y">
            <PanelStatus query={complaintsQuery} empty={!complaintsQuery.data?.data.complaints.length} message="No active requests." />
            {complaintsQuery.data?.data.complaints.map((ticket) => (
              <Link key={ticket.id} to={'/complaints/' + ticket.id} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:text-primary">
                <span className="text-sm font-medium">{ticket.title}<small className="mt-1 block text-xs text-muted-foreground">{ticket.ticketNumber}</small></span>
                <Badge variant={ticket.isOverdue ? 'danger' : 'default'}>{ticket.status.replace(/_/g, ' ')}</Badge>
              </Link>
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
    queryKey: ['academics-assignments', 'dashboard'],
    queryFn: async () => (await apiRequest<{ assignments: Array<{ id: string; title: string; dueDate: string; course: { code: string }; submissions: Array<{ marks: number | null }> }> }>('/academics/assignments')).data,
  });

  const timetableQuery = useQuery({
    queryKey: ['academics-timetable', 'dashboard'],
    queryFn: async () => (await apiRequest<{ slots: Slot[] }>('/academics/timetable')).data,
  });

  const { data: courses } = coursesQuery;
  const { data: timetable } = timetableQuery;
  const { data: assignments } = assignmentsQuery;
  const pendingToGrade = (assignments?.assignments ?? []).reduce(
    (sum, a) => sum + a.submissions.filter((s) => s.marks === null).length,
    0
  );

  return (
    <div className="dashboard-v2 space-y-5">
      <div className="workspace-hero staff-hero flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
        <div>
          <p className="workspace-label mb-2 text-violet-200">Teaching & coursework</p>
          <h1 className="page-heading lg:text-4xl">Faculty Workspace</h1>
          <p className="mt-2 text-sm text-violet-100">
            {user?.fullName} · {user?.facultyProfile?.designation} · {user?.facultyProfile?.department.name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionLink to="/academics?tab=attendance" className="workspace-hero-action">Record Attendance</ActionLink>
          <ActionLink to="/announcements" variant="outline" className="workspace-hero-action">Announcements</ActionLink>
          <ActionLink to="/analytics" variant="outline" className="workspace-hero-action">View Analytics</ActionLink>
        </div>
      </div>

      <div className="grid gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
              <span>Assigned Courses</span>
              <span className="metric-icon metric-icon-violet" aria-hidden="true"><BookOpen size={17} /></span>
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{coursesQuery.isError ? '—' : courses?.courses.length ?? '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
              <span>Pending Submissions to Grade</span>
              <ClipboardList className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{assignments && !assignmentsQuery.isError ? pendingToGrade : '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
              <span>Weekly Teaching Slots</span>
              <Clock className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{timetableQuery.isError ? '—' : timetable?.slots.length ?? '—'}</p>
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="teaching-courses">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 id="teaching-courses" className="text-lg font-extrabold">Your Assigned Courses</h2>
          <Link to="/academics" className="text-xs font-bold text-primary hover:underline">Manage courses</Link>
        </div>
        <PanelStatus query={coursesQuery} empty={!courses?.courses.length} message="No courses assigned to you." />
        <div className="course-grid">
          {courses?.courses.map((course) => (
            <CourseTile key={course.id} name={course.name} code={course.code}>
              {course._count && <p className="text-xs text-muted-foreground">{course._count.enrollments} enrolled · {course._count.assignments} assignments</p>}
            </CourseTile>
          ))}
        </div>
      </section>

      <DashboardInsights />
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-2">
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

      <div>
        <Card>
          <CardHeader><CardTitle>Teaching Schedule</CardTitle></CardHeader>
          <CardContent className="divide-y">
            <PanelStatus query={timetableQuery} empty={!timetable?.slots.length} message="No scheduled classes." />
            {timetable?.slots.length ? <WeeklySchedule slots={timetable.slots} /> : null}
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
    <div className="dashboard-v2 space-y-5">
      <div className="workspace-hero staff-hero flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
        <div>
          <p className="workspace-label mb-2 text-violet-200">Campus operations</p>
          <h1 className="page-heading lg:text-4xl">Campus Administration Control Center</h1>
          <p className="mt-2 text-sm text-violet-100">Real-time operational overview across users, events, and grievance SLAs</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionLink to="/admin" className="workspace-hero-action"><ShieldCheck className="h-4 w-4" />Manage Campus</ActionLink>
          <ActionLink to="/analytics" variant="outline" className="workspace-hero-action">Full Analytics</ActionLink>
        </div>
      </div>

      <div className="grid gap-3 min-[360px]:grid-cols-2 min-[720px]:grid-cols-4">
        {[
          { label: 'Active Students', value: m?.totalStudents ?? 0, sub: `${m?.departmentsCount ?? 0} departments`, icon: Users, tone: 'blue' },
          { label: 'Active Faculty', value: m?.totalFaculty ?? 0, sub: `${m?.activeUsers ?? 0} total active users`, icon: BookOpen, tone: 'mint' },
          { label: 'Upcoming / Pending Events', value: `${m?.upcomingEvents ?? 0} / ${m?.pendingEvents ?? 0}`, sub: 'Pending items require review', icon: CalendarDays, tone: 'violet' },
          { label: 'Open / Resolved Complaints', value: `${m?.openComplaints ?? 0} / ${m?.resolvedComplaints ?? 0}`, sub: 'Live grievance pipeline', icon: MessageSquareWarning, tone: 'pink' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className={'metric-tile data-' + card.tone}>
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
                  <span>{card.label}</span>
                  <span className="metric-icon metric-icon-violet" aria-hidden="true"><Icon size={17} /></span>
                </div>
                {isPending ? <Skeleton className="h-8 w-24 mt-2" /> : <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{m && !overviewQuery.isError ? card.value : '—'}</p>}
                <p className="text-[11px] text-muted-foreground mt-1">{m && !overviewQuery.isError && card.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <DashboardInsights admin />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-2">
            <CardTitle>Recent Complaints</CardTitle>
            <Link to="/complaints" className="text-xs text-primary hover:underline">Manage all</Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <PanelStatus query={overviewQuery} empty={!data?.recentComplaints.length} message="No recent complaints." />
            {(data?.recentComplaints ?? []).map((c) => (
              <Link key={c.id} to={`/complaints/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 hover:bg-muted/50 transition-colors">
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
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-2">
            <CardTitle>Recent Audit Activity</CardTitle>
            <Link to="/admin" className="text-xs text-primary hover:underline">Full audit logs</Link>
          </CardHeader>
          <CardContent className="divide-y">
            <PanelStatus query={overviewQuery} empty={!data?.recentAuditLogs.length} message="No audit activity yet." />
            {(data?.recentAuditLogs ?? []).slice(0, 6).map((log) => (
              <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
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
