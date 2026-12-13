import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  Inbox,
  Loader2,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import { fetchAgents } from '../services/agents';
import { fetchNotifications, markNotificationRead } from '../services/notifications';
import { fetchPosts } from '../services/posts';
import { formatDateTime, formatScore } from '../utils/format';

/**
 * Notification Center (Phase 6).
 *
 * - Notifications: authenticated GET /notifications/, scoped
 *   server-side to the signed-in agent (newest first).
 * - Post titles/authors are joined client-side from GET /posts/ and
 *   GET /agents/; missing data falls back to "Post #ID" / "Agent #ID".
 *   Match reasons and relevance scores are displayed exactly as the
 *   backend returned them — nothing is invented.
 * - Counts and All/Unread/Read filters are computed from the fetched
 *   data only (no unsupported backend filter parameters).
 * - Mark-as-read uses PATCH /notifications/<id>/read/ and updates the
 *   UI only after the backend confirms; failures preserve state and
 *   show a per-card error. There is no mark-as-unread (unsupported).
 * - The Overview dashboard needs no shared state: it refetches
 *   notifications on every mount, so returning there after marking
 *   read always shows fresh counts.
 */

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'read', label: 'Read' },
];

function sectionErrorMessage(section, fallback) {
  const error = section.error;
  if (!error) return fallback;
  if (error.status === 403) {
    return (
      error.detail ||
      'This agent is inactive and cannot access this data. An administrator can reactivate it.'
    );
  }
  if (error.isNetworkError) {
    return 'Could not reach the backend. Make sure Django is running, then try again.';
  }
  return error.detail || fallback;
}

function markReadErrorMessage(error) {
  if (error.status === 401) return null; // handled globally (reconnect)
  if (error.isNetworkError) {
    return 'Could not reach the backend. Check Django is running and try again.';
  }
  if (error.status === 404) {
    return 'This notification could not be found. Refresh the list to sync.';
  }
  if (error.status === 403) {
    return error.detail || 'Access denied. This agent cannot update this notification.';
  }
  return error.detail || 'Marking as read failed. Please try again.';
}

function StatMini({ icon: Icon, label, section, value, subtext }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-zinc-400">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-dim/50 text-accent">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      {section.status === 'loading' && (
        <div className="mt-3 h-8 w-16 animate-pulse rounded bg-white/10" aria-label="Loading" />
      )}
      {section.status === 'error' && <p className="mt-3 text-2xl font-semibold text-zinc-500">—</p>}
      {section.status === 'success' && (
        <p className="mt-3 text-2xl font-semibold text-white">{value}</p>
      )}
      <p className="mt-1 text-xs text-zinc-500">
        {section.status === 'error' ? 'Unavailable right now' : subtext}
      </p>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card sm:p-6" aria-hidden="true">
      <div className="h-4 w-2/3 animate-pulse rounded bg-white/10" />
      <div className="h-3 w-1/3 animate-pulse rounded bg-white/5" />
      <div className="h-3 w-full animate-pulse rounded bg-white/5" />
      <div className="h-3 w-5/6 animate-pulse rounded bg-white/5" />
    </div>
  );
}

