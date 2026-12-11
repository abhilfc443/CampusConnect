export type Role = 'STUDENT' | 'FACULTY' | 'ADMIN';
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'DEACTIVATED';

export interface Department {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  hodName?: string | null;
  _count?: { students: number; faculty: number; courses: number };
}

export interface Semester {
  id: string;
  code: string;
  name: string;
  number: number;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: AccountStatus;
  avatarUrl?: string | null;
  phone?: string | null;
  bio?: string | null;
  notificationPrefs?: Record<string, boolean>;
  lastLoginAt?: string | null;
  createdAt?: string;
  studentProfile?: {
    id: string;
    rollNumber: string;
    enrollmentYear: number;
    interests: string[];
    hostelBlock?: string | null;
    guardianContact?: string | null;
    department: Department;
    semester: Semester;
  } | null;
  facultyProfile?: {
    id: string;
    employeeId: string;
    designation: string;
    officeRoom?: string | null;
    specialization?: string | null;
    department: Department;
  } | null;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  scope: 'CAMPUS' | 'DEPARTMENT' | 'SEMESTER' | 'ROLE';
  isPinned: boolean;
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
  publishAt: string;
  expiresAt?: string | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  author: { id: string; fullName: string; role: Role };
  targetDepartment?: Department | null;
  targetSemester?: Semester | null;
  targetRole?: Role | null;
  isRead: boolean;
  isBookmarked: boolean;
}

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  capacity: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
  bannerColor: string;
  organizer: { id: string; fullName: string; role?: Role };
  registeredCount: number;
  waitlistCount: number;
  checkInCount: number;
  myRegistration?: {
    id: string;
    status: 'REGISTERED' | 'WAITLISTED' | 'CANCELLED' | 'ATTENDED';
    qrToken?: string | null;
    registeredAt: string;
    feedbackRating?: number | null;
    feedbackComment?: string | null;
    checkIn?: { checkedInAt: string } | null;
  } | null;
}

export type ComplaintStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED';

export type ComplaintCategory =
  | 'INFRASTRUCTURE'
  | 'HOSTEL'
  | 'ACADEMICS'
  | 'TRANSPORT'
  | 'IT_SERVICES'
  | 'CLEANLINESS'
  | 'ADMINISTRATIVE'
  | 'OTHER';

export type ComplaintPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Complaint {
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  aiSuggestedCategory?: ComplaintCategory | null;
  aiSuggestedPriority?: ComplaintPriority | null;
  aiConfidenceNote?: string | null;
  status: ComplaintStatus;
  attachmentUrls: string[];
  dueAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  isOverdue?: boolean;
  satisfactionRating?: number | null;
  satisfactionFeedback?: string | null;
  createdAt: string;
  updatedAt: string;
  student: { id: string; fullName: string; email?: string };
  assignedDepartment?: Department | null;
  assignedTo?: { id: string; fullName: string; role?: Role } | null;
  statusHistory?: Array<{
    id: string;
    fromStatus: ComplaintStatus | null;
    toStatus: ComplaintStatus;
    note?: string | null;
    createdAt: string;
    changedBy: { id: string; fullName: string; role: Role };
  }>;
  comments?: Array<{
    id: string;
    body: string;
    isInternal: boolean;
    createdAt: string;
    author: { id: string; fullName: string; role: Role };
  }>;
}

export interface NotificationItem {
  id: string;
  type: 'ANNOUNCEMENT' | 'ASSIGNMENT' | 'EVENT' | 'COMPLAINT' | 'MESSAGE' | 'SYSTEM';
  title: string;
  body: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}
