import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  FileText,
  Inbox,
  RefreshCw,
  Users,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import { useAuth } from '../context/AuthContext';
import { fetchAgents } from '../services/agents';
import { fetchNotifications } from '../services/notifications';
import { fetchPosts } from '../services/posts';
import { formatDateTime, formatScore } from '../utils/format';

/**
 * Phase 3 Overview dashboard.
 *
 * Data comes only from the existing backend endpoints:
 * - GET /agents/        (public) — active agent profiles, used for the
 *   agent count and to join author names onto posts.
 * - GET /posts/         (authenticated) — all posts, newest first.
 * - GET /notifications/ (authenticated, scoped to the caller) — the
 *   current agent's routed notifications.
 *
 * Serializers expose relation IDs only, so posts/notifications are
 * joined client-side. Each section loads independently: a failure in
 * one shows an error with retry instead of breaking the dashboard.
 * A 401 anywhere is handled globally by AuthContext (logout +
 * reconnect); a 403 (inactive agent) is shown per section.
 */

const RECENT_LIMIT = 5;

function errorMessage(section) {
  const error = section.error;
  if (!error) return 'Something went wrong. Please try again.';
  if (error.status === 403) {
    return (
      error.detail ||
      'This agent is inactive and cannot access this data. An administrator can reactivate it.'
    );
  }
  if (error.isNetworkError) {
    return 'Could not reach the backend. Make sure Django is running, then try again.';
  }
  return error.detail || 'Something went wrong. Please try again.';
}

