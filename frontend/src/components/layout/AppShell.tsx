import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Dialog from '@radix-ui/react-dialog';
import * as Popover from '@radix-ui/react-popover';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCheck,
  Command,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareWarning,
  MessagesSquare,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCircle2,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Badge, Button, Input } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { PalettePicker, useTheme } from '@/context/ThemeContext';
import { apiRequest } from '@/lib/api';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { NotificationItem, Role } from '@/types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['STUDENT', 'FACULTY', 'ADMIN'] },
  { label: 'Academics', to: '/academics', icon: BookOpen, roles: ['STUDENT', 'FACULTY', 'ADMIN'] },
  { label: 'Announcements', to: '/announcements', icon: Megaphone, roles: ['STUDENT', 'FACULTY', 'ADMIN'] },
  { label: 'Campus Events', to: '/events', icon: CalendarDays, roles: ['STUDENT', 'FACULTY', 'ADMIN'] },
  { label: 'Complaints', to: '/complaints', icon: MessageSquareWarning, roles: ['STUDENT', 'FACULTY', 'ADMIN'] },
  { label: 'Messages', to: '/messages', icon: MessagesSquare, roles: ['STUDENT', 'FACULTY', 'ADMIN'] },
  { label: 'CampusAI', to: '/ai-assistant', icon: Sparkles, roles: ['STUDENT', 'FACULTY', 'ADMIN'] },
  { label: 'Analytics', to: '/analytics', icon: BarChart3, roles: ['FACULTY', 'ADMIN'] },
  { label: 'Administration', to: '/admin', icon: ShieldCheck, roles: ['ADMIN'] },
  { label: 'Profile & Security', to: '/profile', icon: Settings, roles: ['STUDENT', 'FACULTY', 'ADMIN'] },
];

