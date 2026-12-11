import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Select, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiDownload, apiRequest } from '@/lib/api';

interface AnalyticsPayload {
  isSeededDemoLabel: boolean;
  windowDays: number;
  departmentStats: Array<{ code: string; name: string; students: number; faculty: number; courses: number }>;
  attendanceTrend: Array<{ date: string; course: string; attendancePct: number; totalStudents: number; attendedStudents: number }>;
  complaintSummary: {
    open: number;
    resolved: number;
    avgResolutionHours: number | null;
    byCategory: Array<{ category: string; count: number }>;
  };
  eventRegistrationTrends: Array<{ title: string; capacity: number; confirmed: number; waitlisted: number }>;
  assignmentSubmissionRates: Array<{ assignment: string; submitted: number; enrolled: number; ratePct: number | null }>;
  engagement: { messagesSent: number; announcementsRead: number; eventCheckIns: number };
}

const tooltipStyle = {
  backgroundColor: 'hsl(var(--card))',
  borderColor: 'hsl(var(--input))',
  color: 'hsl(var(--foreground))',
  borderRadius: 12,
};
const axisColor = 'hsl(var(--muted-foreground))';

function ChartBody({ empty, children }: { empty: boolean; children: React.ReactNode }) {
  return (
    <CardContent className="h-64 min-w-0">
      {empty ? <p className="grid h-full place-items-center text-sm text-muted-foreground">No records for this view.</p> : children}
    </CardContent>
  );
}