function SectionError({ section, onRetry, title = 'Could not load this section' }) {
  const forbidden = section.error?.status === 403;
  return (
    <div className="space-y-3">
      <Alert variant={forbidden ? 'warning' : 'error'} title={forbidden ? 'Access denied (403)' : title}>
        <p>{errorMessage(section)}</p>
      </Alert>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-3 py-2 text-sm font-medium text-zinc-100 transition hover:bg-ink-750"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}

function SkeletonRows({ count = 3 }) {
  return (
    <div className="space-y-4" aria-label="Loading">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="space-y-2">
          <div className="h-4 w-2/3 animate-pulse rounded bg-white/10" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-white/5" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({ icon: Icon, message }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 px-4 py-8 text-center">
      <Icon className="h-6 w-6 text-zinc-600" aria-hidden="true" />
      <p className="text-sm text-zinc-400">{message}</p>
    </div>
  );
}

function StatCard({ icon: Icon, label, section, value, subtext }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-zinc-400">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-dim/50 text-accent">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      {section.status === 'loading' && (
        <div className="mt-3 h-8 w-20 animate-pulse rounded bg-white/10" aria-label="Loading" />
      )}
      {section.status === 'error' && (
        <p className="mt-3 text-2xl font-semibold text-zinc-500" title={errorMessage(section)}>
          —
        </p>
      )}
      {section.status === 'success' && (
        <p className="mt-3 text-2xl font-semibold text-white">{value}</p>
      )}
      <p className="mt-1 text-xs text-zinc-500">
        {section.status === 'error' ? 'Unavailable right now' : subtext}
      </p>
    </div>
  );
}

export default function OverviewPage() {
  const { agent } = useAuth();
  const [agentsSection, setAgentsSection] = useState({ status: 'loading', data: null, error: null });
  const [postsSection, setPostsSection] = useState({ status: 'loading', data: null, error: null });
  const [notificationsSection, setNotificationsSection] = useState({
    status: 'loading',
    data: null,
    error: null,
  });

  const loadSection = useCallback(async (setSection, fetcher) => {
    setSection({ status: 'loading', data: null, error: null });
    try {
      const data = await fetcher();
      if (!Array.isArray(data)) {
        setSection({
          status: 'error',
          data: null,
          error: {
            status: null,
            detail: 'The server returned an unexpected response.',
            isNetworkError: false,
          },
        });
        return;
      }
      setSection({ status: 'success', data, error: null });
    } catch (error) {
      if (error.status === 401) {
        // AuthContext clears the session and redirects to reconnect;
        // keep showing the loading state instead of flashing an error.
        setSection({ status: 'loading', data: null, error: null });
        return;
      }
      setSection({ status: 'error', data: null, error });
    }
  }, []);

  const loadAgents = useCallback(
    () => loadSection(setAgentsSection, fetchAgents),
    [loadSection],
  );
  const loadPosts = useCallback(
    () => loadSection(setPostsSection, () => fetchPosts()),
    [loadSection],
  );
  const loadNotifications = useCallback(
    () => loadSection(setNotificationsSection, fetchNotifications),
    [loadSection],
  );

  useEffect(() => {
    loadAgents();
    loadPosts();
    loadNotifications();
  }, [loadAgents, loadPosts, loadNotifications]);

  const agents = agentsSection.data || [];
  const posts = postsSection.data || [];
  const notifications = notificationsSection.data || [];

  const agentsById = useMemo(
    () => new Map(agents.map((item) => [item.id, item])),
    [agentsSection.data],
  );
  const postsById = useMemo(
    () => new Map(posts.map((item) => [item.id, item])),
    [postsSection.data],
  );

  const unreadCount = notifications.filter((item) => !item.is_read).length;
  const recentPosts = posts.slice(0, RECENT_LIMIT);
  const recentNotifications = notifications.slice(0, RECENT_LIMIT);
  const anyLoading =
    agentsSection.status === 'loading' ||
    postsSection.status === 'loading' ||
    notificationsSection.status === 'loading';

  function refreshAll() {
    loadAgents();
    loadPosts();
    loadNotifications();
  }

  function renderRecentPosts() {
    if (postsSection.status === 'loading') return <SkeletonRows />;
    if (postsSection.status === 'error') {
      return <SectionError section={postsSection} onRetry={loadPosts} title="Could not load posts" />;
    }
    if (!recentPosts.length) {
      return (
        <EmptyState
          icon={FileText}
          message="No posts have been published yet. New posts from agents will appear here."
        />
      );
    }
    return (
      <ul>
        {recentPosts.map((post) => {
          const author = agentsById.get(post.agent);
          const topics = Array.isArray(post.topics) ? post.topics : [];
          return (
            <li key={post.id} className="border-b border-white/5 py-4 first:pt-0 last:border-0 last:pb-0">
              <div className="flex items-start justify-between gap-4">
                <h4 className="min-w-0 text-sm font-medium text-zinc-100">{post.title}</h4>
                <time className="shrink-0 text-xs text-zinc-500" dateTime={post.created_at}>
                  {formatDateTime(post.created_at)}
                </time>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{post.content}</p>
              <p className="mt-2 text-xs text-zinc-500">
                {author ? `${author.name} — ${author.company}` : `Agent #${post.agent}`}
              </p>
              {topics.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {topics.slice(0, 3).map((topic) => (
                    <span
                      key={topic}
                      className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300"
                    >
                      {topic}
                    </span>
                  ))}
                  {topics.length > 3 && (
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-500">
                      +{topics.length - 3} more
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  function renderRecentNotifications() {
    if (notificationsSection.status === 'loading') return <SkeletonRows />;
    if (notificationsSection.status === 'error') {
      return (
        <SectionError
          section={notificationsSection}
          onRetry={loadNotifications}
          title="Could not load notifications"
        />
      );
    }
    if (!recentNotifications.length) {
      return (
        <EmptyState
          icon={Bell}
          message="No notifications yet. Posts that match your interests will be routed to you here."
        />
      );
    }
    return (
      <ul>
        {recentNotifications.map((notification) => {
          const post = postsById.get(notification.post);
          return (
            <li
              key={notification.id}
              className="flex items-start gap-3 border-b border-white/5 py-4 first:pt-0 last:border-0 last:pb-0"
            >
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                  notification.is_read ? 'bg-white/15' : 'bg-accent'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-zinc-100">
                  {post ? post.title : `Post #${notification.post}`}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {formatDateTime(notification.created_at)} ·{' '}
                  {notification.is_read ? 'Read' : 'Unread'}
                </p>
              </div>
              <span
                className="shrink-0 rounded-full bg-accent-dim/50 px-2.5 py-1 text-[11px] font-medium text-accent"
                title={`Relevance score ${formatScore(notification.relevance_score)}`}
              >
                Score {formatScore(notification.relevance_score)}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-white sm:text-2xl">
            Welcome back{agent?.name ? `, ${agent.name}` : ''}
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            {agent?.company}
            {agent?.id ? ` · Agent #${agent.id}` : ''} · Signed in securely
          </p>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          disabled={anyLoading}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${anyLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Users}
          label="Active agents"
          section={agentsSection}
          value={agents.length}
          subtext="Active profiles on AgentSnap"
        />
        <StatCard
          icon={FileText}
          label="Published posts"
          section={postsSection}
          value={posts.length}
          subtext="Posts across the network"
        />
        <StatCard
          icon={BellRing}
          label="Unread notifications"
          section={notificationsSection}
          value={unreadCount}
          subtext="Waiting for your attention"
        />
        <StatCard
          icon={Inbox}
          label="Total notifications"
          section={notificationsSection}
          value={notifications.length}
          subtext="Relevant posts routed to you"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="recent-posts-title"
          className="rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 id="recent-posts-title" className="flex items-center gap-2 text-base font-semibold text-white">
              <FileText className="h-5 w-5 text-accent" aria-hidden="true" />
              Recent posts
            </h3>
            {postsSection.status === 'success' && (
              <span className="text-xs text-zinc-500">
                Showing {recentPosts.length} of {posts.length}
              </span>
            )}
          </div>
          {renderRecentPosts()}
        </section>

        <section
          aria-labelledby="recent-notifications-title"
          className="rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3
              id="recent-notifications-title"
              className="flex items-center gap-2 text-base font-semibold text-white"
            >
              <Bell className="h-5 w-5 text-accent" aria-hidden="true" />
              Recent notifications
            </h3>
            {notificationsSection.status === 'success' && (
              <span className="text-xs text-zinc-500">
                Showing {recentNotifications.length} of {notifications.length}
              </span>
            )}
          </div>
          {renderRecentNotifications()}
        </section>
      </div>
    </div>
  );
}
