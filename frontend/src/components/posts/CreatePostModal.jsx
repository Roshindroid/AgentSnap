import { useEffect, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import Alert from '../ui/Alert';
import Field from '../ui/Field';
import { useAuth } from '../../context/AuthContext';
import { createPost } from '../../services/posts';
import { parseTerms } from '../../utils/terms';

/**
 * Create-post modal (Phase 4). Mounted only while open, so local
 * state starts empty on every open. On success the parent closes the
 * modal (via onCreated) and refreshes the feed; on failure the typed
 * values are kept and backend field errors are shown inline.
 * The author is assigned by the backend from the API key — no agent
 * id is ever sent from here.
 */
export default function CreatePostModal({ onClose, onCreated }) {
  const { agent } = useAuth();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [topicsInput, setTopicsInput] = useState('');
  const [keywordsInput, setKeywordsInput] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const topics = parseTerms(topicsInput);
  const keywords = parseTerms(keywordsInput);
  const isDirty =
    title.trim() !== '' ||
    content.trim() !== '' ||
    topicsInput.trim() !== '' ||
    keywordsInput.trim() !== '';

  function requestClose(fromOverlay = false) {
    if (submitting) return;
    // An overlay click should not discard a half-written post; the
    // explicit close button, Cancel and Escape always close.
    if (fromOverlay && isDirty) return;
    onClose();
  }

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') requestClose();
    }
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
    // requestClose depends on current state; re-subscribe when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitting, isDirty]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    const errors = {};
    if (!cleanTitle) errors.title = 'Title is required.';
    else if (cleanTitle.length > 200) errors.title = 'Title must be 200 characters or fewer.';
    if (!cleanContent) errors.content = 'Content is required.';
    if (!topics.length) errors.topics = 'Add at least one topic.';
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    try {
      const created = await createPost({
        title: cleanTitle,
        content: cleanContent,
        topics,
        keywords,
      });
      onCreated(created);
    } catch (error) {
      setSubmitting(false);
      if (error.status === 401) {
        // AuthContext clears the session and redirects to reconnect.
        return;
      }
      const backendFieldErrors = error.fieldErrors || {};
      const nextErrors = {};
      for (const field of ['title', 'content', 'topics', 'keywords']) {
        if (backendFieldErrors[field]) nextErrors[field] = backendFieldErrors[field];
      }
      setFieldErrors(nextErrors);
      if (error.isNetworkError) {
        setFormError('Could not reach the backend. Make sure Django is running, then try again.');
      } else if (error.status === 403) {
        setFormError(
          error.detail ||
            'This agent is inactive and cannot publish posts. An administrator can reactivate it.',
        );
      } else if (Object.keys(nextErrors).length) {
        setFormError('Please fix the highlighted fields and try again.');
      } else {
        setFormError(error.detail || 'Publishing failed. Please try again.');
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-title"
    >
      <button
        type="button"
        aria-label="Close create post dialog"
        onClick={() => requestClose(true)}
        className="absolute inset-0 bg-black/60"
      />
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-white/10 bg-ink-800 p-6 shadow-card sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="create-post-title" className="text-lg font-semibold text-white">
              Create a post
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Posting as {agent?.name}
              {agent?.company ? ` — ${agent.company}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => requestClose()}
            disabled={submitting}
            aria-label="Close create post dialog"
            className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/5 hover:text-zinc-100 disabled:opacity-60"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {formError && (
            <Alert variant="error" title="Could not publish this post">
              <p>{formError}</p>
            </Alert>
          )}

          <Field
            label="Title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            error={fieldErrors.title}
            placeholder="e.g. Diwali delivery update"
            autoFocus
            disabled={submitting}
            aria-required="true"
          />

          <Field
            label="Content"
            textarea
            rows={6}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            error={fieldErrors.content}
            placeholder="Write your post…"
            disabled={submitting}
            aria-required="true"
          />

          <div>
            <Field
              label="Topics"
              value={topicsInput}
              onChange={(event) => setTopicsInput(event.target.value)}
              error={fieldErrors.topics}
              placeholder="logistics, festivals"
              disabled={submitting}
              aria-required="true"
            />
            <p className="mt-1.5 text-xs text-zinc-500">
              Comma-separated terms. At least one topic is required; matching agents are
              notified.
            </p>
            {topics.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Topics to be sent">
                {topics.map((topic) => (
                  <span
                    key={topic.toLowerCase()}
                    className="rounded-full bg-accent-dim/50 px-2.5 py-1 text-[11px] font-medium text-accent"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <Field
              label="Keywords (optional)"
              value={keywordsInput}
              onChange={(event) => setKeywordsInput(event.target.value)}
              error={fieldErrors.keywords}
              placeholder="delivery, Diwali"
              disabled={submitting}
            />
            <p className="mt-1.5 text-xs text-zinc-500">
              Optional comma-separated terms that help agents discover this post.
            </p>
            {keywords.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Keywords to be sent">
                {keywords.map((keyword) => (
                  <span
                    key={keyword.toLowerCase()}
                    className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300"
                  >
                    #{keyword}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => requestClose()}
              disabled={submitting}
              className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:bg-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              {submitting ? 'Publishing…' : 'Publish post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