export const AnalyticsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [days, setDays] = useState('30');

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['analytics-overview', days],
    queryFn: async () => (await apiRequest<AnalyticsPayload>(`/analytics/overview?days=${days}`)).data,
  });

  const attendanceByDate = new Map<string, { total: number; attended: number }>();
  for (const session of data?.attendanceTrend ?? []) {
    const day = attendanceByDate.get(session.date) ?? { total: 0, attended: 0 };
    day.total += session.totalStudents;
    day.attended += session.attendedStudents;
    attendanceByDate.set(session.date, day);
  }
  const dailyAttendance = Array.from(attendanceByDate, ([date, day]) => ({
    date,
    attendancePct: Math.round((day.attended / day.total) * 1000) / 10,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border bg-card p-5 sm:p-7 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="page-heading">Campus Analytics & Reporting</h1>
            {data?.isSeededDemoLabel && <Badge variant="neutral">Seeded Demo Data</Badge>}
          </div>
          <p className="text-xs text-muted-foreground mt-1">Track attendance, campus activity, and complaint resolution.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Reporting period" className="w-36" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </Select>
          {user?.role === 'ADMIN' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void apiDownload('/analytics/export/complaints.csv', 'campusconnect-complaints-report.csv')
                  .catch(() => toast({ title: 'Could not export complaints', variant: 'error' }));
              }}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />Export Complaints CSV
            </Button>
          )}
        </div>
      </div>

      {isError || (!isPending && !data) ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5" role="alert">
          <p className="text-sm">Analytics could not be loaded.</p>
          <Button variant="outline" onClick={() => refetch()}>Retry</Button>
        </Card>
      ) : isPending || !data ? (
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      ) : <>
        <div className="grid gap-4 min-[420px]:grid-cols-2 xl:grid-cols-5">
          <Card className="metric-tile p-4"><p className="text-xs text-muted-foreground">Open vs Resolved Tickets</p><p className="mt-2 text-2xl font-bold tabular-nums">{data.complaintSummary.open} / {data.complaintSummary.resolved}</p></Card>
          <Card className="metric-tile p-4"><p className="text-xs text-muted-foreground">Avg Resolution Time</p><p className="mt-2 text-2xl font-bold tabular-nums">{data.complaintSummary.avgResolutionHours == null ? '—' : data.complaintSummary.avgResolutionHours + ' hrs'}</p></Card>
          <Card className="metric-tile p-4"><p className="text-xs text-muted-foreground">Messages Sent ({days}d)</p><p className="mt-2 text-2xl font-bold tabular-nums">{data.engagement.messagesSent}</p></Card>
          <Card className="metric-tile p-4"><p className="text-xs text-muted-foreground">Announcement Reads</p><p className="mt-2 text-2xl font-bold tabular-nums">{data.engagement.announcementsRead}</p></Card>
          <Card className="metric-tile p-4"><p className="text-xs text-muted-foreground">Event Check-ins</p><p className="mt-2 text-2xl font-bold tabular-nums">{data.engagement.eventCheckIns}</p></Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Attendance Percentage Trend (%)</CardTitle></CardHeader>
            <ChartBody empty={!dailyAttendance.length}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart accessibilityLayer data={dailyAttendance}>
                  <CartesianGrid stroke={axisColor} strokeDasharray="3 3" opacity={0.2} />
                  <XAxis stroke={axisColor} dataKey="date" minTickGap={16} tickFormatter={(date: string) => date.slice(5)} tick={{ fontSize: 11 }} />
                  <YAxis stroke={axisColor} domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'hsl(var(--foreground))' }} />
                  <Area type="monotone" dataKey="attendancePct" name="Attendance (%)" stroke="var(--chart-primary)" fill="var(--chart-primary)" fillOpacity={0.18} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartBody>
          </Card>

          <Card>
            <CardHeader><CardTitle>Department Student & Faculty Counts</CardTitle></CardHeader>
            <ChartBody empty={!data.departmentStats.length}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart accessibilityLayer data={data.departmentStats}>
                  <CartesianGrid stroke={axisColor} strokeDasharray="3 3" opacity={0.2} />
                  <XAxis stroke={axisColor} dataKey="code" tick={{ fontSize: 11 }} />
                  <YAxis stroke={axisColor} allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'hsl(var(--foreground))' }} />
                  <Bar dataKey="students" name="Students" fill="var(--chart-primary)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="faculty" name="Faculty" fill="var(--chart-secondary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBody>
          </Card>

          <Card>
            <CardHeader><CardTitle>Complaints by Category</CardTitle></CardHeader>
            <ChartBody empty={!data.complaintSummary.byCategory.length}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart accessibilityLayer data={data.complaintSummary.byCategory}>
                  <CartesianGrid stroke={axisColor} strokeDasharray="3 3" opacity={0.2} />
                  <XAxis stroke={axisColor} dataKey="category" minTickGap={8} tickFormatter={(category: string) => category.length > 14 ? category.slice(0, 13) + "…" : category} tick={{ fontSize: 11 }} />
                  <YAxis stroke={axisColor} allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'hsl(var(--foreground))' }} />
                  <Bar dataKey="count" name="Tickets" fill="var(--chart-warning)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBody>
          </Card>

          <Card>
            <CardHeader><CardTitle>Event Registrations vs Capacity</CardTitle></CardHeader>
            <ChartBody empty={!data.eventRegistrationTrends.length}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart accessibilityLayer data={data.eventRegistrationTrends}>
                  <CartesianGrid stroke={axisColor} strokeDasharray="3 3" opacity={0.2} />
                  <XAxis stroke={axisColor} dataKey="title" tick={{ fontSize: 10 }} tickFormatter={(title: string) => title.length > 14 ? title.slice(0, 13) + "…" : title} />
                  <YAxis stroke={axisColor} allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'hsl(var(--foreground))' }} />
                  <Bar dataKey="confirmed" name="Confirmed" fill="var(--chart-primary)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="waitlisted" name="Waitlisted" fill="var(--chart-warning)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="capacity" name="Capacity" fill="var(--chart-neutral)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBody>
          </Card>
        </div>
        <Card>
          <CardHeader><CardTitle>Assignment Submissions</CardTitle></CardHeader>
          <CardContent>
            {data.assignmentSubmissionRates.length ? (
              <div className="divide-y">
                {data.assignmentSubmissionRates.map((assignment, index) => (
                  <div key={index} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                    <span className="font-medium">{assignment.assignment}</span>
                    <span className="text-muted-foreground">
                      {assignment.enrolled ? assignment.submitted + ' / ' + assignment.enrolled + ' submitted' : 'No students enrolled'}
                    </span>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-muted-foreground">No assignments for this view.</p>}
          </CardContent>
        </Card>
      </>}
    </div>
  );
};
