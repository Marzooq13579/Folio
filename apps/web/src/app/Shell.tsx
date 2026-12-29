import { NavLink, Outlet, Navigate, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, LayoutDashboard, ListChecks, Sparkles, LogOut } from "lucide-react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { userSchema } from "@folio/contracts";
import { api, requestJson, emptyRequest, HttpError } from "../lib/http";
import { queryKeys } from "../lib/queryKeys";
import { ErrorPanel, Loading } from "../components/ui/Common";
const links = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/notes", label: "Notes", icon: BookOpen },
  { to: "/tasks", label: "Tasks", icon: ListChecks },
  { to: "/assistant", label: "Assistant", icon: Sparkles },
];
/** Protects the workspace and clears user data on logout. */
export function Shell() {
  const loc = useLocation(),
    navigate = useNavigate(),
    client = useQueryClient();
  const me = useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => requestJson(api + "/auth/me", userSchema, { signal }),
    staleTime: 30000,
  });
  const logout = useMutation({
    mutationFn: () => emptyRequest(api + "/auth/logout", "POST"),
    onSuccess: async () => {
      await client.cancelQueries();
      client.clear();
      navigate("/login", { replace: true });
    },
  });
  if (me.isPending)
    return (
      <main className="auth-wrap">
        <Loading />
      </main>
    );
  if (me.error instanceof HttpError && me.error.status === 401)
    return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (me.error)
    return (
      <main className="content">
        <ErrorPanel error={me.error} retry={() => void me.refetch()} />
      </main>
    );
  return (
    <div className="workspace">
      <aside className="rail">
        <NavLink className="brand" to="/">
          Folio<span className="brand-mark">.</span>
        </NavLink>
        <nav aria-label="Workspace">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"}>
              <Icon size={19} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <footer className="account">
          <span className="avatar">{me.data?.email[0]?.toUpperCase()}</span>
          <span className="account-email" title={me.data?.email}>
            {me.data?.email}
          </span>
          <button
            className="icon-button"
            aria-label="Log out"
            disabled={logout.isPending}
            onClick={() => logout.mutate()}
          >
            <LogOut size={18} />
          </button>
          <ErrorPanel error={logout.error} />
        </footer>
      </aside>
      <main className="content" id="main-content">
        <Outlet />
      </main>
    </div>
  );
}
