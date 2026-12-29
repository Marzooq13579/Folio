import { useQuery } from "@tanstack/react-query";
import { dashboardSchema } from "@folio/contracts";
import { Link } from "react-router-dom";
import { Plus, ArrowUpRight } from "lucide-react";
import { requestJson, api } from "../../lib/http";
import { queryKeys } from "../../lib/queryKeys";
import { Loading, ErrorPanel, Empty } from "../../components/ui/Common";
/** Renders real workspace statistics and direct links to filtered content. */
export function DashboardPage() {
  const q = useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: ({ signal }) => requestJson(api + "/dashboard", dashboardSchema, { signal }),
  });
  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">{q.data?.today ?? "Your workspace"}</p>
          <h1>Overview</h1>
          <p className="muted">What's on your mind and what needs doing.</p>
        </div>
        <Link className="button" to="/notes/new">
          <Plus size={17} />
          New note
        </Link>
      </header>
      {q.isPending ? (
        <Loading />
      ) : q.error ? (
        <ErrorPanel error={q.error} retry={() => void q.refetch()} />
      ) : (
        q.data && (
          <>
            <div className="stats">
              {[
                ["Notes", q.data.noteCount, "/notes"],
                ["Pending", q.data.pendingCount, "/tasks?due=pending&view=list"],
                ["Overdue", q.data.overdueCount, "/tasks?due=overdue&view=list"],
                ["Due today", q.data.dueTodayCount, "/tasks?due=today&view=list"],
              ].map(([label, n, to]) => (
                <Link to={String(to)} key={label} className="stat">
                  <span>
                    {label}
                    <ArrowUpRight size={16} />
                  </span>
                  <strong>{n}</strong>
                </Link>
              ))}
            </div>
            <div className="overview-grid">
              <section className="panel">
                <div className="page-head">
                  <h2>Recent notes</h2>
                  <Link to="/notes">All notes</Link>
                </div>
                {q.data.recentNotes.length ? (
                  q.data.recentNotes.map((n) => (
                    <Link className="record" key={n.id} to={"/notes/" + n.id}>
                      <strong>{n.title}</strong>
                      <p>{n.body.slice(0, 130) || "No content yet"}</p>
                      <small>{new Date(n.updatedAt).toLocaleDateString()}</small>
                    </Link>
                  ))
                ) : (
                  <Empty>
                    Capture your first idea. <Link to="/notes/new">Create a note</Link>
                  </Empty>
                )}
              </section>
              <section className="panel">
                <div className="page-head">
                  <h2>Next deadlines</h2>
                  <Link to="/tasks?new=1">New task</Link>
                </div>
                {q.data.upcomingTasks.length ? (
                  q.data.upcomingTasks.map((t) => (
                    <Link className="record" key={t.id} to={"/tasks?taskId=" + t.id}>
                      <strong>{t.title}</strong>
                      <span className={t.dueDate! < q.data!.today ? "badge danger" : "badge"}>
                        {t.dueDate}
                      </span>
                    </Link>
                  ))
                ) : (
                  <Empty>No unfinished dated tasks.</Empty>
                )}
              </section>
            </div>
          </>
        )
      )}
    </>
  );
}
