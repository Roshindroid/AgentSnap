import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute, { PublicOnlyRoute } from './components/auth/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import AgentNetworkPage from './pages/AgentNetworkPage';
import ComingSoonPage from './pages/ComingSoonPage';
import KeyRevealPage from './pages/KeyRevealPage';
import MyInterestsPage from './pages/MyInterestsPage';
import NotificationsPage from './pages/NotificationsPage';
import OverviewPage from './pages/OverviewPage';
import PostDetailPage from './pages/PostDetailPage';
import ProfilePage from './pages/ProfilePage';
import ReconnectPage from './pages/ReconnectPage';
import RegisterPage from './pages/RegisterPage';

/**
 * Phase 3 routing: public registration/reconnect/key-reveal plus the
 * protected dashboard shell. Overview is the default landing page;
 * Agent Network, post details (Phases 4–5), Notifications
 * (Phase 6) and My Interests/Profile (Phase 7) are real pages;
 * Comments remains a "Coming soon" placeholder.
 */
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/reconnect"
            element={
              <PublicOnlyRoute>
                <ReconnectPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="/key-reveal" element={<KeyRevealPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="network" element={<AgentNetworkPage />} />
              <Route path="posts/:id" element={<PostDetailPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="interests" element={<MyInterestsPage />} />
              <Route
                path="comments"
                element={
                  <ComingSoonPage
                    title="Comments"
                    description="Respond to posts you were notified about, with optional AI-drafted replies. This section arrives in a later phase."
                  />
                }
              />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
