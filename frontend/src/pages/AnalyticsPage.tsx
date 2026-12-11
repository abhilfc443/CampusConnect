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
import { apiDownload, apiRequest } from '@/lib/api';

interface AnalyticsPayload {
  isSeededDemoLabel: boolean;
  windowDays: number;
  departmentStats: Array<{ code: string; name: string; students: number; faculty: number; courses: number }>;
  attendanceTrend: Array<{ date: string; course: string; attendancePct: number; totalStudents: number }>;
  complaintSummary: {
    open: number;
    resolved: number;
    avgResolutionHours: number;
    byCategory: Array<{ category: string; count: number }>;
  };
  eventRegistrationTrends: Array<{ title: string; capacity: number; confirmed: number; waitlisted: number }>;
  assignmentSubmissionRates: Array<{ assignment: string; submitted: number; enrolled: number; ratePct: number }>;
  engagement: { messagesSent: number; announcementsRead: number; eventCheckIns: number };
}

export const AnalyticsPage: React.FC = () => {
  const { user } = useAuth();
  const [days, setDays] = useState('30');

  const { data, isLoading } = useQuery({
    queryKey: ['analytics-overview', days],
    queryFn: async () => (await apiRequest<AnalyticsPayload>(`/analytics/overview?days=${days}`)).data,
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Campus Analytics & Reporting</h1>
            <Badge variant="neutral">Seeded Demo Data</Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">Live PostgreSQL aggregations across attendance, grievances, events, and engagement</p>
        </div>
        <div className="flex items-center gap-2">
          <Select className="w-36" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </Select>
          {user?.role === 'ADMIN' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => apiDownload('/analytics/export/complaints.csv', 'campusconnect-complaints-report.csv')}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />Export Complaints CSV
            </Button>
          )}
        </div>
      </div>

      {/* Engagement Summary */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Open vs Resolved Tickets</p><p className="text-xl font-bold mt-1">{data.complaintSummary.open} / {data.complaintSummary.resolved}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Avg Resolution Time</p><p className="text-xl font-bold mt-1">{data.complaintSummary.avgResolutionHours} hrs</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Messages Sent ({days}d)</p><p className="text-xl font-bold mt-1">{data.engagement.messagesSent}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Announcement Reads</p><p className="text-xl font-bold mt-1">{data.engagement.announcementsRead}</p></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Attendance Percentage Trend (%)</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.attendanceTrend}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="attendancePct" stroke="#4F46E5" fill="#4F46E5" fillOpacity={0.18} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Department Student & Faculty Counts</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.departmentStats}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="students" name="Students" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="faculty" name="Faculty" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Complaints by Category</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.complaintSummary.byCategory}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Tickets" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Event Registrations vs Capacity</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.eventRegistrationTrends}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="title" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="confirmed" name="Confirmed" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="capacity" name="Capacity" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
