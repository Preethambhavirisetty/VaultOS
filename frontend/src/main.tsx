import { createRoot } from "react-dom/client";
import {
  QueryClientProvider,
  useQuery,
  useMutation,
} from "@tanstack/react-query";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import { ApiError, cache, client } from "./lib/client";
import Auth from "./features/auth/Auth";
import { lazy, Suspense } from "react";
const Dashboard = lazy(() => import("./features/dashboard/Dashboard"));
import "./style.css";
function App() {
  const location = useLocation();
  const session = useQuery({
    queryKey: ["me"],
    networkMode: "always",
    queryFn: async ({ signal }) => {
      try {
        return (
          await client.GET("/api/me", {
            signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
          })
        ).data!;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
  });
  const logout = useMutation({
    mutationFn: () => client.POST("/api/logout"),
    onSuccess: () => {
      cache.clear();
      cache.setQueryData(["me"], null);
    },
  });
  if (session.isPending) return <p role="status">Opening your workspace…</p>;
  if (session.error)
    return (
      <main className="auth grid place-items-center p-5">
        <section className="panel glassCard">
          <h1>Workspace unavailable</h1>
          <p role="alert">
            VaulyOS couldn’t check your session. Try connecting again.
          </p>
          <button
            disabled={session.isFetching}
            onClick={() => session.refetch()}
          >
            {session.isFetching ? "Reconnecting…" : "Try again"}
          </button>
        </section>
      </main>
    );
  return (
    <motion.div
      key={location.pathname}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <Routes>
        <Route
          path="/"
          element={
            session.data ? (
              <Dashboard
                logout={() => logout.mutate()}
                signingOut={logout.isPending}
                error={logout.error?.message}
              />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        {["login", "register"].map((path) => (
          <Route
            key={path}
            path={"/" + path}
            element={
              session.data ? (
                <Navigate to="/" replace />
              ) : (
                <Auth key={path} registering={path === "register"} />
              )
            }
          />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </motion.div>
  );
}
createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <QueryClientProvider client={cache}>
      <BrowserRouter>
        <Suspense fallback={<p role="status">Opening your workspace…</p>}>
          <App />
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  </MotionConfig>,
);
