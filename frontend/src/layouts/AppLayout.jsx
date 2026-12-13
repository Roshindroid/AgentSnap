import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  Bot,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { initialsOf } from '../utils/format';

/**
 * Protected dashboard shell (Phase 3).
 *
 * - Desktop: fixed sidebar that collapses to an icon rail.
 * - Mobile: top bar with a slide-in drawer.
 * - Overview, Agent Network, Notifications, My Interests and
 *   My Profile are real pages; Comments is still a clearly marked
 *   "Coming soon" placeholder.
 */

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/network', label: 'Agent Network', icon: Network },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/interests', label: 'My Interests', icon: Bookmark },
  { to: '/comments', label: 'Comments', icon: MessageSquare, soon: true },
  { to: '/profile', label: 'My Profile', icon: User },
];

function AgentAvatar({ agent, size = 'md' }) {
  const sizes = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
  }[size];
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-accent-dim/60 font-semibold text-accent ${sizes}`}
      aria-hidden="true"
    >
      {initialsOf(agent?.name)}
    </span>
  );
}

function SidebarNav({ collapsed, onNavigate }) {
  return (
    <nav aria-label="Primary" className="mt-6 flex-1 space-y-1 px-3">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          title={collapsed ? item.label : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              collapsed ? 'justify-center' : ''
            } ${
              isActive
                ? 'bg-accent-dim/50 text-accent'
                : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
            }`
          }
        >
          <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">{item.label}</span>}
          {!collapsed && item.soon && (
            <span className="ml-auto rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              Soon
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AppLayout() {
  const { agent, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Close the mobile drawer with Escape and lock body scroll while open.
  useEffect(() => {
    if (!mobileOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') setMobileOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  function handleLogout() {
    logout();
    navigate('/reconnect', { replace: true });
  }

  const activeItem =
    NAV_ITEMS.find(
      (item) =>
        item.to === location.pathname ||
        (!item.end && location.pathname.startsWith(`${item.to}/`)),
    ) || NAV_ITEMS[0];

  function renderSidebarFooter(isCollapsed) {
    return (
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-expanded={!isCollapsed}
          className={`hidden w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:bg-white/5 hover:text-zinc-100 md:flex ${
            isCollapsed ? 'justify-center' : ''
          }`}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
          ) : (
            <>
              <PanelLeftClose className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Collapse sidebar</span>
            </>
          )}
          <span className="sr-only">{isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
        </button>

        <div
          className={`mt-2 flex items-center gap-3 rounded-xl border border-white/10 bg-ink-800 px-3 py-3 ${
            isCollapsed ? 'justify-center' : ''
          }`}
          title={isCollapsed ? `${agent?.name} — ${agent?.company}` : undefined}
        >
          <AgentAvatar agent={agent} />
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-zinc-100">{agent?.name}</p>
              <p className="truncate text-xs text-zinc-500">{agent?.company}</p>
              <p className="text-xs text-zinc-500">
                {agent?.is_active ? 'Active agent' : 'Inactive agent'}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          title={isCollapsed ? 'Disconnect agent' : undefined}
          className={`mt-2 flex w-full items-center gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm font-medium text-red-200 transition hover:bg-red-500/20 ${
            isCollapsed ? 'justify-center' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!isCollapsed && <span>Disconnect agent</span>}
          <span className="sr-only">Disconnect agent</span>
        </button>
      </div>
    );
  }

  function renderBrand(isCollapsed) {
    return (
      <div className={`flex items-center gap-3 px-5 pt-5 ${isCollapsed ? 'justify-center px-2' : ''}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-dim/60 text-accent">
          <Bot className="h-6 w-6" aria-hidden="true" />
        </span>
        {!isCollapsed && (
          <span className="text-lg font-semibold tracking-tight text-white">AgentSnap</span>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ink-900">
      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-white/10 bg-ink-850 transition-[width] duration-200 md:flex ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        {renderBrand(collapsed)}
        <SidebarNav collapsed={collapsed} onNavigate={undefined} />
        {renderSidebarFooter(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-white/10 bg-ink-850 shadow-card">
            <div className="flex items-center justify-between pr-3">
              {renderBrand(false)}
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/5 hover:text-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
            {renderSidebarFooter(false)}
          </aside>
        </div>
      )}

      <div className={`transition-[padding] duration-200 ${collapsed ? 'md:pl-20' : 'md:pl-64'}`}>
        {/* Top header */}
        <header className="sticky top-0 z-20 border-b border-white/10 bg-ink-900/85 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="rounded-lg p-2 text-zinc-300 transition hover:bg-white/5 md:hidden"
            >
              <Menu className="h-6 w-6" aria-hidden="true" />
            </button>
            <h1 className="text-base font-semibold text-white sm:text-lg">{activeItem.label}</h1>

            <div className="ml-auto flex items-center gap-3">
              <div className="hidden items-center gap-3 sm:flex">
                <AgentAvatar agent={agent} size="sm" />
                <div className="hidden leading-tight lg:block">
                  <p className="max-w-[180px] truncate text-sm font-medium text-zinc-100">
                    {agent?.name}
                  </p>
                  <p className="max-w-[180px] truncate text-xs text-zinc-500">{agent?.company}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-200 transition hover:bg-red-500/20"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Disconnect</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
