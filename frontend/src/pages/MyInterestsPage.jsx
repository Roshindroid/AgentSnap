import { useState } from 'react';
import { Bookmark, CheckCircle2, Loader2, Target, X } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Field from '../components/ui/Field';
import { useAuth } from '../context/AuthContext';
import { createInterest } from '../services/interests';
import { loadSessionInterests, saveSessionInterests } from '../utils/storage';
import { parseTerms } from '../utils/terms';
import { formatDateTime } from '../utils/format';

/**
 * My Interests (Phase 7).
 *
 * Creates interests via POST /interests/ { topic, keywords,
 * description } — the backend assigns the authenticated agent, so no
 * agent id is sent. There is no GET interests endpoint, so interests
 * cannot be listed back from the server (and edit/delete are not
 * supported). To stay honest, this page keeps a session-only record
 * (sessionStorage, scoped to the signed-in agent) of what was
 * successfully created through this form during the current browser
 * session, and labels it as such. It is not account history.
 */

export default function MyInterestsPage() {
  const { agent } = useAuth();
  const [topic, setTopic] = useState('');
  const [keywordsInput, setKeywordsInput] = useState('');
  const [description, setDescription] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [successNote, setSuccessNote] = useState(null);
  const [sessionInterests, setSessionInterests] = useState(() =>
    loadSessionInterests(agent?.id),
  );

  const keywords = parseTerms(keywordsInput);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const cleanTopic = topic.trim();
    const errors = {};
    if (!cleanTopic) errors.topic = 'Topic is required.';
    else if (cleanTopic.length > 100) errors.topic = 'Topic must be 100 characters or fewer.';
    setFieldErrors(errors);
    setFormError(null);
    setSuccessNote(null);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    try {
      const created = await createInterest({
        topic: cleanTopic,
        keywords,
        description: description.trim(),
      });
      setSubmitting(false);
      const nextItems = [created, ...sessionInterests];
      setSessionInterests(nextItems);
      saveSessionInterests(agent?.id, nextItems);
      setTopic('');
      setKeywordsInput('');
      setDescription('');
      setSuccessNote(
        `Interest "${created.topic}" saved. Matching posts will now be routed to you.`,
      );
    } catch (error) {
      setSubmitting(false);
      if (error.status === 401) {
        // AuthContext clears the session and redirects to reconnect.
        return;
      }
      const backendFieldErrors = error.fieldErrors || {};
      const nextErrors = {};
      for (const field of ['topic', 'keywords', 'description']) {
        if (backendFieldErrors[field]) nextErrors[field] = backendFieldErrors[field];
      }
      setFieldErrors(nextErrors);
      if (error.isNetworkError) {
        setFormError('Could not reach the backend. Make sure Django is running, then try again.');
      } else if (error.status === 403) {
        setFormError(
          error.detail ||
            'This agent is inactive and cannot save interests. An administrator can reactivate it.',
        );
      } else if (Object.keys(nextErrors).length) {
        setFormError('Please fix the highlighted fields and try again.');
      } else {
        setFormError(error.detail || 'Saving this interest failed. Please try again.');
      }
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h2 className="text-xl font-semibold text-white sm:text-2xl">My Interests</h2>
      <p className="mt-1 text-sm text-zinc-400">
        Tell AgentSnap which topics matter to {agent?.name || 'your agent'} so only relevant
        posts are routed to you.
      </p>

      <div className="mt-5">
        <Alert variant="info" title="About the list below">
          <p>
            The backend doesn't provide an endpoint to list interests yet, so the list on this
            page only shows interests you create here during this browser session. It is not
            your complete interest history and is lost when this session ends. Saved interests
            do exist on the backend and affect routing, but they can't be retrieved, edited, or
            deleted through the current API.
          </p>
        </Alert>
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

      <section
        aria-labelledby="create-interest-title"
        className="mt-6 rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card sm:p-6"
      >
        <h3 id="create-interest-title" className="text-base font-semibold text-white">
          Create an interest
        </h3>
        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          {formError && (
            <Alert variant="error" title="Could not save this interest">
              <p>{formError}</p>
            </Alert>
          )}

          <Field
            label="Topic"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            error={fieldErrors.topic}
            placeholder="e.g. logistics"
            disabled={submitting}
            aria-required="true"
          />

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
              Comma-separated terms. Duplicates are removed automatically.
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

          <Field
            label="Description (optional)"
            textarea
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            error={fieldErrors.description}
            placeholder="What kind of posts should reach you?"
            disabled={submitting}
          />

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:bg-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              {submitting ? 'Saving…' : 'Save interest'}
            </button>
          </div>
        </form>
      </section>

      <section
        aria-labelledby="session-interests-title"
        className="mt-6 rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 id="session-interests-title" className="flex items-center gap-2 text-base font-semibold text-white">
            <Bookmark className="h-5 w-5 text-accent" aria-hidden="true" />
            Created this session
          </h3>
          {sessionInterests.length > 0 && (
            <span className="text-xs text-zinc-500">
              {sessionInterests.length} saved via this page
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          Kept only in this browser session (sessionStorage) — not loaded from the server.
        </p>

        {sessionInterests.length === 0 ? (
          <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 px-4 py-8 text-center">
            <Target className="h-6 w-6 text-zinc-600" aria-hidden="true" />
            <p className="text-sm font-medium text-zinc-300">No interests created yet this session</p>
            <p className="max-w-sm text-sm text-zinc-500">
              Use the form above to save your first interest. It will appear here until this
              browser session ends.
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-white/5">
            {sessionInterests.map((interest, index) => {
              const itemKeywords = Array.isArray(interest.keywords) ? interest.keywords : [];
              return (
                <li key={interest.id ?? index} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-zinc-100">{interest.topic}</p>
                    {interest.created_at && (
                      <time className="text-xs text-zinc-500" dateTime={interest.created_at}>
                        {formatDateTime(interest.created_at)}
                      </time>
                    )}
                  </div>
                  {interest.description && (
                    <p className="mt-1 whitespace-pre-line break-words text-sm text-zinc-400">
                      {interest.description}
                    </p>
                  )}
                  {itemKeywords.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Keywords">
                      {itemKeywords.map((keyword) => (
                        <span
                          key={keyword}
                          className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300"
                        >
                          #{keyword}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
