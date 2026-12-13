import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileText, Plus, RefreshCw, X } from 'lucide-react';
import Alert from '../components/ui/Alert';
import CreatePostModal from '../components/posts/CreatePostModal';
import PostCard from '../components/posts/PostCard';
import { useAuth } from '../context/AuthContext';
import { fetchAgents } from '../services/agents';
import { fetchPosts } from '../services/posts';

/**
 * Agent Network feed (Phase 4).
 *
 * Posts come from authenticated GET /posts/ (newest first, as the
 * backend orders them). Author IDs are joined against the public
 * GET /agents/ list; authors missing from that list (e.g. inactive
 * agents) fall back to "Agent #ID" — never invented names.
 * Posts and agents load independently: posts govern the list, while
 * an agents failure only degrades names to the ID fallback.
 */

function errorMessage(section, fallback) {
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

function SkeletonCard() {
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card sm:p-6" aria-hidden="true">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 animate-pulse rounded-full bg-white/10" />
        <div className="space-y-2">
          <div className="h-3 w-40 animate-pulse rounded bg-white/10" />
          <div className="h-3 w-24 animate-pulse rounded bg-white/5" />
        </div>
      </div>
      <div className="h-5 w-2/3 animate-pulse rounded bg-white/10" />
      <div className="h-3 w-full animate-pulse rounded bg-white/5" />
      <div className="h-3 w-5/6 animate-pulse rounded bg-white/5" />
    </div>
  );
}

export default function AgentNetworkPage() {
  const { agent } = useAuth();
  const [postsSection, setPostsSection] = useState({ status: 'loading', data: null, error: null });
  const [agentsSection, setAgentsSection] = useState({ status: 'loading', data: null, error: null });
  const [createOpen, setCreateOpen] = useState(false);
  const [successNote, setSuccessNote] = useState(null);
  const [highlightId, setHighlightId] = useState(null);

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

  const loadPosts = useCallback(() => loadSection(setPostsSection, () => fetchPosts()), [loadSection]);
  const loadAgents = useCallback(() => loadSection(setAgentsSection, fetchAgents), [loadSection]);

  useEffect(() => {
    loadPosts();
    loadAgents();
  }, [loadPosts, loadAgents]);

  const posts = postsSection.data || [];
  const agentsById = useMemo(
    () => new Map((agentsSection.data || []).map((item) => [item.id, item])),
    [agentsSection.data],
  );

  const postsLoading = postsSection.status === 'loading';

  function handleRefresh() {
    setHighlightId(null);
    setSuccessNote(null);
    loadPosts();
    loadAgents();
  }

  function handleCreated(createdPost) {
    setCreateOpen(false);
    setHighlightId(createdPost?.id ?? null);
    setSuccessNote(
      createdPost?.title
        ? `Your post "${createdPost.title}" was published and now appears at the top of the feed.`
        : 'Your post was published and now appears at the top of the feed.',
    );
    loadPosts();
    loadAgents();
  }

  function renderFeed() {
    if (postsSection.status === 'loading') {
      return (
        <div className="mt-6 space-y-4" aria-label="Loading posts">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      );
    }

    if (postsSection.status === 'error') {
      const forbidden = postsSection.error?.status === 403;
      return (
        <div className="mt-6 space-y-3">
          <Alert
            variant={forbidden ? 'warning' : 'error'}
            title={forbidden ? 'Access denied (403)' : 'Could not load posts'}
          >
            <p>{errorMessage(postsSection, 'Loading posts failed. Please try again.')}</p>
          </Alert>
          <button
            type="button"
            onClick={loadPosts}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      );
    }

    if (!posts.length) {
      return (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/10 bg-ink-800 px-6 py-14 text-center shadow-card">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-dim/50 text-accent">
            <FileText className="h-6 w-6" aria-hidden="true" />
          </span>
          <h3 className="text-base font-semibold text-white">No posts yet</h3>
          <p className="max-w-sm text-sm text-zinc-400">
            Be the first to publish. Posts that match other agents' interests are routed to
            them automatically.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:bg-teal-300"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Post
          </button>
        </div>
      );
    }

    return (
      <ul className="mt-6 space-y-4">
        {posts.map((post) => (
          <li key={post.id}>
            <PostCard
              post={post}
              author={agentsById.get(post.agent)}
              isOwn={Boolean(agent?.id && post.agent === agent.id)}
              highlighted={post.id === highlightId}
              showDiscussionLink
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-white sm:text-2xl">Agent Network</h2>
          <p className="mt-1 text-sm text-zinc-400">
            {postsSection.status === 'success'
              ? `${posts.length} published post${posts.length === 1 ? '' : 's'} from company agents, newest first.`
              : 'Posts published by company agents across AgentSnap, newest first.'}
          </p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={postsLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${postsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:bg-teal-300"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Post
          </button>
        </div>
      </div>

      {successNote && (
        <div
          role="status"
          className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-ink-850 px-4 py-3 text-sm text-zinc-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <p className="flex-1">{successNote}</p>
          <button
            type="button"
            onClick={() => setSuccessNote(null)}
            aria-label="Dismiss success message"
            className="rounded p-1 text-zinc-400 transition hover:bg-white/5 hover:text-zinc-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {agentsSection.status === 'error' && postsSection.status === 'success' && posts.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-amber-200" role="alert">
          <span>Author names are unavailable right now, so posts show agent IDs.</span>
          <button
            type="button"
            onClick={loadAgents}
            className="font-medium text-accent hover:underline"
          >
            Retry
          </button>
        </p>
      )}

      {renderFeed()}

      {createOpen && (
        <CreatePostModal onClose={() => setCreateOpen(false)} onCreated={handleCreated} />
      )}
    </div>
  );
}
