export type UserRole = 'student' | 'club_admin' | 'super_admin';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  graduationYear: number | null;
  bio: string;
  avatarColor: string;
  isActive: boolean;
  createdAt?: string;
  clubCount?: number;
  eventCount?: number;
}

export interface Club {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  location: string;
  meetingSchedule: string;
  contactEmail: string;
  logoColor: string;
  requiresApproval: boolean;
  status: 'active' | 'pending' | 'archived';
  adminId: string | null;
  adminName?: string | null;
  adminEmail?: string | null;
  createdAt: string;
  memberCount: number;
  pendingCount: number;
  upcomingEventsCount?: number;
  myMembershipStatus?: 'pending' | 'approved' | 'rejected' | null;
  myMembershipRole?: 'member' | 'officer' | null;
  canManage?: boolean;
  myMembership?: { id: string; role: string; status: string } | null;
}

export interface ClubMember {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  department: string;
  graduationYear: number | null;
  avatarColor: string;
  role: 'member' | 'officer';
  status: 'pending' | 'approved' | 'rejected';
  joinedAt: string;
}

export interface CampusEvent {
  id: string;
  clubId: string;
  clubName: string;
  clubColor: string;
  title: string;
  description: string;
  category: string;
  location: string;
  startTime: string;
  endTime: string;
  capacity: number;
  registrationDeadline: string | null;
  status: 'draft' | 'published' | 'cancelled' | 'completed';
  isFeatured: boolean;
  registeredCount: number;
  attendedCount?: number;
  organizerName?: string | null;
  myRegistrationStatus?: 'registered' | 'attended' | 'cancelled' | 'no_show' | null;
  myTicketCode?: string | null;
  canManage?: boolean;
  myRegistration?: {
    id: string;
    status: 'registered' | 'attended' | 'cancelled' | 'no_show';
    ticketCode: string;
    registeredAt: string;
    checkedInAt: string | null;
  } | null;
}

export interface MyRegistration {
  registrationId: string;
  registrationStatus: 'registered' | 'attended' | 'cancelled' | 'no_show';
  ticketCode: string;
  registeredAt: string;
  checkedInAt: string | null;
  eventId: string;
  title: string;
  category: string;
  location: string;
  startTime: string;
  endTime: string;
  eventStatus: string;
  capacity: number;
  clubId: string;
  clubName: string;
  clubColor: string;
  registeredCount: number;
}

export interface EventAttendee {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  department: string;
  graduationYear: number | null;
  avatarColor: string;
  status: 'registered' | 'attended' | 'cancelled' | 'no_show';
  ticketCode: string;
  registeredAt: string;
  checkedInAt: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: 'normal' | 'important' | 'urgent';
  scope: 'campus' | 'club';
  clubId: string | null;
  clubName?: string | null;
  clubColor?: string | null;
  authorId?: string | null;
  authorName?: string | null;
  authorRole?: string | null;
  isPinned: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'announcement' | 'event' | 'club' | 'registration' | 'system';
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface MonthPoint {
  month: string;
  label: string;
  count: number;
  attended: number;
}

export interface StudentDashboardData {
  role: 'student';
  stats: {
    registeredEvents: number;
    attendedEvents: number;
    joinedClubs: number;
    pendingClubs: number;
    unreadNotifications: number;
    totalParticipation: number;
  };
  upcomingEvents: Array<{
    id: string;
    title: string;
    category: string;
    location: string;
    startTime: string;
    endTime: string;
    clubName: string;
    clubColor: string;
    ticketCode: string;
    registrationStatus: string;
  }>;
  myClubs: Array<{
    id: string;
    name: string;
    category: string;
    logoColor: string;
    role: string;
    status: string;
    memberCount: number;
  }>;
  activityTrend: MonthPoint[];
  recentAnnouncements: Announcement[];
}

export interface ClubAdminDashboardData {
  role: 'club_admin';
  stats: {
    managedClubs: number;
    totalMembers: number;
    pendingRequests: number;
    upcomingEvents: number;
    totalRegistrations: number;
    attendanceRate: number;
  };
  clubs: Array<{
    id: string;
    name: string;
    category: string;
    status: string;
    logoColor: string;
    memberCount: number;
    pendingCount: number;
    eventCount: number;
  }>;
  eventsChart: Array<{
    id: string;
    title: string;
    capacity: number;
    registered: number;
    attended: number;
  }>;
  registrationTrend: MonthPoint[];
  pendingMemberships: Array<{
    id: string;
    clubId: string;
    clubName: string;
    userName: string;
    userEmail: string;
    department: string;
    requestedAt: string;
  }>;
  recentEvents: Array<{
    id: string;
    title: string;
    startTime: string;
    status: string;
    capacity: number;
    clubName: string;
    registeredCount: number;
  }>;
}

export interface SuperAdminDashboardData {
  role: 'super_admin';
  stats: {
    totalUsers: number;
    totalStudents: number;
    activeClubs: number;
    pendingClubs: number;
    totalEvents: number;
    upcomingEvents: number;
    totalRegistrations: number;
    attendanceRate: number;
    totalAnnouncements: number;
  };
  clubsByCategory: Array<{ name: string; value: number }>;
  eventsByStatus: Array<{ name: string; value: number }>;
  registrationTrend: MonthPoint[];
  topClubs: Array<{
    id: string;
    name: string;
    category: string;
    logoColor: string;
    status: string;
    members: number;
    events: number;
    registrations: number;
  }>;
  pendingClubs: Array<{
    id: string;
    name: string;
    category: string;
    createdAt: string;
    adminName: string | null;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    summary: string;
    createdAt: string;
    actorName: string | null;
    actorColor: string | null;
  }>;
}

export type DashboardData = StudentDashboardData | ClubAdminDashboardData | SuperAdminDashboardData;