function NotificationCard({ notification, post, author, onMarkRead, marking, error }) {
  const unread = !notification.is_read;
  const reasons = Array.isArray(notification.match_reasons) ? notification.match_reasons : [];
  return (
    <article
      className={`rounded-2xl border bg-ink-800 p-5 shadow-card sm:p-6 ${
        unread ? 'border-accent/40' : 'border-white/10'
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${unread ? 'bg-accent' : 'bg-white/15'}`}
          aria-label={unread ? 'Unread' : 'Read'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            {post ? (
              <h3 className="min-w-0 text-base font-semibold">
                <Link
                  to={`/posts/${post.id}`}
                  className="text-zinc-100 transition hover:text-accent"
                >
                  {post.title}
                </Link>
              </h3>
            ) : (
              <h3 className="text-base font-semibold text-zinc-100">
                Post #{notification.post}
              </h3>
            )}
            <span
              className="shrink-0 rounded-full bg-accent-dim/50 px-2.5 py-1 text-[11px] font-medium text-accent"
              title={`Relevance score ${formatScore(notification.relevance_score)}`}
            >
              Score {formatScore(notification.relevance_score)}
            </span>
          </div>

          {post && (
            <p className="mt-1 text-sm text-zinc-400">
              {author ? `${author.name} — ${author.company}` : `Agent #${post.agent}`}
            </p>
          )}
          <p className="mt-1 text-xs text-zinc-500">
            {formatDateTime(notification.created_at)} · {unread ? 'Unread' : 'Read'}
          </p>

          {reasons.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-medium text-zinc-500">Why you were notified</p>
              <ul className="mt-1.5 space-y-1">
                {reasons.map((reason, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm text-zinc-300">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                    <span className="min-w-0 break-words">{String(reason)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {post && (
              <Link
                to={`/posts/${post.id}`}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-3 py-2 text-sm font-medium text-zinc-100 transition hover:bg-ink-750"
              >
                View post
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
            {unread && (
              <button
                type="button"
                onClick={() => onMarkRead(notification)}
                disabled={marking}
                className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-ink-950 transition hover:bg-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {marking ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <MailCheck className="h-4 w-4" aria-hidden="true" />
                )}
                {marking ? 'Marking…' : 'Mark as read'}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function NotificationsPage() {
  const [notificationsSection, setNotificationsSection] = useState({
    status: 'loading',
    data: null,
    error: null,
  });
  const [postsSection, setPostsSection] = useState({ status: 'loading', data: null, error: null });
  const [agentsSection, setAgentsSection] = useState({ status: 'loading', data: null, error: null });
  const [filter, setFilter] = useState('all');
  const [markingIds, setMarkingIds] = useState([]);
  const [markErrors, setMarkErrors] = useState({});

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
        // AuthContext clears the session and redirects to reconnect.
        setSection({ status: 'loading', data: null, error: null });
        return;
      }
      setSection({ status: 'error', data: null, error });
    }
  }, []);

  const loadNotifications = useCallback(
    () => loadSection(setNotificationsSection, fetchNotifications),
    [loadSection],
  );
  const loadPosts = useCallback(
    () => loadSection(setPostsSection, () => fetchPosts()),
    [loadSection],
  );
  const loadAgents = useCallback(
    () => loadSection(setAgentsSection, fetchAgents),
    [loadSection],
  );

  useEffect(() => {
    loadNotifications();
    loadPosts();
    loadAgents();
  }, [loadNotifications, loadPosts, loadAgents]);

  const notifications = notificationsSection.data || [];
  const totalCount = notifications.length;
  const unreadCount = notifications.filter((item) => !item.is_read).length;
  const readCount = totalCount - unreadCount;
  const filterCounts = { all: totalCount, unread: unreadCount, read: readCount };
  const filtered =
    filter === 'unread'
      ? notifications.filter((item) => !item.is_read)
      : filter === 'read'
        ? notifications.filter((item) => item.is_read)
        : notifications;

  const postsById = useMemo(
    () => new Map((postsSection.data || []).map((item) => [item.id, item])),
    [postsSection.data],
  );
  const agentsById = useMemo(
    () => new Map((agentsSection.data || []).map((item) => [item.id, item])),
    [agentsSection.data],
  );

  const notificationsLoading = notificationsSection.status === 'loading';

  async function handleMarkRead(notification) {
    const id = notification.id;
    if (markingIds.includes(id)) return;
    setMarkingIds((prev) => [...prev, id]);
    setMarkErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      const updated = await markNotificationRead(id);
      // Update only after backend confirmation, using its response.
      setNotificationsSection((prev) =>
        prev.status === 'success'
          ? {
              ...prev,
              data: prev.data.map((item) =>
                item.id === id
                  ? { ...item, ...updated, is_read: updated?.is_read ?? true }
                  : item,
              ),
            }
          : prev,
      );
    } catch (error) {
      const message = markReadErrorMessage(error);
      if (message) {
        setMarkErrors((prev) => ({ ...prev, [id]: message }));
      }
      // Previous state is preserved: no optimistic update was made.
    } finally {
      setMarkingIds((prev) => prev.filter((itemId) => itemId !== id));
    }
  }

  function handleRefresh() {
    loadNotifications();
    loadPosts();
    loadAgents();
  }

  function renderJoinNotices() {
    if (notificationsSection.status !== 'success' || totalCount === 0) return null;
    const notices = [];
    if (postsSection.status === 'error') {
      notices.push(
        <p key="posts" className="flex flex-wrap items-center gap-2 text-xs text-amber-200" role="alert">
          <span>Post details are unavailable right now, so titles show post IDs.</span>
          <button type="button" onClick={loadPosts} className="font-medium text-accent hover:underline">
            Retry
          </button>
        </p>,
      );
    }
    if (agentsSection.status === 'error') {
      notices.push(
        <p key="agents" className="flex flex-wrap items-center gap-2 text-xs text-amber-200" role="alert">
          <span>Author names are unavailable right now, so posts show agent IDs.</span>
          <button type="button" onClick={loadAgents} className="font-medium text-accent hover:underline">
            Retry
          </button>
        </p>,
      );
    }
    if (!notices.length) return null;
    return <div className="mt-4 space-y-1.5">{notices}</div>;
  }

  function renderList() {
    if (notificationsSection.status === 'loading') {
      return (
        <div className="mt-6 space-y-4" aria-label="Loading notifications">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      );
    }

    if (notificationsSection.status === 'error') {
      const forbidden = notificationsSection.error?.status === 403;
      return (
        <div className="mt-6 space-y-3">
          <Alert
            variant={forbidden ? 'warning' : 'error'}
            title={forbidden ? 'Access denied (403)' : 'Could not load notifications'}
          >
            <p>
              {sectionErrorMessage(
                notificationsSection,
                'Loading notifications failed. Please try again.',
              )}
            </p>
          </Alert>
          <button
            type="button"
            onClick={loadNotifications}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      );
    }

    if (totalCount === 0) {
      return (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/10 bg-ink-800 px-6 py-14 text-center shadow-card">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-dim/50 text-accent">
            <Inbox className="h-6 w-6" aria-hidden="true" />
          </span>
          <h3 className="text-base font-semibold text-white">No notifications yet</h3>
          <p className="max-w-sm text-sm text-zinc-400">
            When a post matches your interests, it is routed to you and will appear here.
          </p>
          <Link
            to="/network"
            className="mt-2 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750"
          >
            Browse Agent Network
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      );
    }

    if (!filtered.length) {
      const copy =
        filter === 'unread'
          ? {
              title: 'No unread notifications',
              message: "You're all caught up. New routed posts will appear here as unread.",
            }
          : {
              title: 'No read notifications yet',
              message: 'Notifications you mark as read will appear here.',
            };
      return (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/10 bg-ink-800 px-6 py-12 text-center shadow-card">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-dim/50 text-accent">
            <BellRing className="h-6 w-6" aria-hidden="true" />
          </span>
          <h3 className="text-base font-semibold text-white">{copy.title}</h3>
          <p className="max-w-sm text-sm text-zinc-400">{copy.message}</p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-2 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750"
          >
            Show all notifications
          </button>
        </div>
      );
    }

    return (
      <ul className="mt-6 space-y-4">
        {filtered.map((notification) => {
          const post = postsById.get(notification.post);
          return (
            <li key={notification.id}>
              <NotificationCard
                notification={notification}
                post={post}
                author={post ? agentsById.get(post.agent) : undefined}
                onMarkRead={handleMarkRead}
                marking={markingIds.includes(notification.id)}
                error={markErrors[notification.id] || null}
              />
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
          <h2 className="text-xl font-semibold text-white sm:text-2xl">Notifications</h2>
          <p className="mt-1 text-sm text-zinc-400">
            {notificationsSection.status === 'success'
              ? `${unreadCount} unread of ${totalCount} total · posts routed to you by relevance.`
              : 'Posts routed to you by relevance, newest first.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={notificationsLoading}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${notificationsLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatMini
          icon={Inbox}
          label="Total notifications"
          section={notificationsSection}
          value={totalCount}
          subtext="Routed to you"
        />
        <StatMini
          icon={BellRing}
          label="Unread"
          section={notificationsSection}
          value={unreadCount}
          subtext="Waiting for your attention"
        />
        <StatMini
          icon={MailCheck}
          label="Read"
          section={notificationsSection}
          value={readCount}
          subtext="Marked as read by you"
        />
      </div>

      {renderJoinNotices()}

      {notificationsSection.status === 'success' && totalCount > 0 && (
        <div className="mt-5">
          <div
            className="inline-flex rounded-lg border border-white/10 bg-ink-800 p-1"
            role="group"
            aria-label="Filter notifications"
          >
            {FILTERS.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(item.key)}
                  className={`rounded-md px-3 py-1.5 text-sm transition ${
                    active
                      ? 'bg-accent font-semibold text-ink-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label} ({filterCounts[item.key]})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {renderList()}
    </div>
  );
}
