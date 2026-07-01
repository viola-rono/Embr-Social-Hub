import { Switch, Route, Router as WouterRouter, useLocation, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { NotificationsProvider } from "@/contexts/NotificationsContext";
import WelcomePage from "@/pages/WelcomePage";
import AboutPage from "@/pages/AboutPage";
import LoginPage from "@/pages/auth/LoginPage";
import RegisterPage from "@/pages/auth/RegisterPage";
import OtpVerifyPage from "@/pages/auth/OtpVerifyPage";
import ForgotPasswordPage from "@/pages/auth/ForgotPasswordPage";
import HomePage from "@/pages/HomePage";
import CreatePostPage from "@/pages/CreatePostPage";
import PostDetailPage from "@/pages/PostDetailPage";
import ExplorePage from "@/pages/ExplorePage";
import InboxPage from "@/pages/InboxPage";
import ChatPage from "@/pages/ChatPage";
import NotificationsPage from "@/pages/NotificationsPage";
import ProfilePage from "@/pages/ProfilePage";
import SettingsPage from "@/pages/SettingsPage";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="embr-gradient w-10 h-10 rounded-full animate-pulse" />
    </div>
  );
  if (!user) return <Redirect to="/welcome" />;
  return <Component />;
}

function PublicOnlyRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="embr-gradient w-10 h-10 rounded-full animate-pulse" />
    </div>
  );
  if (user) return <Redirect to="/" />;
  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/welcome" component={WelcomePage} />
      <Route path="/about" component={AboutPage} />
      <Route path="/login"><PublicOnlyRoute component={LoginPage} /></Route>
      <Route path="/register"><PublicOnlyRoute component={RegisterPage} /></Route>
      <Route path="/verify-otp" component={OtpVerifyPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/"><ProtectedRoute component={HomePage} /></Route>
      <Route path="/create"><ProtectedRoute component={CreatePostPage} /></Route>
      <Route path="/post/:id"><ProtectedRoute component={PostDetailPage} /></Route>
      <Route path="/explore"><ProtectedRoute component={ExplorePage} /></Route>
      <Route path="/inbox"><ProtectedRoute component={InboxPage} /></Route>
      <Route path="/inbox/:userId"><ProtectedRoute component={ChatPage} /></Route>
      <Route path="/notifications"><ProtectedRoute component={NotificationsPage} /></Route>
      <Route path="/profile"><ProtectedRoute component={ProfilePage} /></Route>
      <Route path="/profile/:userId"><ProtectedRoute component={ProfilePage} /></Route>
      <Route path="/settings"><ProtectedRoute component={SettingsPage} /></Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function AppInner() {
  return (
    <NotificationsProvider>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <Router />
      </WouterRouter>
      <Toaster richColors position="top-center" />
    </NotificationsProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppInner />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
