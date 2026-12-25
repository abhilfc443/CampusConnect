import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/lib/api';
import { DAY_NAMES, formatDateTime } from '@/lib/utils';
import type { Department, Role, Semester, User } from '@/types';

type AdminTab = 'users' | 'departments' | 'courses' | 'timetable' | 'kb' | 'settings';

export const AdminPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AdminTab>('users');

  // Users filter & pagination
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);

  // Invite/Create User Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [uEmail, setUEmail] = useState('');
  const [uName, setUName] = useState('');
  const [uRole, setURole] = useState<Role>('STUDENT');
  const [uRoll, setURoll] = useState('');
  const [uEmp, setUEmp] = useState('');
  const [uDept, setUDept] = useState('');
  const [uSem, setUSem] = useState('');
  const [uDesig, setUDesig] = useState('Assistant Professor');
  const [createdInvite, setCreatedInvite] = useState<string | null>(null);

  // Confirm Deactivate User
  const [deactivateTarget, setDeactivateTarget] = useState<User | null>(null);

  // Department Modal
  const [deptOpen, setDeptOpen] = useState(false);
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptHod, setDeptHod] = useState('');

  // Course Modal
  const [courseOpen, setCourseOpen] = useState(false);
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cCredits, setCCredits] = useState('4');
  const [cDept, setCDept] = useState('');
  const [cSem, setCSem] = useState('');

  // KB Modal
  const [kbOpen, setKbOpen] = useState(false);
  const [kbTitle, setKbTitle] = useState('');
  const [kbCat, setKbCat] = useState('Academics');
  const [kbContent, setKbContent] = useState('');
  const [kbRoles, setKbRoles] = useState<Role[]>(['STUDENT', 'FACULTY', 'ADMIN']);

  // Timetable Modal
  const [slotOpen, setSlotOpen] = useState(false);
  const [slotCourseId, setSlotCourseId] = useState('');
  const [slotFacultyId, setSlotFacultyId] = useState('');
  const [slotDay, setSlotDay] = useState('1');
  const [slotStart, setSlotStart] = useState('10:00');
  const [slotEnd, setSlotEnd] = useState('11:00');
  const [slotRoom, setSlotRoom] = useState('CS-101');

  const { data: usersData } = useQuery({
    queryKey: ['admin-users', search, roleFilter, page],
    queryFn: async () => {
      const q = new URLSearchParams({ page: String(page), limit: '10' });
      if (search) q.set('search', search);
      if (roleFilter) q.set('role', roleFilter);
      return apiRequest<{ users: User[] }>(`/admin/users?${q.toString()}`);
    },
  });

  const { data: deptsData } = useQuery({
    queryKey: ['admin-departments'],
    queryFn: async () => (await apiRequest<{ departments: Department[] }>('/admin/departments')).data,
  });

  const { data: semsData } = useQuery({
    queryKey: ['admin-semesters'],
    queryFn: async () => (await apiRequest<{ semesters: Semester[] }>('/admin/semesters')).data,
  });

  const { data: coursesData } = useQuery({
    queryKey: ['admin-courses'],
    queryFn: async () =>
      (
        await apiRequest<{
          courses: Array<{
            id: string;
            code: string;
            name: string;
            credits: number;
            department: { code: string };
            semester: { name: string };
            _count: { enrollments: number };
          }>;
        }>('/admin/courses')
      ).data,
  });

  const { data: timetableData } = useQuery({
    queryKey: ['admin-timetable'],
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
        }>('/admin/timetable')
      ).data,
  });

  const { data: kbData } = useQuery({
    queryKey: ['admin-kb'],
    queryFn: async () =>
      (
        await apiRequest<{
          documents: Array<{ id: string; title: string; category: string; allowedRoles: Role[]; _count: { chunks: number } }>;
        }>('/ai/knowledge-base')
      ).data,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () =>
      (await apiRequest<{ settings: Array<{ id: string; key: string; value: string; description?: string }> }>('/admin/settings')).data,
  });

  const { data: auditData } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: async () =>
      (
        await apiRequest<{
          logs: Array<{ id: string; action: string; entityType: string; createdAt: string; actor?: { fullName: string; email: string } | null }>;
        }>('/admin/audit-logs?limit=20')
      ).data,
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ user: User; activationPath?: string }>('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          email: uEmail,
          fullName: uName,
          role: uRole,
          ...(uRole === 'STUDENT' ? { rollNumber: uRoll, departmentId: uDept, semesterId: uSem } : {}),
          ...(uRole === 'FACULTY' ? { employeeId: uEmp, departmentId: uDept, designation: uDesig } : {}),
        }),
      }),
    onSuccess: (res) => {
      toast({ title: 'User provisioned with invitation token', variant: 'success' });
      setCreatedInvite(res.data.activationPath || null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (e: Error) => toast({ title: 'Failed to create user', description: e.message, variant: 'error' }),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'DEACTIVATED' }) =>
      apiRequest(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      toast({ title: 'User status updated', variant: 'success' });
      setDeactivateTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (e: Error) => toast({ title: 'Update failed', description: e.message, variant: 'error' }),
  });

  const createDeptMutation = useMutation({
    mutationFn: () =>
      apiRequest('/admin/departments', { method: 'POST', body: JSON.stringify({ code: deptCode, name: deptName, hodName: deptHod }) }),
    onSuccess: () => {
      toast({ title: 'Department created', variant: 'success' });
      setDeptOpen(false);
      setDeptCode('');
      setDeptName('');
      queryClient.invalidateQueries({ queryKey: ['admin-departments'] });
    },
    onError: (e: Error) => toast({ title: 'Create failed', description: e.message, variant: 'error' }),
  });

  const createCourseMutation = useMutation({
    mutationFn: () =>
      apiRequest('/admin/courses', {
        method: 'POST',
        body: JSON.stringify({ code: cCode, name: cName, credits: Number(cCredits), departmentId: cDept, semesterId: cSem }),
      }),
    onSuccess: () => {
      toast({ title: 'Course created', variant: 'success' });
      setCourseOpen(false);
      setCCode('');
      setCName('');
      queryClient.invalidateQueries({ queryKey: ['admin-courses'] });
    },
    onError: (e: Error) => toast({ title: 'Course creation failed', description: e.message, variant: 'error' }),
  });

  const createSlotMutation = useMutation({
    mutationFn: () =>
      apiRequest('/admin/timetable', {
        method: 'POST',
        body: JSON.stringify({
          courseId: slotCourseId,
          facultyId: slotFacultyId,
          dayOfWeek: Number(slotDay),
          startTime: slotStart,
          endTime: slotEnd,
          room: slotRoom,
        }),
      }),
    onSuccess: () => {
      toast({ title: 'Timetable slot added', variant: 'success' });
      setSlotOpen(false);
      queryClient.invalidateQueries({ queryKey: ['admin-timetable'] });
    },
    onError: (e: Error) => toast({ title: 'Slot creation failed', description: e.message, variant: 'error' }),
  });

  const deleteSlotMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/timetable/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-timetable'] }),
  });

  const createKbMutation = useMutation({
    mutationFn: () =>
      apiRequest('/ai/knowledge-base', {
        method: 'POST',
        body: JSON.stringify({ title: kbTitle, category: kbCat, content: kbContent, allowedRoles: kbRoles }),
      }),
    onSuccess: () => {
      toast({ title: 'Knowledge-base document indexed for CampusAI', variant: 'success' });
      setKbOpen(false);
      setKbTitle('');
      setKbContent('');
      queryClient.invalidateQueries({ queryKey: ['admin-kb'] });
    },
    onError: (e: Error) => toast({ title: 'KB indexing failed', description: e.message, variant: 'error' }),
  });

  const deleteKbMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/ai/knowledge-base/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-kb'] }),
  });

  const saveSettingMutation = useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      apiRequest('/admin/settings', { method: 'PUT', body: JSON.stringify({ key, value }) }),
    onSuccess: () => {
      toast({ title: 'Campus setting saved', variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
    },
  });

  const departments = deptsData?.departments ?? [];
  const semesters = semsData?.semesters ?? [];
  const users = usersData?.data.users ?? [];
  const totalPages = Number(usersData?.meta?.totalPages || 1);
  const facultyUsers = users.filter((u) => u.facultyProfile);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-heading flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />Campus Administration
        </h1>
        <p className="text-xs text-muted-foreground mt-1">Manage users, departments, courses, timetables, CampusAI knowledge base, and audit logs</p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b pb-3">
        {(
          [
            ['users', 'Users & Invites'],
            ['departments', 'Departments & Semesters'],
            ['courses', 'Courses'],
            ['timetable', 'Timetable'],
            ['kb', 'CampusAI Knowledge Base'],
            ['settings', 'Settings & Audit Logs'],
          ] as const
        ).map(([k, label]) => (
          <Button key={k} size="sm" aria-pressed={tab === k} variant={tab === k ? 'default' : 'ghost'} onClick={() => setTab(k)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative w-60">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input aria-label="Search users" className="pl-9" placeholder="Search name, email, roll no..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
              </div>
              <Select aria-label="Filter users by role" className="w-36" value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}>
                <option value="">All Roles</option>
                <option value="STUDENT">Student</option>
                <option value="FACULTY">Faculty</option>
                <option value="ADMIN">Admin</option>
              </Select>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setCreatedInvite(null);
                if (!uDept && departments[0]) setUDept(departments[0].id);
                if (!uSem && semesters[0]) setUSem(semesters[0].id);
                setUserModalOpen(true);
              }}
              className="gap-1.5"
            >
              <UserPlus className="h-3.5 w-3.5" />Invite User
            </Button>
          </div>

          <Card role="region" aria-label="Campus users table" tabIndex={0} className="mocha-table overflow-x-auto">
            <table aria-label="Campus users" className="w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Profile ID / Dept</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{u.fullName}</p>
                      <p className="text-muted-foreground">{u.email}</p>
                    </td>
                    <td className="px-4 py-3"><Badge variant="default">{u.role}</Badge></td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {u.studentProfile
                        ? `${u.studentProfile.rollNumber} · ${u.studentProfile.department.code}`
                        : u.facultyProfile
                        ? `${u.facultyProfile.employeeId} · ${u.facultyProfile.department.code}`
                        : 'Administration'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={u.status === 'ACTIVE' ? 'success' : u.status === 'PENDING' ? 'warning' : 'danger'}>
                        {u.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.status === 'ACTIVE' ? (
                        <Button size="sm" variant="outline" onClick={() => setDeactivateTarget(u)}>Deactivate</Button>
                      ) : u.status === 'DEACTIVATED' ? (
                        <Button size="sm" variant="outline" onClick={() => toggleStatusMutation.mutate({ id: u.id, status: 'ACTIVE' })}>Reactivate</Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">Awaiting invite</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        </div>
      )}

      {tab === 'departments' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setDeptOpen(true)} className="gap-1.5"><Plus className="h-3.5 w-3.5" />Add Department</Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {departments.map((d) => (
              <Card key={d.id} className="p-4">
                <div className="flex items-center justify-between">
                  <Badge variant="default">{d.code}</Badge>
                  <span className="text-xs text-muted-foreground">HOD: {d.hodName || 'TBD'}</span>
                </div>
                <h3 className="text-sm font-semibold mt-2">{d.name}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {d._count?.students ?? 0} students · {d._count?.faculty ?? 0} faculty · {d._count?.courses ?? 0} courses
                </p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'courses' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={() => {
                if (!cDept && departments[0]) setCDept(departments[0].id);
                if (!cSem && semesters[0]) setCSem(semesters[0].id);
                setCourseOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />Add Course
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {(coursesData?.courses ?? []).map((c) => (
              <Card key={c.id} className="p-4">
                <div className="flex items-center justify-between">
                  <Badge variant="default">{c.code}</Badge>
                  <span className="text-xs text-muted-foreground">{c.credits} credits</span>
                </div>
                <h3 className="text-sm font-semibold mt-2">{c.name}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {c.department.code} · {c.semester.name} · {c._count.enrollments} enrolled
                </p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'timetable' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={() => {
                if (!slotCourseId && coursesData?.courses[0]) setSlotCourseId(coursesData.courses[0].id);
                if (!slotFacultyId && facultyUsers[0]?.facultyProfile) setSlotFacultyId(facultyUsers[0].facultyProfile.id);
                setSlotOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />Add Slot
            </Button>
          </div>
          <Card className="divide-y">
            {(timetableData?.slots ?? []).map((s) => (
              <div key={s.id} className="p-3.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">{DAY_NAMES[s.dayOfWeek]}</span> · {s.course.code} ({s.course.name}) · {s.faculty.user.fullName}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{s.startTime}–{s.endTime} ({s.room})</Badge>
                  <Button size="sm" variant="ghost" onClick={() => deleteSlotMutation.mutate(s.id)} aria-label="Delete slot">
                    <Trash2 className="h-3.5 w-3.5 text-red-600" />
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'kb' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-muted-foreground">Documents here are chunked and indexed for CampusAI with role-based access enforcement.</p>
            <Button size="sm" onClick={() => setKbOpen(true)} className="gap-1.5"><Plus className="h-3.5 w-3.5" />Add KB Document</Button>
          </div>
          <div className="space-y-3">
            {(kbData?.documents ?? []).map((d) => (
              <Card key={d.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{d.title}</p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    <Badge variant="neutral">{d.category}</Badge>
                    <Badge variant="default">{d._count.chunks} chunks</Badge>
                    {d.allowedRoles.map((r) => <Badge key={r} variant="success">{r}</Badge>)}
                  </div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => deleteKbMutation.mutate(d.id)} aria-label="Delete document">
                  <Trash2 className="h-4 w-4 text-red-600" />
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Campus Configuration</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {(settingsData?.settings ?? []).map((s) => (
                <SettingRow key={s.id} settingKey={s.key} initialValue={s.value} description={s.description} onSave={(val) => saveSettingMutation.mutate({ key: s.key, value: val })} />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Security & Audit Logs</CardTitle></CardHeader>
            <CardContent className="divide-y max-h-96 overflow-y-auto">
              {(auditData?.logs ?? []).map((l) => (
                <div key={l.id} className="py-2.5 text-xs flex justify-between gap-3">
                  <div>
                    <p className="font-semibold">{l.action} · {l.entityType}</p>
                    <p className="text-muted-foreground">{l.actor?.fullName || 'System'}</p>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">{formatDateTime(l.createdAt)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Invite User Modal */}
      <Modal open={userModalOpen} onOpenChange={setUserModalOpen} title="Provision / Invite User">
        <div className="space-y-3">
          <div><Label htmlFor="adminpage-full-name-1">Full Name</Label><Input id="adminpage-full-name-1" value={uName} onChange={(e) => setUName(e.target.value)} /></div>
          <div><Label htmlFor="adminpage-email-1">Email</Label><Input id="adminpage-email-1" type="email" value={uEmail} onChange={(e) => setUEmail(e.target.value)} /></div>
          <div>
            <Label htmlFor="adminpage-role-1">Role</Label>
            <Select id="adminpage-role-1" value={uRole} onChange={(e) => setURole(e.target.value as Role)}>
              <option value="STUDENT">STUDENT</option>
              <option value="FACULTY">FACULTY</option>
              <option value="ADMIN">ADMIN</option>
            </Select>
          </div>
          {uRole !== 'ADMIN' && (
            <div>
              <Label htmlFor="adminpage-department-1">Department</Label>
              <Select id="adminpage-department-1" value={uDept} onChange={(e) => setUDept(e.target.value)}>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </Select>
            </div>
          )}
          {uRole === 'STUDENT' && (
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="adminpage-roll-number-1">Roll Number</Label><Input id="adminpage-roll-number-1" value={uRoll} onChange={(e) => setURoll(e.target.value)} placeholder="CS2024099" /></div>
              <div>
                <Label htmlFor="adminpage-semester-1">Semester</Label>
                <Select id="adminpage-semester-1" value={uSem} onChange={(e) => setUSem(e.target.value)}>
                  {semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </div>
            </div>
          )}
          {uRole === 'FACULTY' && (
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="adminpage-employee-id-1">Employee ID</Label><Input id="adminpage-employee-id-1" value={uEmp} onChange={(e) => setUEmp(e.target.value)} placeholder="FAC-CSE-099" /></div>
              <div><Label htmlFor="adminpage-designation-1">Designation</Label><Input id="adminpage-designation-1" value={uDesig} onChange={(e) => setUDesig(e.target.value)} /></div>
            </div>
          )}
          {createdInvite && (
            <div className="rounded-lg border bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs space-y-1">
              <p className="font-semibold text-emerald-700 dark:text-emerald-300">Invitation Activation Link:</p>
              <code className="block break-all">{createdInvite}</code>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setUserModalOpen(false)}>Close</Button>
            <Button onClick={() => createUserMutation.mutate()} disabled={createUserMutation.isPending}>Create Invite</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
        title="Deactivate User Account"
        description={`Deactivate ${deactivateTarget?.fullName} (${deactivateTarget?.email})? Active sessions will be revoked immediately.`}
        confirmLabel="Deactivate"
        destructive
        onConfirm={() => deactivateTarget && toggleStatusMutation.mutate({ id: deactivateTarget.id, status: 'DEACTIVATED' })}
      />

      {/* Department Modal */}
      <Modal open={deptOpen} onOpenChange={setDeptOpen} title="Add Department">
        <div className="space-y-3">
          <div><Label htmlFor="adminpage-code-1">Code</Label><Input id="adminpage-code-1" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="AI" /></div>
          <div><Label htmlFor="adminpage-name-1">Name</Label><Input id="adminpage-name-1" value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="Artificial Intelligence & Data Science" /></div>
          <div><Label htmlFor="adminpage-hod-name-1">HOD Name</Label><Input id="adminpage-hod-name-1" value={deptHod} onChange={(e) => setDeptHod(e.target.value)} /></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDeptOpen(false)}>Cancel</Button><Button onClick={() => createDeptMutation.mutate()}>Create</Button></div>
        </div>
      </Modal>

      {/* Course Modal */}
      <Modal open={courseOpen} onOpenChange={setCourseOpen} title="Add Course">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="adminpage-course-code-1">Course Code</Label><Input id="adminpage-course-code-1" value={cCode} onChange={(e) => setCCode(e.target.value)} placeholder="CS504" /></div>
            <div><Label htmlFor="adminpage-credits-1">Credits</Label><Input id="adminpage-credits-1" type="number" value={cCredits} onChange={(e) => setCCredits(e.target.value)} /></div>
          </div>
          <div><Label htmlFor="adminpage-course-name-1">Course Name</Label><Input id="adminpage-course-name-1" value={cName} onChange={(e) => setCName(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="adminpage-department-2">Department</Label><Select id="adminpage-department-2" value={cDept} onChange={(e) => setCDept(e.target.value)}>{departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}</Select></div>
            <div><Label htmlFor="adminpage-semester-2">Semester</Label><Select id="adminpage-semester-2" value={cSem} onChange={(e) => setCSem(e.target.value)}>{semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></div>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setCourseOpen(false)}>Cancel</Button><Button onClick={() => createCourseMutation.mutate()}>Create</Button></div>
        </div>
      </Modal>

      {/* Timetable Modal */}
      <Modal open={slotOpen} onOpenChange={setSlotOpen} title="Add Timetable Slot">
        <div className="space-y-3">
          <div><Label htmlFor="adminpage-course-1">Course</Label><Select id="adminpage-course-1" value={slotCourseId} onChange={(e) => setSlotCourseId(e.target.value)}>{(coursesData?.courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}</Select></div>
          <div><Label htmlFor="adminpage-faculty-1">Faculty</Label><Select id="adminpage-faculty-1" value={slotFacultyId} onChange={(e) => setSlotFacultyId(e.target.value)}>{facultyUsers.map((f) => <option key={f.id} value={f.facultyProfile!.id}>{f.fullName}</option>)}</Select></div>
          <div className="grid grid-cols-3 gap-2">
            <div><Label htmlFor="adminpage-day-1-7-1">Day (1-7)</Label><Input id="adminpage-day-1-7-1" type="number" min={1} max={7} value={slotDay} onChange={(e) => setSlotDay(e.target.value)} /></div>
            <div><Label htmlFor="adminpage-start-1">Start</Label><Input id="adminpage-start-1" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} /></div>
            <div><Label htmlFor="adminpage-end-1">End</Label><Input id="adminpage-end-1" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} /></div>
          </div>
          <div><Label htmlFor="adminpage-room-1">Room</Label><Input id="adminpage-room-1" value={slotRoom} onChange={(e) => setSlotRoom(e.target.value)} /></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSlotOpen(false)}>Cancel</Button><Button onClick={() => createSlotMutation.mutate()}>Add Slot</Button></div>
        </div>
      </Modal>

      {/* KB Modal */}
      <Modal open={kbOpen} onOpenChange={setKbOpen} title="Add CampusAI Knowledge Document">
        <div className="space-y-3">
          <div><Label htmlFor="adminpage-document-title-1">Document Title</Label><Input id="adminpage-document-title-1" value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} /></div>
          <div><Label htmlFor="adminpage-category-1">Category</Label><Input id="adminpage-category-1" value={kbCat} onChange={(e) => setKbCat(e.target.value)} /></div>
          <div><Label htmlFor="adminpage-content-1">Content</Label><Textarea id="adminpage-content-1" className="min-h-[140px]" value={kbContent} onChange={(e) => setKbContent(e.target.value)} /></div>
          <div>
            <Label>Allowed Roles</Label>
            <div className="flex gap-4 text-xs">
              {(['STUDENT', 'FACULTY', 'ADMIN'] as Role[]).map((r) => (
                <label key={r} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={kbRoles.includes(r)}
                    onChange={(e) => setKbRoles((prev) => (e.target.checked ? [...prev, r] : prev.filter((x) => x !== r)))}
                  />
                  {r}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setKbOpen(false)}>Cancel</Button><Button onClick={() => createKbMutation.mutate()}>Index Document</Button></div>
        </div>
      </Modal>
    </div>
  );
};

const SettingRow: React.FC<{ settingKey: string; initialValue: string; description?: string; onSave: (v: string) => void }> = ({
  settingKey,
  initialValue,
  description,
  onSave,
}) => {
  const [val, setVal] = useState(initialValue);
  const inputId = React.useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={inputId}>{settingKey}</Label>
      <div className="flex gap-2">
        <Input id={inputId} value={val} onChange={(e) => setVal(e.target.value)} />
        <Button size="sm" variant="outline" onClick={() => onSave(val)}>Save</Button>
      </div>
      {description && <p className="text-[11px] text-muted-foreground">{description}</p>}
    </div>
  );
};
