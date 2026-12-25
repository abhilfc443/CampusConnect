import bcrypt from 'bcrypt';
import crypto from 'crypto';
import {
  AccountStatus,
  AnnouncementPriority,
  AnnouncementScope,
  AnnouncementStatus,
  AttendanceStatus,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  ConversationType,
  EventStatus,
  NotificationType,
  Prisma,
  PrismaClient,
  RegistrationStatus,
  Role,
} from '@prisma/client';

const prisma = new PrismaClient();

function chunkText(text: string, maxChars = 600): string[] {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let buffer = '';
  for (const para of paragraphs) {
    if ((buffer + '\n\n' + para).length > maxChars && buffer) {
      chunks.push(buffer.trim());
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

function extractKeywords(text: string): string[] {
  const stop = new Set(['the', 'and', 'for', 'are', 'with', 'that', 'this', 'from', 'have', 'will', 'must', 'into', 'your']);
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !stop.has(w));
  return Array.from(new Set(words)).slice(0, 20);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function seed(prisma: Prisma.TransactionClient) {
  const [users, departments, semesters, settings] = await Promise.all([
    prisma.user.count(), prisma.department.count(), prisma.semester.count(), prisma.campusSetting.count(),
  ]);
  if (users || departments || semesters || settings) {
    const previousSeed = await prisma.auditLog.findFirst({ where: { action: 'SYSTEM_SEEDED', entityType: 'System' } });
    if (!previousSeed || process.env.RESET_DEMO_DATA !== 'true') {
      throw new Error('This database already contains campus data. Reset is limited to an existing demo database with RESET_DEMO_DATA=true.');
    }
  }

  // Clear the disposable demo database in dependency order.
  await prisma.aiConversation.deleteMany();
  await prisma.documentChunk.deleteMany();
  await prisma.knowledgeDocument.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversationMember.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.complaintStatusHistory.deleteMany();
  await prisma.complaintComment.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.eventCheckIn.deleteMany();
  await prisma.eventRegistration.deleteMany();
  await prisma.event.deleteMany();
  await prisma.announcementRead.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.academicResource.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.assignment.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.attendanceSession.deleteMany();
  await prisma.timetableSlot.deleteMany();
  await prisma.facultyAssignment.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.course.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.facultyProfile.deleteMany();
  await prisma.refreshSession.deleteMany();
  await prisma.user.deleteMany();
  await prisma.semester.deleteMany();
  await prisma.department.deleteMany();
  await prisma.campusSetting.deleteMany();

  // 1. Departments
  const [cse, ece, me, adminDept] = await Promise.all([
    prisma.department.create({
      data: {
        code: 'CSE',
        name: 'Computer Science & Engineering',
        description: 'Software systems, artificial intelligence, distributed computing, and data engineering.',
        hodName: 'Dr. Priya Menon',
      },
    }),
    prisma.department.create({
      data: {
        code: 'ECE',
        name: 'Electronics & Communication',
        description: 'Embedded systems, VLSI design, signal processing, and wireless networks.',
        hodName: 'Dr. Arjun Nair',
      },
    }),
    prisma.department.create({
      data: {
        code: 'ME',
        name: 'Mechanical Engineering',
        description: 'Robotics, thermodynamics, CAD/CAM, and sustainable manufacturing.',
        hodName: 'Dr. Rajesh Kulkarni',
      },
    }),
    prisma.department.create({
      data: {
        code: 'OPS',
        name: 'Campus Operations & Facilities',
        description: 'Campus infrastructure, hostel administration, transport, and IT helpdesk.',
        hodName: 'Vikram Rao',
      },
    }),
  ]);

  // 2. Semesters
  const sem5 = await prisma.semester.create({
    data: {
      code: 'FALL-2026',
      name: 'Fall 2026 (Semester 5)',
      number: 5,
      startDate: new Date('2026-08-01T00:00:00Z'),
      endDate: new Date('2026-12-20T00:00:00Z'),
      isActive: true,
    },
  });

  await prisma.semester.create({
    data: {
      code: 'SPRING-2026',
      name: 'Spring 2026 (Semester 4)',
      number: 4,
      startDate: new Date('2026-01-10T00:00:00Z'),
      endDate: new Date('2026-05-20T00:00:00Z'),
      isActive: false,
    },
  });

  // 3. Users (fictional demo accounts)
  const [adminHash, facultyHash, studentHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Faculty@123', 10),
    bcrypt.hash('Student@123', 10),
  ]);

  const adminUser = await prisma.user.create({
    data: {
      email: 'vikram.rao@campusconnect.edu',
      passwordHash: adminHash,
      fullName: 'Vikram Rao',
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
      phone: '+91-98000-10001',
      bio: 'Dean of Digital Campus Operations at Northbridge Institute (Demo Environment).',
    },
  });

  const priyaUser = await prisma.user.create({
    data: {
      email: 'priya.menon@campusconnect.edu',
      passwordHash: facultyHash,
      fullName: 'Dr. Priya Menon',
      role: Role.FACULTY,
      status: AccountStatus.ACTIVE,
      phone: '+91-98000-20001',
      bio: 'Associate Professor in Distributed Systems & Database Architecture.',
      facultyProfile: {
        create: {
          employeeId: 'FAC-CSE-012',
          departmentId: cse.id,
          designation: 'Associate Professor & HOD',
          officeRoom: 'CS Block, Room 304',
          specialization: 'Distributed Systems & Cloud Computing',
        },
      },
    },
    include: { facultyProfile: true },
  });

  const arjunUser = await prisma.user.create({
    data: {
      email: 'arjun.nair@campusconnect.edu',
      passwordHash: facultyHash,
      fullName: 'Dr. Arjun Nair',
      role: Role.FACULTY,
      status: AccountStatus.ACTIVE,
      phone: '+91-98000-20002',
      bio: 'Professor of Signal Processing and IoT Systems.',
      facultyProfile: {
        create: {
          employeeId: 'FAC-ECE-008',
          departmentId: ece.id,
          designation: 'Professor',
          officeRoom: 'EC Block, Room 210',
          specialization: 'Digital Signal Processing & Edge AI',
        },
      },
    },
    include: { facultyProfile: true },
  });

  const aaravUser = await prisma.user.create({
    data: {
      email: 'aarav.sharma@campusconnect.edu',
      passwordHash: studentHash,
      fullName: 'Aarav Sharma',
      role: Role.STUDENT,
      status: AccountStatus.ACTIVE,
      phone: '+91-98000-30001',
      bio: 'Third-year CSE student exploring distributed systems, open-source tooling, and campus hackathons.',
      studentProfile: {
        create: {
          rollNumber: 'CS2024001',
          departmentId: cse.id,
          semesterId: sem5.id,
          enrollmentYear: 2024,
          interests: ['AI & Machine Learning', 'Hackathons', 'Cloud Architecture'],
          hostelBlock: 'Horizon Hall - B304',
          guardianContact: '+91-98000-90001',
        },
      },
    },
    include: { studentProfile: true },
  });

  const ananyaUser = await prisma.user.create({
    data: {
      email: 'ananya.iyer@campusconnect.edu',
      passwordHash: studentHash,
      fullName: 'Ananya Iyer',
      role: Role.STUDENT,
      status: AccountStatus.ACTIVE,
      phone: '+91-98000-30002',
      bio: 'CSE junior interested in human-computer interaction, design systems, and database engineering.',
      studentProfile: {
        create: {
          rollNumber: 'CS2024002',
          departmentId: cse.id,
          semesterId: sem5.id,
          enrollmentYear: 2024,
          interests: ['Product Design', 'Web Engineering', 'Music'],
          hostelBlock: 'Maple Residence - A112',
          guardianContact: '+91-98000-90002',
        },
      },
    },
    include: { studentProfile: true },
  });

  const rohanUser = await prisma.user.create({
    data: {
      email: 'rohan.verma@campusconnect.edu',
      passwordHash: studentHash,
      fullName: 'Rohan Verma',
      role: Role.STUDENT,
      status: AccountStatus.ACTIVE,
      phone: '+91-98000-30003',
      bio: 'ECE student passionate about robotics and embedded firmware.',
      studentProfile: {
        create: {
          rollNumber: 'EC2024014',
          departmentId: ece.id,
          semesterId: sem5.id,
          enrollmentYear: 2024,
          interests: ['Robotics', 'Embedded Systems', 'Athletics'],
          hostelBlock: 'Horizon Hall - C208',
          guardianContact: '+91-98000-90003',
        },
      },
    },
    include: { studentProfile: true },
  });

  // 4. Courses & Assignments & Enrollments
  const [cs501, cs502, cs503, ec501] = await Promise.all([
    prisma.course.create({
      data: {
        code: 'CS501',
        name: 'Distributed Systems',
        credits: 4,
        description: 'Consensus protocols, replication, fault tolerance, and distributed storage.',
        departmentId: cse.id,
        semesterId: sem5.id,
      },
    }),
    prisma.course.create({
      data: {
        code: 'CS502',
        name: 'Database Management Systems',
        credits: 4,
        description: 'Relational algebra, indexing, query optimization, MVCC, and transactions.',
        departmentId: cse.id,
        semesterId: sem5.id,
      },
    }),
    prisma.course.create({
      data: {
        code: 'CS503',
        name: 'Software Engineering & Architecture',
        credits: 3,
        description: 'Clean architecture, automated testing, CI/CD, and system design.',
        departmentId: cse.id,
        semesterId: sem5.id,
      },
    }),
    prisma.course.create({
      data: {
        code: 'EC501',
        name: 'Digital Signal Processing',
        credits: 4,
        description: 'Discrete Fourier transforms, FIR/IIR filter design, and real-time DSP.',
        departmentId: ece.id,
        semesterId: sem5.id,
      },
    }),
  ]);

  await prisma.facultyAssignment.createMany({
    data: [
      { facultyId: priyaUser.facultyProfile!.id, courseId: cs501.id, section: 'A' },
      { facultyId: priyaUser.facultyProfile!.id, courseId: cs502.id, section: 'A' },
      { facultyId: priyaUser.facultyProfile!.id, courseId: cs503.id, section: 'A' },
      { facultyId: arjunUser.facultyProfile!.id, courseId: ec501.id, section: 'A' },
    ],
  });

  await prisma.enrollment.createMany({
    data: [
      { studentId: aaravUser.studentProfile!.id, courseId: cs501.id },
      { studentId: aaravUser.studentProfile!.id, courseId: cs502.id },
      { studentId: aaravUser.studentProfile!.id, courseId: cs503.id },
      { studentId: ananyaUser.studentProfile!.id, courseId: cs501.id },
      { studentId: ananyaUser.studentProfile!.id, courseId: cs502.id },
      { studentId: ananyaUser.studentProfile!.id, courseId: cs503.id },
      { studentId: rohanUser.studentProfile!.id, courseId: ec501.id },
      { studentId: rohanUser.studentProfile!.id, courseId: cs502.id },
    ],
  });

  // 5. Timetable Slots
  await prisma.timetableSlot.createMany({
    data: [
      { courseId: cs501.id, facultyId: priyaUser.facultyProfile!.id, dayOfWeek: 1, startTime: '09:00', endTime: '10:00', room: 'CS-201' },
      { courseId: cs502.id, facultyId: priyaUser.facultyProfile!.id, dayOfWeek: 1, startTime: '11:00', endTime: '12:00', room: 'CS-105' },
      { courseId: cs503.id, facultyId: priyaUser.facultyProfile!.id, dayOfWeek: 2, startTime: '10:00', endTime: '11:00', room: 'CS-302' },
      { courseId: cs501.id, facultyId: priyaUser.facultyProfile!.id, dayOfWeek: 3, startTime: '09:00', endTime: '10:00', room: 'CS-201' },
      { courseId: cs502.id, facultyId: priyaUser.facultyProfile!.id, dayOfWeek: 4, startTime: '14:00', endTime: '15:00', room: 'CS-Lab-2' },
      { courseId: cs503.id, facultyId: priyaUser.facultyProfile!.id, dayOfWeek: 5, startTime: '11:00', endTime: '12:00', room: 'CS-302' },
      { courseId: ec501.id, facultyId: arjunUser.facultyProfile!.id, dayOfWeek: 2, startTime: '09:00', endTime: '10:30', room: 'EC-101' },
      { courseId: ec501.id, facultyId: arjunUser.facultyProfile!.id, dayOfWeek: 4, startTime: '09:00', endTime: '10:30', room: 'EC-101' },
    ],
  });

  // 6. Attendance Sessions & Records (last 6 sessions)
  const dayMs = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const sessionConfigs = [
    { courseId: cs501.id, daysAgo: 10, topic: 'Logical Clocks & Lamport Timestamps', aarav: AttendanceStatus.PRESENT, ananya: AttendanceStatus.PRESENT },
    { courseId: cs501.id, daysAgo: 6, topic: 'Raft Leader Election & Log Replication', aarav: AttendanceStatus.PRESENT, ananya: AttendanceStatus.PRESENT },
    { courseId: cs501.id, daysAgo: 2, topic: 'Byzantine Fault Tolerance Overview', aarav: AttendanceStatus.ABSENT, ananya: AttendanceStatus.PRESENT },
    { courseId: cs502.id, daysAgo: 8, topic: 'B+ Tree Indexing & Page Layouts', aarav: AttendanceStatus.PRESENT, ananya: AttendanceStatus.PRESENT },
    { courseId: cs502.id, daysAgo: 4, topic: 'MVCC & Serializable Isolation', aarav: AttendanceStatus.LATE, ananya: AttendanceStatus.PRESENT },
    { courseId: cs503.id, daysAgo: 3, topic: 'Domain-Driven Design & API Contracts', aarav: AttendanceStatus.PRESENT, ananya: AttendanceStatus.PRESENT },
  ];

  for (const cfg of sessionConfigs) {
    const sess = await prisma.attendanceSession.create({
      data: {
        courseId: cfg.courseId,
        facultyId: priyaUser.facultyProfile!.id,
        date: new Date(now - cfg.daysAgo * dayMs),
        topic: cfg.topic,
      },
    });
    await prisma.attendanceRecord.createMany({
      data: [
        { sessionId: sess.id, studentId: aaravUser.studentProfile!.id, status: cfg.aarav },
        { sessionId: sess.id, studentId: ananyaUser.studentProfile!.id, status: cfg.ananya },
        ...(cfg.courseId === cs502.id
          ? [{ sessionId: sess.id, studentId: rohanUser.studentProfile!.id, status: AttendanceStatus.PRESENT }]
          : []),
      ],
    });
  }

  for (const [daysAgo, topic, status] of [
    [9, 'Discrete Fourier Transform and Spectral Leakage', AttendanceStatus.PRESENT],
    [5, 'Windowed FIR Filter Design', AttendanceStatus.LATE],
    [2, 'Sampling and Aliasing Lab', AttendanceStatus.PRESENT],
  ] as const) {
    await prisma.attendanceSession.create({
      data: {
        courseId: ec501.id,
        facultyId: arjunUser.facultyProfile!.id,
        date: new Date(now - daysAgo * dayMs),
        topic,
        records: { create: { studentId: rohanUser.studentProfile!.id, status } },
      },
    });
  }

  // 7. Assignments, Submissions & Academic Resources
  const assign1 = await prisma.assignment.create({
    data: {
      courseId: cs501.id,
      facultyId: priyaUser.facultyProfile!.id,
      title: 'Implement Raft Consensus State Machine',
      description: 'Build leader election and heartbeat RPCs in TypeScript or Go with unit tests covering split-vote recovery.',
      dueDate: new Date(now + 5 * dayMs),
      maxMarks: 100,
    },
  });

  const assign2 = await prisma.assignment.create({
    data: {
      courseId: cs502.id,
      facultyId: priyaUser.facultyProfile!.id,
      title: 'PostgreSQL Query Plan & Indexing Benchmark',
      description: 'Analyze EXPLAIN ANALYZE outputs across composite B-tree and GIN indexes on a 100k-row dataset.',
      dueDate: new Date(now + 9 * dayMs),
      maxMarks: 50,
    },
  });

  const assign3 = await prisma.assignment.create({
    data: {
      courseId: cs503.id,
      facultyId: priyaUser.facultyProfile!.id,
      title: 'Architecture Decision Record (ADR) Portfolio',
      description: 'Draft two ADRs covering database concurrency and real-time WebSocket authentication.',
      dueDate: new Date(now - 2 * dayMs),
      maxMarks: 40,
    },
  });

  await prisma.submission.create({
    data: {
      assignmentId: assign3.id,
      studentId: aaravUser.studentProfile!.id,
      content: 'Submitted ADR-001 (Transactional Event Capacity) and ADR-002 (Socket.IO JWT Handshake).',
      submittedAt: new Date(now - 3 * dayMs),
      marks: 37,
      feedback: 'Clear trade-off analysis and well-reasoned rollback plan.',
      gradedAt: new Date(now - 1 * dayMs),
      gradedById: priyaUser.facultyProfile!.id,
    },
  });

  await prisma.submission.createMany({
    data: [
      {
        assignmentId: assign3.id,
        studentId: ananyaUser.studentProfile!.id,
        content: 'Compared a database outbox with direct event publishing for campus notifications.',
        submittedAt: new Date(now - 3 * dayMs),
      },
      {
        assignmentId: assign2.id,
        studentId: rohanUser.studentProfile!.id,
        content: 'Compared sequential and index scans for room bookings across three selectivity ranges.',
        submittedAt: new Date(now - dayMs),
      },
    ],
  });

  await prisma.academicResource.createMany({
    data: [
      {
        courseId: cs501.id,
        uploadedById: priyaUser.facultyProfile!.id,
        title: 'Week 4 Slides — Raft & Paxos Consensus',
        description: 'Annotated lecture slides comparing safety and liveness guarantees.',
        category: 'Lecture Notes',
        fileUrl: '/api/v1/academics/resources/sample-raft-notes',
        fileName: 'CS501-Week4-Raft-Notes.pdf',
        fileSize: 1420000,
        mimeType: 'application/pdf',
      },
      {
        courseId: cs502.id,
        uploadedById: priyaUser.facultyProfile!.id,
        title: 'PostgreSQL Transactions & Locking Lab Guide',
        description: 'Step-by-step exercises for isolation levels and SELECT FOR UPDATE.',
        category: 'Lab Manual',
        fileUrl: '/api/v1/academics/resources/sample-dbms-lab',
        fileName: 'CS502-Transactions-Lab.pdf',
        fileSize: 980000,
        mimeType: 'application/pdf',
      },
      {
        courseId: cs503.id,
        uploadedById: priyaUser.facultyProfile!.id,
        title: 'Clean Architecture Reference Template',
        description: 'Repository conventions, ADR template, and API error envelope standards.',
        category: 'Reference',
        fileUrl: '/api/v1/academics/resources/sample-arch-guide',
        fileName: 'CS503-ADR-Template.md',
        fileSize: 24500,
        mimeType: 'text/markdown',
      },
    ],
  });

  // 8. Announcements
  const ann1 = await prisma.announcement.create({
    data: {
      title: 'Mid-Semester Examination Schedule Published',
      content:
        'Mid-semester examinations for all undergraduate programs are now posted by department in the academic office. Students must carry valid campus ID cards and arrive 15 minutes before the scheduled slot.',
      priority: AnnouncementPriority.HIGH,
      scope: AnnouncementScope.CAMPUS,
      isPinned: true,
      status: AnnouncementStatus.PUBLISHED,
      publishAt: new Date(now - 2 * dayMs),
      expiresAt: new Date(now + 20 * dayMs),
      authorId: adminUser.id,
    },
  });

  await prisma.announcement.create({
    data: {
      title: 'CSE Research Colloquium: Scalable AI Systems',
      content:
        'The Department of Computer Science & Engineering invites all CSE students and faculty to a technical colloquium on distributed inference pipelines this Friday at 4:00 PM in Auditorium B.',
      priority: AnnouncementPriority.NORMAL,
      scope: AnnouncementScope.DEPARTMENT,
      targetDepartmentId: cse.id,
      isPinned: false,
      status: AnnouncementStatus.PUBLISHED,
      publishAt: new Date(now - 1 * dayMs),
      authorId: priyaUser.id,
    },
  });

  await prisma.announcement.create({
    data: {
      title: 'Planned Campus Wi-Fi Maintenance Window',
      content:
        'IT Services will perform core switch firmware upgrades across Horizon Hall and CS Block on Sunday from 02:00 AM to 04:00 AM. Brief intermittent connectivity is expected.',
      priority: AnnouncementPriority.URGENT,
      scope: AnnouncementScope.CAMPUS,
      isPinned: false,
      status: AnnouncementStatus.PUBLISHED,
      publishAt: new Date(now - 6 * 60 * 60 * 1000),
      authorId: adminUser.id,
    },
  });

  await prisma.announcement.create({
    data: {
      title: 'Faculty Grade Submission Portal Guidelines',
      content:
        'Faculty members are requested to finalize mid-term internal assessments in CampusConnect by December 22.',
      priority: AnnouncementPriority.NORMAL,
      scope: AnnouncementScope.ROLE,
      targetRole: Role.FACULTY,
      status: AnnouncementStatus.PUBLISHED,
      publishAt: new Date(now - 3 * dayMs),
      authorId: adminUser.id,
    },
  });

  await prisma.announcementRead.create({
    data: {
      announcementId: ann1.id,
      userId: aaravUser.id,
      isBookmarked: true,
    },
  });

  // 9. Campus Events & Registrations
  const evtHackathon = await prisma.event.create({
    data: {
      title: 'Northbridge Campus Hackathon 2026',
      description:
        'A 24-hour engineering sprint focused on civic tech, campus sustainability, and developer productivity tools. Teams of 2–4 welcome; mentorship and hardware kits provided.',
      category: 'Hackathon',
      location: 'Innovation Hub, Main Auditorium',
      startTime: new Date(now + 7 * dayMs),
      endTime: new Date(now + 8 * dayMs),
      registrationDeadline: new Date(now + 6 * dayMs),
      capacity: 120,
      status: EventStatus.APPROVED,
      organizerId: priyaUser.id,
      approvedById: adminUser.id,
      bannerColor: 'indigo',
    },
  });

  const evtWorkshop = await prisma.event.create({
    data: {
      title: 'Hands-On PostgreSQL & Prisma Performance Clinic',
      description:
        'Deep dive into query plans, transactional locking, and index tuning led by the CSE Systems Club.',
      category: 'Workshop',
      location: 'CS Block, Seminar Hall 1',
      startTime: new Date(now + 3 * dayMs),
      endTime: new Date(now + 3 * dayMs + 3 * 60 * 60 * 1000),
      registrationDeadline: new Date(now + 2 * dayMs),
      capacity: 45,
      status: EventStatus.APPROVED,
      organizerId: priyaUser.id,
      approvedById: adminUser.id,
      bannerColor: 'emerald',
    },
  });

  await prisma.event.create({
    data: {
      title: 'Winter Acoustic & Cultural Evening',
      description:
        'Student music ensemble, poetry showcase, and open-mic night hosted at the Central Amphitheatre.',
      category: 'Cultural',
      location: 'Central Amphitheatre',
      startTime: new Date(now + 12 * dayMs),
      endTime: new Date(now + 12 * dayMs + 4 * 60 * 60 * 1000),
      registrationDeadline: new Date(now + 11 * dayMs),
      capacity: 250,
      status: EventStatus.APPROVED,
      organizerId: adminUser.id,
      approvedById: adminUser.id,
      bannerColor: 'amber',
    },
  });

  await prisma.event.create({
    data: {
      title: 'Edge AI & Embedded Robotics Symposium',
      description: 'Proposed symposium featuring live autonomous rover demos and student research posters.',
      category: 'Technical',
      location: 'EC Block Auditorium',
      startTime: new Date(now + 16 * dayMs),
      endTime: new Date(now + 16 * dayMs + 5 * 60 * 60 * 1000),
      registrationDeadline: new Date(now + 15 * dayMs),
      capacity: 80,
      status: EventStatus.PENDING,
      organizerId: arjunUser.id,
      bannerColor: 'sky',
    },
  });

  const qr1 = 'CC-EVT-' + crypto.randomBytes(12).toString('hex').toUpperCase();
  const qr2 = 'CC-EVT-' + crypto.randomBytes(12).toString('hex').toUpperCase();
  await prisma.eventRegistration.createMany({
    data: [
      {
        eventId: evtHackathon.id,
        userId: aaravUser.id,
        status: RegistrationStatus.REGISTERED,
        qrToken: qr1,
        qrTokenHash: hashToken(qr1),
      },
      {
        eventId: evtWorkshop.id,
        userId: ananyaUser.id,
        status: RegistrationStatus.REGISTERED,
        qrToken: qr2,
        qrTokenHash: hashToken(qr2),
      },
    ],
  });

  const clinic = await prisma.event.create({
    data: {
      title: 'Open Lab: Making Campus Maps Accessible',
      description: 'Students tested step-free routes and reviewed the campus map with the accessibility working group.',
      category: 'Workshop',
      location: 'Maple Library Design Studio',
      startTime: new Date(now - 4 * dayMs),
      endTime: new Date(now - 4 * dayMs + 2 * 60 * 60 * 1000),
      registrationDeadline: new Date(now - 5 * dayMs),
      capacity: 18,
      organizerId: priyaUser.id,
      approvedById: adminUser.id,
      status: EventStatus.COMPLETED,
    },
  });
  await prisma.eventRegistration.create({
    data: {
      eventId: clinic.id,
      userId: ananyaUser.id,
      status: RegistrationStatus.ATTENDED,
      registeredAt: new Date(now - 6 * dayMs),
      feedbackRating: 5,
      feedbackComment: 'The route review helped us identify two confusing signs near the library lift.',
      checkIn: { create: { eventId: clinic.id, checkedInById: priyaUser.id, checkedInAt: clinic.startTime } },
    },
  });

  // 10. Complaints
  const comp1 = await prisma.complaint.create({
    data: {
      ticketNumber: 'CC-CMP-1001',
      title: 'Intermittent Packet Loss in Horizon Hall Block B Wi-Fi',
      description:
        'Access point on the 3rd floor of Horizon Hall Block B drops connections every 15 minutes during evening hours, disrupting online coursework.',
      category: ComplaintCategory.IT_SERVICES,
      priority: ComplaintPriority.HIGH,
      aiSuggestedCategory: ComplaintCategory.IT_SERVICES,
      aiSuggestedPriority: ComplaintPriority.HIGH,
      aiConfidenceNote: 'Keyword analysis matched campus network connectivity and hostel infrastructure.',
      status: ComplaintStatus.IN_PROGRESS,
      studentId: aaravUser.id,
      assignedDepartmentId: adminDept.id,
      assignedToId: adminUser.id,
      dueAt: new Date(now + 2 * dayMs),
    },
  });

  await prisma.complaintStatusHistory.createMany({
    data: [
      { complaintId: comp1.id, fromStatus: null, toStatus: ComplaintStatus.SUBMITTED, changedById: aaravUser.id, note: 'Ticket submitted by student' },
      { complaintId: comp1.id, fromStatus: ComplaintStatus.SUBMITTED, toStatus: ComplaintStatus.UNDER_REVIEW, changedById: adminUser.id, note: 'Reviewed by campus operations desk' },
      { complaintId: comp1.id, fromStatus: ComplaintStatus.UNDER_REVIEW, toStatus: ComplaintStatus.ASSIGNED, changedById: adminUser.id, note: 'Assigned to Campus Operations & IT' },
      { complaintId: comp1.id, fromStatus: ComplaintStatus.ASSIGNED, toStatus: ComplaintStatus.IN_PROGRESS, changedById: adminUser.id, note: 'Network engineer scheduled switch diagnostics' },
    ],
  });

  await prisma.complaintComment.create({
    data: {
      complaintId: comp1.id,
      authorId: adminUser.id,
      body: 'Our network engineering team has logged diagnostic telemetry on AP-HB3 and is replacing the PoE injector today.',
      isInternal: false,
    },
  });

  const comp2 = await prisma.complaint.create({
    data: {
      ticketNumber: 'CC-CMP-1002',
      title: 'Projector Calibration Issue in CS-201',
      description: 'The ceiling projector in CS-201 flickers intermittently when connected via HDMI.',
      category: ComplaintCategory.INFRASTRUCTURE,
      priority: ComplaintPriority.MEDIUM,
      aiSuggestedCategory: ComplaintCategory.INFRASTRUCTURE,
      aiSuggestedPriority: ComplaintPriority.MEDIUM,
      aiConfidenceNote: 'Classroom audiovisual hardware issue.',
      status: ComplaintStatus.SUBMITTED,
      studentId: aaravUser.id,
      dueAt: new Date(now + 3 * dayMs),
    },
  });

  await prisma.complaintStatusHistory.create({
    data: {
      complaintId: comp2.id,
      fromStatus: null,
      toStatus: ComplaintStatus.SUBMITTED,
      changedById: aaravUser.id,
      note: 'Ticket submitted by student',
    },
  });

  const comp3 = await prisma.complaint.create({
    data: {
      ticketNumber: 'CC-CMP-1003',
      title: 'Drinking Water Cooler Filter Replacement — Maple Residence',
      description: 'Second floor water dispenser requires routine filter servicing.',
      category: ComplaintCategory.HOSTEL,
      priority: ComplaintPriority.MEDIUM,
      aiSuggestedCategory: ComplaintCategory.HOSTEL,
      aiSuggestedPriority: ComplaintPriority.MEDIUM,
      aiConfidenceNote: 'Hostel utility maintenance request.',
      status: ComplaintStatus.RESOLVED,
      studentId: ananyaUser.id,
      assignedDepartmentId: adminDept.id,
      assignedToId: adminUser.id,
      createdAt: new Date(now - 2 * dayMs),
      resolvedAt: new Date(now - 1 * dayMs),
      satisfactionRating: 5,
      satisfactionFeedback: 'Resolved within 24 hours.',
    },
  });

  await prisma.complaintStatusHistory.createMany({
    data: [
      { complaintId: comp3.id, fromStatus: null, toStatus: ComplaintStatus.SUBMITTED, changedById: ananyaUser.id, note: 'Submitted', createdAt: comp3.createdAt },
      { complaintId: comp3.id, fromStatus: ComplaintStatus.SUBMITTED, toStatus: ComplaintStatus.RESOLVED, changedById: adminUser.id, note: 'Filter cartridge replaced and verified', createdAt: comp3.resolvedAt! },
    ],
  });

  // 11. Real-time Conversations & Messages
  const cseChannel = await prisma.conversation.create({
    data: {
      type: ConversationType.DEPARTMENT,
      name: 'CSE Department Forum',
      departmentId: cse.id,
      members: {
        create: [
          { userId: priyaUser.id },
          { userId: aaravUser.id },
          { userId: ananyaUser.id },
          { userId: adminUser.id },
        ],
      },
    },
  });

  const cs501Channel = await prisma.conversation.create({
    data: {
      type: ConversationType.COURSE,
      name: 'CS501 · Distributed Systems',
      courseId: cs501.id,
      members: {
        create: [
          { userId: priyaUser.id },
          { userId: aaravUser.id },
          { userId: ananyaUser.id },
        ],
      },
    },
  });

  const dmConv = await prisma.conversation.create({
    data: {
      type: ConversationType.DIRECT,
      members: {
        create: [{ userId: aaravUser.id }, { userId: priyaUser.id }],
      },
    },
  });

  await prisma.message.createMany({
    data: [
      {
        conversationId: cseChannel.id,
        senderId: priyaUser.id,
        content: 'Welcome to the Fall 2026 CSE Department channel! Use this space for seminar updates and academic queries.',
        createdAt: new Date(now - 2 * dayMs),
      },
      {
        conversationId: cseChannel.id,
        senderId: aaravUser.id,
        content: 'Thank you Dr. Menon! Looking forward to Friday’s colloquium on scalable AI systems.',
        createdAt: new Date(now - 1 * dayMs),
      },
      {
        conversationId: cs501Channel.id,
        senderId: priyaUser.id,
        content: 'Reminder: Raft Consensus assignment test harness details are posted under Course Resources.',
        createdAt: new Date(now - 18 * 60 * 60 * 1000),
      },
      {
        conversationId: dmConv.id,
        senderId: aaravUser.id,
        content: 'Hello Dr. Menon, could I stop by during office hours tomorrow regarding the Raft split-vote test case?',
        createdAt: new Date(now - 5 * 60 * 60 * 1000),
      },
      {
        conversationId: dmConv.id,
        senderId: priyaUser.id,
        content: 'Sure Aarav — I am available in CS-304 between 3:00 PM and 4:30 PM tomorrow.',
        createdAt: new Date(now - 4 * 60 * 60 * 1000),
      },
    ],
  });

  // 12. Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: aaravUser.id,
        type: NotificationType.COMPLAINT,
        title: 'Complaint CC-CMP-1001 Updated',
        body: 'Status moved to In Progress by Campus Operations.',
        link: `/complaints/${comp1.id}`,
      },
      {
        userId: aaravUser.id,
        type: NotificationType.ASSIGNMENT,
        title: 'Upcoming Deadline: CS501 Assignment',
        body: 'Implement Raft Consensus State Machine is due in 5 days.',
        link: '/academics',
      },
      {
        userId: aaravUser.id,
        type: NotificationType.ANNOUNCEMENT,
        title: 'Fall 2026 Mid-Semester Schedule',
        body: 'Mid-semester examination dates have been published.',
        link: '/announcements',
        isRead: true,
      },
      {
        userId: adminUser.id,
        type: NotificationType.EVENT,
        title: 'New Event Awaiting Approval',
        body: 'Edge AI & Embedded Robotics Symposium submitted by Dr. Arjun Nair.',
        link: '/events',
      },
    ],
  });

  // 13. Knowledge-Base Documents for CampusAI (with Role-based Access Control!)
  const kbDocs = [
    {
      title: 'Academic Attendance & Grading Policy (2026)',
      category: 'Academics',
      allowedRoles: [Role.STUDENT, Role.FACULTY, Role.ADMIN],
      rawContent: `Minimum Attendance Requirement: All undergraduate and postgraduate students must maintain at least 75% attendance in each enrolled course to be eligible for end-semester examinations. Medical or official campus representation condonation up to 10% may be granted by the Dean of Academics upon submission of verified documentation within 7 working days.

Grading & Assessment Breakdown: Course grades consist of Continuous Internal Assessment (40%, including assignments, lab evaluations, and quizzes), Mid-Semester Examination (20%), and End-Semester Examination (40%). Late assignment submissions incur a 10% penalty per day up to 3 days unless prior faculty extension is approved.`,
    },
    {
      title: 'Hostel, Wi-Fi & Campus Facilities Handbook',
      category: 'Facilities',
      allowedRoles: [Role.STUDENT, Role.FACULTY, Role.ADMIN],
      rawContent: `Hostel Quiet Hours & Curfew: Quiet study hours across Horizon Hall and Maple Residence run from 11:00 PM to 06:00 AM daily. Campus main gates remain staffed 24/7 with student ID verification required after 10:30 PM.

Campus IT & Wi-Fi Support: Students experiencing connectivity issues on CampusNet-5G or hostel access points should submit a ticket under the IT Services category in CampusConnect. Standard SLA for high-priority network outages is 24 hours, and 48 hours for routine hardware requests.`,
    },
    {
      title: 'Grievance Redressal & Escalation Charter',
      category: 'Governance',
      allowedRoles: [Role.STUDENT, Role.FACULTY, Role.ADMIN],
      rawContent: `Ticket Lifecycle: Every complaint submitted in CampusConnect receives a unique ticket ID (e.g., CC-CMP-1001) and follows the status workflow: Submitted -> Under Review -> Assigned -> In Progress -> Resolved -> Closed.

Privacy & Escalation: Student grievances are private to the submitting student, assigned department staff, and campus administrators. Critical safety or infrastructure tickets have a 24-hour resolution SLA, High priority 48 hours, and Medium/Low 72–96 hours. Overdue tickets are automatically flagged for administrative escalation. Students may reopen a resolved ticket if the underlying issue persists.`,
    },
    {
      title: 'Campus Events, Clubs & Check-In Guidelines',
      category: 'Events',
      allowedRoles: [Role.STUDENT, Role.FACULTY, Role.ADMIN],
      rawContent: `Event Proposals & Approval: Faculty and authorized coordinators submit event proposals with room location, capacity, and registration deadlines. Campus Administrators review and approve events before student registration opens.

QR Check-In Rules: Upon registering, each participant receives a unique single-use QR check-in token. If an event reaches capacity, additional registrants are automatically placed on the waitlist and promoted in FIFO order if a confirmed participant cancels before the deadline.`,
    },
    {
      title: 'Restricted Administrative Escalation & Audit SOP (Admin Only)',
      category: 'Administration',
      allowedRoles: [Role.ADMIN],
      rawContent: `Internal Administrative Protocol: Administrators must review overdue grievance escalations every Monday at 09:00 AM and verify audit logs for all role changes, account deactivations, and event rejections. Emergency facility vendor budget threshold is INR 50,000 without board sign-off.`,
    },
  ];

  for (const doc of kbDocs) {
    const createdDoc = await prisma.knowledgeDocument.create({
      data: {
        title: doc.title,
        category: doc.category,
        allowedRoles: doc.allowedRoles,
        rawContent: doc.rawContent,
        uploadedById: adminUser.id,
      },
    });
    const chunks = chunkText(doc.rawContent);
    await prisma.documentChunk.createMany({
      data: chunks.map((content, idx) => ({
        documentId: createdDoc.id,
        chunkIndex: idx,
        content,
        keywords: extractKeywords(content),
      })),
    });
  }

  // 14. Campus Settings & Initial Audit Log
  await prisma.campusSetting.createMany({
    data: [
      { key: 'campus_name', value: 'Northbridge Institute of Technology (Demo)', description: 'Display name of the institution' },
      { key: 'academic_year', value: '2026–2027', description: 'Current active academic year' },
      { key: 'min_attendance_pct', value: '75', description: 'Minimum required course attendance percentage' },
      { key: 'complaint_sla_hours', value: '48', description: 'Default SLA target for standard complaints in hours' },
    ],
  });

  await prisma.auditLog.create({
    data: {
      actorId: adminUser.id,
      action: 'SYSTEM_SEEDED',
      entityType: 'System',
      metadata: { note: 'Initial fictional demonstration dataset seeded' },
    },
  });

}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo accounts cannot be seeded in production.');
  }

  console.log('🌱 Seeding CampusConnect database...');
  await prisma.$transaction(seed, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30_000 });
  console.log('✅ Seed complete! Demo accounts:');
  console.log('   Admin:   vikram.rao@campusconnect.edu / Admin@123');
  console.log('   Faculty: priya.menon@campusconnect.edu / Faculty@123');
  console.log('   Student: aarav.sharma@campusconnect.edu / Student@123');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