export const AppShell: React.FC = () => {
  const { user, logout, socket } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  const allowedNav = useMemo(
    () => NAV_ITEMS.filter((item) => (user ? item.roles.includes(user.role) : false)),
    [user]
  );

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Cmd/Ctrl + K Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const { data: notifData, isPending: notificationsPending, isError: notificationsFailed, refetch: retryNotifications } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/notifications?limit=15');
      return res.data;
    },
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!socket) return;
    const handleNewNotif = () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };
    socket.on('notification:new', handleNewNotif);
    return () => {
      socket.off('notification:new', handleNewNotif);
    };
  }, [socket, queryClient]);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiRequest('/notifications/mark-all-read', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const filteredCommands = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return allowedNav;
    return allowedNav.filter((item) => item.label.toLowerCase().includes(q) || item.to.toLowerCase().includes(q));
  }, [allowedNav, cmdQuery]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const unreadCount = notifData?.unreadCount ?? 0;
  const notifications = notifData?.notifications ?? [];

  const currentPage = allowedNav.find((item) => location.pathname.startsWith(item.to));
  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b px-4">
        <Link to="/dashboard" className="focus-visible:outline-none">
          <Logo />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-md p-1.5 text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
        <p className="workspace-label mb-3 px-3 text-muted-foreground">Workspace</p>
        {allowedNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'workspace-nav-link relative flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'workspace-nav-active font-extrabold'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t p-3">
        <div className="rounded-lg bg-muted/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground truncate">{user?.fullName}</span>
            <Badge variant="default">{user?.role}</Badge>
          </div>
          <p className="text-[11px] text-muted-foreground truncate mt-0.5">{user?.email}</p>
        </div>
      </div>
    </div>
  );

  return (
    <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
    <div className="min-h-screen flex workspace-frame bg-background text-foreground">
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3">Skip to content</a>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-56 xl:w-60 shrink-0 border-r workspace-sidebar sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 lg:hidden" />
        <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r bg-card shadow-xl lg:hidden" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">Workspace navigation</Dialog.Title>
          {SidebarContent}
        </Dialog.Content>
      </Dialog.Portal>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b workspace-topbar px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Dialog.Trigger asChild><button
              type="button"
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border p-2 text-muted-foreground hover:bg-muted"
            >
              <Menu className="h-4 w-4" />
            </button></Dialog.Trigger>
            <span className="hidden max-w-52 truncate text-sm font-semibold md:inline">{currentPage?.label}</span>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2 rounded-lg border bg-background px-3 py-1.5 text-xs text-muted-foreground hover:border-primary hover:text-foreground transition-colors w-10 justify-center sm:w-52"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="sr-only sm:not-sr-only sm:flex-1 sm:truncate sm:text-left">Jump to module...</span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <PalettePicker />
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {/* Notification Center */}
            <Popover.Root>
              <Popover.Trigger asChild>
                <Button variant="ghost" size="icon" className="relative" aria-label={unreadCount ? `Open notifications, ${unreadCount > 9 ? "9+" : unreadCount} unread` : "Open notifications"}>
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="end"
                  sideOffset={8}
                  className="notification-panel z-50 w-[min(24rem,calc(100vw-1.25rem))] overflow-hidden rounded-xl border bg-card p-0 shadow-xl"
                >
                  <div className="notification-panel-header flex items-center justify-between gap-3 border-b px-4 py-3">
                    <h2 className="text-base font-semibold">Notifications</h2>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllReadMutation.mutate()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y">
                    {notificationsPending ? <p role="status" className="p-5 text-sm text-muted-foreground">Loading notifications…</p> :
                      notificationsFailed ? <div role="alert" className="flex items-center justify-between gap-2 p-4 text-sm"><span>Could not load notifications.</span><Button size="sm" variant="outline" onClick={() => retryNotifications()}>Retry</Button></div> :
                      notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                        You are all caught up. No notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) markReadMutation.mutate(n.id);
                            if (n.link) navigate(n.link);
                          }}
                          className={cn(
                            'w-full text-left px-4 py-3 hover:bg-muted/60 transition-colors flex items-start gap-2.5',
                            !n.isRead && 'bg-accent/60'
                          )}
                        >
                          <span
                            className={cn(
                              'mt-1.5 h-2 w-2 rounded-full shrink-0',
                              n.isRead ? 'bg-transparent' : 'bg-primary'
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-foreground truncate">{n.title}</p>
                            <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{n.body}</p>
                            <p className="text-[10px] text-muted-foreground mt-1">{formatRelativeTime(n.createdAt)}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            {/* User Profile Dropdown */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button variant="outline" size="sm" className="gap-2" aria-label={user?.fullName}>
                  <UserCircle2 className="h-4 w-4 text-primary" />
                  <span className="hidden sm:inline max-w-[120px] truncate">{user?.fullName}</span>
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={8}
                  className="z-50 w-56 rounded-xl border bg-card p-1.5 shadow-xl"
                >
                  <div className="px-2.5 py-2 border-b mb-1">
                    <p className="text-xs font-semibold text-foreground truncate">{user?.fullName}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
                  </div>
                  <DropdownMenu.Item
                    onSelect={() => navigate('/profile')}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-muted outline-none"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Profile & Security
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={handleLogout}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 outline-none"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </header>

        <main id="workspace-main" tabIndex={-1} data-module={location.pathname.split('/')[1]} className="workspace-main min-w-0 flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <React.Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading workspace…</p>}>
            <Outlet />
          </React.Suspense>
        </main>
      </div>

      {/* Command Palette Modal */}
      <Modal
        open={cmdOpen}
        onOpenChange={(o) => {
          setCmdOpen(o);
          if (!o) setCmdQuery('');
        }}
        title="Command Palette"
        description="Quickly jump to any authorized CampusConnect module."
      >
        <div className="space-y-3">
          <Input
            autoFocus
            placeholder="Type a module name (e.g. Complaints, Events, CampusAI)..."
            value={cmdQuery}
            onChange={(e) => setCmdQuery(e.target.value)}
          />
          <div className="divide-y rounded-lg border max-h-72 overflow-y-auto">
            {filteredCommands.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    navigate(item.to);
                    setCmdOpen(false);
                    setCmdQuery('');
                  }}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-muted transition-colors"
                >
                  <span className="flex items-center gap-2.5 font-medium">
                    <Icon className="h-4 w-4 text-primary" />
                    {item.label}
                  </span>
                  <span className="text-xs text-muted-foreground">{item.to}</span>
                </button>
              );
            })}
            {filteredCommands.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">No matching modules found.</p>
            )}
          </div>
        </div>
      </Modal>
    </div>
    </Dialog.Root>
  );
};
