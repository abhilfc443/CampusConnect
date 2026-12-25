import { SubjectArt, subjectVisual } from '@/components/SubjectArt';
import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Calendar, CheckCircle2, Download, FileUp, Plus } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, Label, LoadError, Select, Textarea } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiDownload, apiRequest, ApiError } from '@/lib/api';
import { DAY_NAMES, formatDate } from '@/lib/utils';

type Tab = 'courses' | 'timetable' | 'attendance' | 'assignments' | 'resources';

export const AcademicsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab = requestedTab === 'timetable' || requestedTab === 'attendance' || requestedTab === 'assignments' || requestedTab === 'resources'
    ? requestedTab
    : 'courses';
  const setTab = (tab: Tab) => setSearchParams(tab === 'courses' ? {} : { tab });

  // Faculty Attendance recording modal state
  const [attModalOpen, setAttModalOpen] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [sessionTopic, setSessionTopic] = useState('');
  const [attStatuses, setAttStatuses] = useState<Record<string, 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED'>>({});

  // Faculty Create Assignment modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDesc, setAssignDesc] = useState('');
  const [assignDue, setAssignDue] = useState('');
  const [assignCourse, setAssignCourse] = useState('');
  const [assignMax, setAssignMax] = useState('100');

  // Student Submit Assignment modal
  const [submitModalId, setSubmitModalId] = useState<string | null>(null);
  const [submitText, setSubmitText] = useState('');
  const [submitFile, setSubmitFile] = useState<File | null>(null);

  // Faculty Grade modal
  const [gradeTarget, setGradeTarget] = useState<{ id: string; studentName: string; maxMarks: number } | null>(null);
  const [gradeMarks, setGradeMarks] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');

  // Resource Upload modal
  const [resModalOpen, setResModalOpen] = useState(false);
  const [resCourseId, setResCourseId] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resCategory, setResCategory] = useState('Lecture Notes');
  const [resFile, setResFile] = useState<File | null>(null);

  const isStaff = user?.role === 'FACULTY' || user?.role === 'ADMIN';

  const { data: coursesData, isError: coursesFailed, refetch: retryCourses } = useQuery({
    queryKey: ['academics-courses'],
    queryFn: async () =>
      (
        await apiRequest<{
          courses: Array<{
            id: string;
            code: string;
            name: string;
            credits: number;
            description?: string;
            department: { code: string; name: string };
            semester: { name: string };
          }>;
        }>('/academics/courses')
      ).data,
  });

  const { data: timetableData, isError: timetableFailed, refetch: retryTimetable } = useQuery({
    queryKey: ['academics-timetable'],
    queryFn: async () =>
      (
        await apiRequest<{
          slots: Array<{
            id: string;
            dayOfWeek: number;
            startTime: string;
            endTime: string;
            room: string;
            course: { code: string; name: string };
            faculty: { user: { fullName: string } };
          }>;
        }>('/academics/timetable')
      ).data,
  });

  const { data: attendanceData, isError: attendanceFailed, refetch: retryAttendance } = useQuery({
    queryKey: ['academics-attendance'],
    queryFn: async () =>
      (
        await apiRequest<{
          overallPercentage?: number | null;
          subjects?: Array<{
            courseId: string;
            courseCode: string;
            courseName: string;
            totalSessions: number;
            attendedSessions: number;
            percentage: number | null;
            records: Array<{ id: string; date: string; topic?: string; status: string }>;
          }>;
          sessions?: Array<{
            id: string;
            date: string;
            topic?: string;
            course: { id: string; code: string; name: string };
            records: Array<{ id: string; status: string; student: { rollNumber: string; user: { fullName: string } } }>;
          }>;
        }>('/academics/attendance')
      ).data,
  });

  const { data: courseStudents } = useQuery({
    queryKey: ['course-students', selectedCourseId],
    queryFn: async () =>
      (
        await apiRequest<{
          students: Array<{ studentProfileId: string; fullName: string; rollNumber: string }>;
        }>(`/academics/courses/${selectedCourseId}/students`)
      ).data,
    enabled: Boolean(selectedCourseId && isStaff),
  });

  const { data: assignmentsData, isError: assignmentsFailed, refetch: retryAssignments } = useQuery({
    queryKey: ['academics-assignments'],
    queryFn: async () =>
      (
        await apiRequest<{
          assignments: Array<{
            id: string;
            title: string;
            description: string;
            dueDate: string;
            maxMarks: number;
            course: { id: string; code: string; name: string };
            submissions: Array<{
              id: string;
              content: string;
              marks: number | null;
              feedback?: string | null;
              attachmentUrl?: string | null;
              fileName?: string | null;
              submittedAt: string;
              student?: { user: { fullName: string } };
            }>;
          }>;
        }>('/academics/assignments')
      ).data,
  });

  const { data: resourcesData, isError: resourcesFailed, refetch: retryResources } = useQuery({
    queryKey: ['academics-resources'],
    queryFn: async () =>
      (
        await apiRequest<{
          resources: Array<{
            id: string;
            title: string;
            description?: string;
            category: string;
            fileUrl: string;
            fileName: string;
            course: { code: string; name: string };
            uploadedBy: { user: { fullName: string } };
          }>;
        }>('/academics/resources')
      ).data,
  });

  const recordAttendanceMutation = useMutation({
    mutationFn: async () => {
      const students = courseStudents?.students ?? [];
      return apiRequest('/academics/attendance/sessions', {
        method: 'POST',
        body: JSON.stringify({
          courseId: selectedCourseId,
          topic: sessionTopic || 'Regular Lecture',
          records: students.map((s) => ({
            studentId: s.studentProfileId,
            status: attStatuses[s.studentProfileId] || 'PRESENT',
          })),
        }),
      });
    },
    onSuccess: () => {
      toast({ title: 'Attendance session recorded', variant: 'success' });
      setAttModalOpen(false);
      setSessionTopic('');
      queryClient.invalidateQueries({ queryKey: ['academics-attendance'] });
    },
    onError: (e: Error) => toast({ title: 'Failed to save attendance', description: e.message, variant: 'error' }),
  });

  const createAssignMutation = useMutation({
    mutationFn: () =>
      apiRequest('/academics/assignments', {
        method: 'POST',
        body: JSON.stringify({
          courseId: assignCourse,
          title: assignTitle,
          description: assignDesc,
          dueDate: new Date(assignDue).toISOString(),
          maxMarks: Number(assignMax),
        }),
      }),
    onSuccess: () => {
      toast({ title: 'Assignment published', variant: 'success' });
      setAssignModalOpen(false);
      setAssignTitle('');
      setAssignDesc('');
      queryClient.invalidateQueries({ queryKey: ['academics-assignments'] });
    },
    onError: (e: Error) => toast({ title: 'Error creating assignment', description: e.message, variant: 'error' }),
  });

  const submitAssignMutation = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('content', submitText);
      if (submitFile) fd.append('file', submitFile);
      return apiRequest(`/academics/assignments/${submitModalId}/submit`, {
        method: 'POST',
        body: fd,
      });
    },
    onSuccess: () => {
      toast({ title: 'Assignment submitted successfully', variant: 'success' });
      setSubmitModalId(null);
      setSubmitText('');
      setSubmitFile(null);
      queryClient.invalidateQueries({ queryKey: ['academics-assignments'] });
    },
    onError: (e: Error) => toast({ title: 'Submission failed', description: e.message, variant: 'error' }),
  });

  const gradeMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/academics/submissions/${gradeTarget?.id}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({ marks: Number(gradeMarks), feedback: gradeFeedback }),
      }),
    onSuccess: () => {
      toast({ title: 'Submission graded', variant: 'success' });
      setGradeTarget(null);
      setGradeMarks('');
      setGradeFeedback('');
      queryClient.invalidateQueries({ queryKey: ['academics-assignments'] });
    },
    onError: (e: Error) => toast({ title: 'Grading failed', description: e.message, variant: 'error' }),
  });

  const uploadResourceMutation = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('courseId', resCourseId);
      fd.append('title', resTitle);
      fd.append('category', resCategory);
      if (resFile) fd.append('file', resFile);
      return apiRequest('/academics/resources', { method: 'POST', body: fd });
    },
    onSuccess: () => {
      toast({ title: 'Learning resource uploaded', variant: 'success' });
      setResModalOpen(false);
      setResTitle('');
      setResFile(null);
      queryClient.invalidateQueries({ queryKey: ['academics-resources'] });
    },
    onError: (e: Error) => toast({ title: 'Upload failed', description: e.message, variant: 'error' }),
  });

  const courses = coursesData?.courses ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-heading">Academics & Coursework</h1>
          <p className="text-xs text-muted-foreground mt-1">Courses, weekly timetable, attendance tracking, assignments, and resources</p>
        </div>
        {isStaff && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => {
                if (!selectedCourseId && courses[0]) setSelectedCourseId(courses[0].id);
                setAttModalOpen(true);
              }}
              className="gap-1.5"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />Record Attendance
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (!assignCourse && courses[0]) setAssignCourse(courses[0].id);
                setAssignModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />New Assignment
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (!resCourseId && courses[0]) setResCourseId(courses[0].id);
                setResModalOpen(true);
              }}
              className="gap-1.5"
            >
              <FileUp className="h-3.5 w-3.5" />Upload Resource
            </Button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border bg-card p-2">
        {(
          [
            ['courses', 'Courses'],
            ['timetable', 'Timetable'],
            ['attendance', 'Attendance'],
            ['assignments', 'Assignments'],
            ['resources', 'Resources'],
          ] as const
        ).map(([key, label]) => (
          <Button key={key} size="sm" aria-pressed={tab === key} variant={tab === key ? 'default' : 'ghost'} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === 'courses' && coursesFailed && <LoadError title="Could not load courses." retry={retryCourses} />}
      {tab === 'courses' && !coursesFailed && (
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map((c) => (
            <Card key={c.id} className={`module-art course-module-art data-${subjectVisual(c.name).tone}`}>
              <SubjectArt image={subjectVisual(c.name).image} />
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="default">{c.code}</Badge>
                  <span className="text-xs text-muted-foreground">{c.credits} Credits</span>
                </div>
                <CardTitle className="mt-2 text-base">{c.name}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-2">
                <p>{c.description || 'Core departmental curriculum course.'}</p>
                <p className="font-medium text-foreground">{c.department.name} · {c.semester.name}</p>
              </CardContent>
            </Card>
          ))}
          {courses.length === 0 && (
            <EmptyState icon={<BookOpen className="h-5 w-5" />} title="No courses found" description="No course enrollments or assignments are linked to your profile yet." />
          )}
        </div>
      )}

      {tab === 'timetable' && timetableFailed && <LoadError title="Could not load timetable." retry={retryTimetable} />}
      {tab === 'timetable' && !timetableFailed && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Calendar className="h-4 w-4 text-primary" />Weekly Timetable</CardTitle></CardHeader>
          <CardContent className="divide-y">
            {(timetableData?.slots ?? []).map((s) => (
              <div key={s.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-foreground">{DAY_NAMES[s.dayOfWeek]}</span> ·{' '}
                  <span className="font-medium">{s.course.code} — {s.course.name}</span>
                  <p className="text-muted-foreground mt-0.5">Instructor: {s.faculty.user.fullName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{s.startTime} – {s.endTime}</Badge>
                  <Badge variant="default">{s.room}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'attendance' && attendanceFailed && <LoadError title="Could not load attendance." retry={retryAttendance} />}
      {tab === 'attendance' && !attendanceFailed && (
        <div className="space-y-4">
          {user?.role === 'STUDENT' && attendanceData?.subjects ? (
            <>
              <Card className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Cumulative Attendance</p>
                  <p className="text-2xl font-bold mt-1">{attendanceData.overallPercentage == null ? '—' : `${attendanceData.overallPercentage}%`}</p>
                </div>
                {attendanceData.overallPercentage == null ? <Badge variant="neutral">No sessions recorded</Badge> : (
                  <Badge variant={attendanceData.overallPercentage >= 75 ? 'success' : 'danger'}>
                    {attendanceData.overallPercentage >= 75 ? 'Eligible (≥75%)' : 'Below 75% Threshold'}
                  </Badge>
                )}
              </Card>
              <div className="grid gap-4 md:grid-cols-2">
                {attendanceData.subjects.map((sub) => (
                  <Card key={sub.courseId} className="p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold">{sub.courseCode} · {sub.courseName}</p>
                        <p className="text-xs text-muted-foreground">{sub.attendedSessions} / {sub.totalSessions} sessions attended</p>
                      </div>
                      {sub.percentage == null ? <Badge variant="neutral">No sessions recorded</Badge> : (
                        <Badge variant={sub.percentage >= 75 ? 'success' : 'danger'}>{sub.percentage}%</Badge>
                      )}
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${sub.percentage ?? 0}%` }} />
                    </div>
                  </Card>
                ))}
              </div>
            </>
          ) : user?.role === 'STUDENT' ? (
            <Card className="p-5 text-sm text-muted-foreground">Attendance records are currently unavailable.</Card>
          ) : (
            <div className="space-y-4">
              {courses.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium">Export Attendance CSV:</span>
                  {courses.map((c) => (
                    <Button
                      key={c.id}
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        apiDownload(`/academics/attendance/export/${c.id}`, `${c.code}-attendance.csv`).catch((err: ApiError) =>
                          toast({ title: 'Export failed', description: err.message, variant: 'error' })
                        )
                      }
                      className="gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" />{c.code}
                    </Button>
                  ))}
                </div>
              )}
              <div className="space-y-3">
                {(attendanceData?.sessions ?? []).map((sess) => (
                  <Card key={sess.id} className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm font-semibold">{sess.course.code} — {sess.topic || 'Class Session'}</p>
                      <span className="text-xs text-muted-foreground">{formatDate(sess.date)}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sess.records.map((r) => (
                        <Badge
                          key={r.id}
                          variant={r.status === 'PRESENT' ? 'success' : r.status === 'ABSENT' ? 'danger' : 'warning'}
                        >
                          {r.student.rollNumber}: {r.status}
                        </Badge>
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'assignments' && assignmentsFailed && <LoadError title="Could not load assignments." retry={retryAssignments} />}
      {tab === 'assignments' && !assignmentsFailed && (
        <div className="space-y-4">
          {(assignmentsData?.assignments ?? []).map((a) => {
            const mySub = user?.role === 'STUDENT' ? a.submissions[0] : undefined;
            return (
              <Card key={a.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="default">{a.course.code}</Badge>
                      <span className="text-xs text-muted-foreground">Max {a.maxMarks} marks · Due {formatDate(a.dueDate)}</span>
                    </div>
                    <h3 className="text-base font-semibold mt-1">{a.title}</h3>
                  </div>
                  {user?.role === 'STUDENT' && (
                    mySub ? (
                      <Badge variant={mySub.marks !== null ? 'success' : 'neutral'}>
                        {mySub.marks !== null ? `Graded: ${mySub.marks}/${a.maxMarks}` : 'Submitted'}
                      </Badge>
                    ) : (
                      <Button size="sm" onClick={() => setSubmitModalId(a.id)}>Submit Work</Button>
                    )
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{a.description}</p>

                {mySub?.feedback && (
                  <div className="rounded-lg bg-muted/60 p-3 text-xs">
                    <span className="font-semibold">Faculty Feedback:</span> {mySub.feedback}
                  </div>
                )}

                {isStaff && a.submissions.length > 0 && (
                  <div className="border-t pt-3 space-y-2">
                    <p className="text-xs font-semibold">Student Submissions ({a.submissions.length})</p>
                    {a.submissions.map((sub) => (
                      <div key={sub.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border p-3 text-xs">
                        <div>
                          <p className="font-semibold">{sub.student?.user.fullName || 'Student'}</p>
                          <p className="text-muted-foreground mt-0.5">{sub.content}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {sub.attachmentUrl && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => apiDownload(sub.attachmentUrl!.replace('/api/v1', ''), sub.fileName || 'submission')}
                            >
                              File
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={sub.marks !== null ? 'outline' : 'default'}
                            onClick={() => {
                              setGradeTarget({ id: sub.id, studentName: sub.student?.user.fullName || 'Student', maxMarks: a.maxMarks });
                              setGradeMarks(sub.marks !== null ? String(sub.marks) : '');
                              setGradeFeedback(sub.feedback || '');
                            }}
                          >
                            {sub.marks !== null ? `${sub.marks}/${a.maxMarks}` : 'Grade'}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'resources' && resourcesFailed && <LoadError title="Could not load resources." retry={retryResources} />}
      {tab === 'resources' && !resourcesFailed && (
        <div className="grid gap-4 md:grid-cols-2">
          {(resourcesData?.resources ?? []).map((r) => (
            <Card key={r.id} className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant="default">{r.course.code}</Badge>
                  <Badge variant="neutral">{r.category}</Badge>
                </div>
                <p className="text-sm font-semibold truncate">{r.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Uploaded by {r.uploadedBy.user.fullName} · {r.fileName}</p>
              </div>
              {r.fileUrl.startsWith('/api/v1/files/') && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => apiDownload(r.fileUrl.replace('/api/v1', ''), r.fileName)}
                >
                  <Download className="h-3.5 w-3.5" />
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Attendance Recording Modal */}
      <Modal open={attModalOpen} onOpenChange={setAttModalOpen} title="Record Attendance Session">
        <div className="space-y-4">
          <div>
            <Label htmlFor="att-course">Course</Label>
            <Select id="att-course" value={selectedCourseId} onChange={(e) => setSelectedCourseId(e.target.value)}>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="att-topic">Session Topic</Label>
            <Input id="att-topic" placeholder="e.g. Raft Log Replication" value={sessionTopic} onChange={(e) => setSessionTopic(e.target.value)} />
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto border rounded-lg p-3">
            {(courseStudents?.students ?? []).map((s) => (
              <div key={s.studentProfileId} className="flex items-center justify-between text-xs">
                <span><strong>{s.rollNumber}</strong> · {s.fullName}</span>
                <Select
                  className="w-32 h-8 text-xs"
                  aria-label={`Attendance for ${s.fullName}`}
                  value={attStatuses[s.studentProfileId] || 'PRESENT'}
                  onChange={(e) =>
                    setAttStatuses((prev) => ({
                      ...prev,
                      [s.studentProfileId]: e.target.value as 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED',
                    }))
                  }
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="ABSENT">ABSENT</option>
                  <option value="LATE">LATE</option>
                  <option value="EXCUSED">EXCUSED</option>
                </Select>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAttModalOpen(false)}>Cancel</Button>
            <Button onClick={() => recordAttendanceMutation.mutate()} disabled={recordAttendanceMutation.isPending}>
              Save Attendance
            </Button>
          </div>
        </div>
      </Modal>

      {/* New Assignment Modal */}
      <Modal open={assignModalOpen} onOpenChange={setAssignModalOpen} title="Publish Assignment">
        <div className="space-y-3">
          <div>
            <Label htmlFor="academicspage-course-1">Course</Label>
            <Select id="academicspage-course-1" value={assignCourse} onChange={(e) => setAssignCourse(e.target.value)}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
            </Select>
          </div>
          <div><Label htmlFor="academicspage-title-1">Title</Label><Input id="academicspage-title-1" value={assignTitle} onChange={(e) => setAssignTitle(e.target.value)} /></div>
          <div><Label htmlFor="academicspage-description-1">Description</Label><Textarea id="academicspage-description-1" value={assignDesc} onChange={(e) => setAssignDesc(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="academicspage-due-date-1">Due Date</Label><Input id="academicspage-due-date-1" type="datetime-local" value={assignDue} onChange={(e) => setAssignDue(e.target.value)} /></div>
            <div><Label htmlFor="academicspage-max-marks-1">Max Marks</Label><Input id="academicspage-max-marks-1" type="number" value={assignMax} onChange={(e) => setAssignMax(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAssignModalOpen(false)}>Cancel</Button>
            <Button onClick={() => createAssignMutation.mutate()} disabled={createAssignMutation.isPending}>Publish</Button>
          </div>
        </div>
      </Modal>

      {/* Student Submit Assignment Modal */}
      <Modal open={Boolean(submitModalId)} onOpenChange={(o) => !o && setSubmitModalId(null)} title="Submit Assignment">
        <div className="space-y-3">
          <div><Label htmlFor="academicspage-submission-notes-links-1">Submission Notes / Links</Label><Textarea id="academicspage-submission-notes-links-1" value={submitText} onChange={(e) => setSubmitText(e.target.value)} placeholder="Describe your solution or repository notes..." /></div>
          <div><Label htmlFor="academicspage-attachment-optional-1">Attachment (optional)</Label><Input id="academicspage-attachment-optional-1" type="file" onChange={(e) => setSubmitFile(e.target.files?.[0] || null)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSubmitModalId(null)}>Cancel</Button>
            <Button onClick={() => submitAssignMutation.mutate()} disabled={submitAssignMutation.isPending}>Submit</Button>
          </div>
        </div>
      </Modal>

      {/* Grade Modal */}
      <Modal open={Boolean(gradeTarget)} onOpenChange={(o) => !o && setGradeTarget(null)} title={`Grade Submission · ${gradeTarget?.studentName}`}>
        <div className="space-y-3">
          <div><Label htmlFor="grade-marks">Marks (Max {gradeTarget?.maxMarks})</Label><Input id="grade-marks" type="number" value={gradeMarks} onChange={(e) => setGradeMarks(e.target.value)} /></div>
          <div><Label htmlFor="academicspage-feedback-1">Feedback</Label><Textarea id="academicspage-feedback-1" value={gradeFeedback} onChange={(e) => setGradeFeedback(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setGradeTarget(null)}>Cancel</Button>
            <Button onClick={() => gradeMutation.mutate()} disabled={gradeMutation.isPending}>Save Grade</Button>
          </div>
        </div>
      </Modal>

      {/* Upload Resource Modal */}
      <Modal open={resModalOpen} onOpenChange={setResModalOpen} title="Upload Academic Resource">
        <div className="space-y-3">
          <div>
            <Label htmlFor="academicspage-course-2">Course</Label>
            <Select id="academicspage-course-2" value={resCourseId} onChange={(e) => setResCourseId(e.target.value)}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
            </Select>
          </div>
          <div><Label htmlFor="academicspage-resource-title-1">Resource Title</Label><Input id="academicspage-resource-title-1" value={resTitle} onChange={(e) => setResTitle(e.target.value)} /></div>
          <div><Label htmlFor="academicspage-category-1">Category</Label><Input id="academicspage-category-1" value={resCategory} onChange={(e) => setResCategory(e.target.value)} /></div>
          <div><Label htmlFor="academicspage-file-1">File</Label><Input id="academicspage-file-1" type="file" onChange={(e) => setResFile(e.target.files?.[0] || null)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setResModalOpen(false)}>Cancel</Button>
            <Button onClick={() => uploadResourceMutation.mutate()} disabled={uploadResourceMutation.isPending}>Upload</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
