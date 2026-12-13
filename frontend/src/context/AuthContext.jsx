import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchCurrentAgent } from '../services/agents';
import { getAuthToken, setAuthToken, setUnauthorizedHandler } from '../services/api';
import {
  clearSession,
  clearSessionInterests,
  loadSession,
  sanitizeAgentProfile,
  saveSession,
} from '../utils/storage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [agent, setAgent] = useState(null);
  const [ready, setReady] = useState(false);
  const loggingOutRef = useRef(false);

  // Disconnect: clear the active session (the only place the raw API
  // key is stored) and this session's interests. Identity lives in
  // the backend database, so any agent can reconnect afterwards by
  // pasting its key — no browser-side profile retention involved.
  const logout = useCallback(() => {
    setAgent(null);
    setAuthToken(null);
    clearSession();
    clearSessionInterests();
  }, []);

  // Restore a previous session from sessionStorage (same browser tab
  // session), then re-verify it against the backend. The cached
  // profile is only an optimistic placeholder for the first render:
  // GET /agents/me/ replaces it with the server's profile for the
  // stored key, so a tampered sessionStorage entry cannot forge an
  // identity. A 401/403 from that check ends the session; a network
  // failure keeps the cached session (data calls still require the
  // backend to accept the key).
  useEffect(() => {
    const saved = loadSession();
    if (!saved) {
      setReady(true);
      return undefined;
    }
    setAgent(sanitizeAgentProfile(saved.agent) || saved.agent);
    setAuthToken(saved.apiKey);
    setReady(true);
    fetchCurrentAgent({ skipUnauthorizedHandling: true })
      .then((serverAgent) => {
        if (getAuthToken() !== saved.apiKey) return;
        const agent = sanitizeAgentProfile(serverAgent) || serverAgent;
        setAgent(agent);
        saveSession(agent, saved.apiKey);
      })
      .catch((error) => {
        if (getAuthToken() !== saved.apiKey) return;
        if (error.status === 401 || error.status === 403) {
          logout();
          if (location.pathname !== '/reconnect') {
            navigate('/reconnect', {
              replace: true,
              state: { reason: 'session-expired' },
            });
          }
        }
      });
    return undefined;
    // Runs once on mount by design; `location`/`navigate` are the
    // initial router values captured for the redirect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Any 401 from an authenticated call means the session key is no
  // longer valid: clear it and send the user to reconnect. 403s are
  // deliberately not handled here (shown as access-denied, kept logged in).
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      logout();
      if (location.pathname !== '/reconnect') {
        navigate('/reconnect', {
          replace: true,
          state: { reason: 'session-expired' },
        });
      }
      loggingOutRef.current = false;
    });
    return () => setUnauthorizedHandler(null);
  }, [location.pathname, logout, navigate]);

  const login = useCallback((agentProfile, apiKey) => {
    const agent = sanitizeAgentProfile(agentProfile) || agentProfile;
    setAgent(agent);
    setAuthToken(apiKey);
    saveSession(agent, apiKey);
  }, []);

  const value = useMemo(
    () => ({
      agent,
      apiKey: getAuthToken(),
      isAuthenticated: Boolean(agent),
      ready,
      login,
      logout,
    }),
    [agent, ready, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
