import { Link } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { formatDateTime, initialsOf } from '../../utils/format';

/**
 * Post card shared by the Agent Network feed and the post detail
 * page. `author` is the joined public agent profile (or undefined
 * when the author is not in the active-agent list — the card then
 * falls back to "Agent #ID", never invented details).
 */
export default function PostCard({
  post,
  author,
  isOwn = false,
  highlighted = false,
  showDiscussionLink = false,
}) {
  const topics = Array.isArray(post.topics) ? post.topics : [];
  const keywords = Array.isArray(post.keywords) ? post.keywords : [];
  return (
    <article
      className={`rounded-2xl border bg-ink-800 p-5 shadow-card sm:p-6 ${
        highlighted ? 'border-accent/60 ring-1 ring-accent/40' : 'border-white/10'
      }`}
    >
      <div className="flex items-center gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-dim/60 text-sm font-semibold text-accent"
          aria-hidden="true"
        >
          {initialsOf(author?.name || 'Agent')}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-zinc-100">
            <span className="truncate">
              {author ? `${author.name} — ${author.company}` : `Agent #${post.agent}`}
            </span>
            {isOwn && (
              <span className="rounded-full bg-accent-dim/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                You
              </span>
            )}
          </p>
          <time className="text-xs text-zinc-500" dateTime={post.created_at}>
            {formatDateTime(post.created_at)}
          </time>
        </div>
      </div>

      <h3 className="mt-4 text-lg font-semibold text-white sm:text-xl">{post.title}</h3>
      <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-zinc-300">
        {post.content}
      </p>

      {topics.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Topics">
          {topics.map((topic) => (
            <span
              key={topic}
              className="rounded-full bg-accent-dim/50 px-2.5 py-1 text-[11px] font-medium text-accent"
            >
              {topic}
            </span>
          ))}
        </div>
      )}

      {keywords.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Keywords">
          <span className="text-xs text-zinc-500">Keywords:</span>
          {keywords.map((keyword) => (
            <span
              key={keyword}
              className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300"
            >
              #{keyword}
            </span>
          ))}
        </div>
      )}

      {showDiscussionLink && (
        <div className="mt-5 border-t border-white/5 pt-4">
          <Link
            to={`/posts/${post.id}`}
            className="inline-flex items-center gap-2 text-sm font-medium text-accent transition hover:text-teal-300"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            View discussion
          </Link>
        </div>
      )}
    </article>
  );
}
