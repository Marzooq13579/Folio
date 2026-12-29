import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import {
  taskListQuerySchema,
  taskPageSchema,
  taskSchema,
  type Task,
  type TaskStatus,
  type TaskListQuery,
  type TaskPriority,
} from "@folio/contracts";
import { api, requestJson, mutate, emptyRequest, queryPath, HttpError } from "../../lib/http";
import { queryKeys } from "../../lib/queryKeys";
import {
  Dialog,
  Empty,
  ErrorPanel,
  Loading,
  Pagination,
  useDebounce,
} from "../../components/ui/Common";
import { Plus, Search } from "lucide-react";
const statuses: TaskStatus[] = ["todo", "in_progress", "done"];
const statusName = { todo: "To do", in_progress: "In progress", done: "Done" };
/** Presents the board and list over the same task API and URL filters. */
export function TasksPage() {
  const [params, setParams] = useSearchParams(),
    [search, setSearch] = useState(params.get("q") ?? ""),
    [mobile, setMobile] = useState<TaskStatus>("todo");
  const q = useDebounce(search),
    view = params.get("view") === "list" ? "list" : "board",
    status = taskListQuerySchema.shape.status.safeParse(params.get("status") ?? undefined).data,
    priority = taskListQuerySchema.shape.priority.safeParse(
      params.get("priority") ?? undefined,
    ).data,
    due = taskListQuerySchema.shape.due.safeParse(params.get("due") ?? undefined).data;
  const sort =
      taskListQuerySchema.shape.sort.safeParse(params.get("sort") ?? undefined).data ?? "updatedAt",
    order = params.get("order") === "asc" ? "asc" : "desc";
  const filters = taskListQuerySchema.parse({ q, priority, due, sort, order, pageSize: 10 });
  const set = (key: string, value: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  const open = (id: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.delete("new");
      next.set("taskId", id);
      return next;
    });
  const close = () =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.delete("new");
      next.delete("taskId");
      return next;
    });
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Tasks</h1>
          <p className="muted">Make priorities visible and keep moving.</p>
        </div>
        <button onClick={() => set("new", "1")}>
          <Plus size={17} />
          New task
        </button>
      </header>
      <div className="toolbar filters">
        <label className="search">
          <Search size={17} />
          <input
            aria-label="Search tasks"
            placeholder="Search tasks"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              set("q", e.target.value);
            }}
          />
        </label>
        <select
          aria-label="Priority filter"
          value={priority ?? ""}
          onChange={(e) => set("priority", e.target.value)}
        >
          <option value="">All priorities</option>
          {["high", "medium", "low"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Due filter"
          value={due ?? ""}
          onChange={(e) => set("due", e.target.value)}
        >
          <option value="">Any due date</option>
          <option value="pending">Pending</option>
          <option value="today">Due today</option>
          <option value="overdue">Overdue</option>
        </select>
        <select aria-label="Sort tasks" value={sort} onChange={(e) => set("sort", e.target.value)}>
          <option value="updatedAt">Updated</option>
          <option value="dueDate">Due date</option>
          <option value="priority">Priority</option>
          <option value="title">Title</option>
        </select>
        <select
          aria-label="Sort order"
          value={order}
          onChange={(e) => set("order", e.target.value)}
        >
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </select>
        <div className="segmented">
          <button
            className={view === "board" ? "" : "secondary"}
            onClick={() => set("view", "board")}
          >
            Board
          </button>
          <button
            className={view === "list" ? "" : "secondary"}
            onClick={() => set("view", "list")}
          >
            List
          </button>
        </div>
      </div>
      {view === "board" ? (
        <>
          <div className="mobile-tabs">
            {statuses.map((s) => (
              <button
                key={s}
                className={mobile === s ? "" : "secondary"}
                onClick={() => setMobile(s)}
              >
                {statusName[s]}
              </button>
            ))}
          </div>
          <div className="board">
            {statuses.map((s) => (
              <TaskGroup
                key={JSON.stringify([filters, s])}
                filters={{ ...filters, status: s }}
                title={statusName[s]}
                onOpen={open}
                hiddenMobile={s !== mobile}
              />
            ))}
          </div>
        </>
      ) : (
        <>
          <select
            aria-label="Status filter"
            value={status ?? ""}
            onChange={(e) => set("status", e.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {statusName[s]}
              </option>
            ))}
          </select>
          <TaskGroup
            key={JSON.stringify([filters, status])}
            filters={{ ...filters, status }}
            title="All tasks"
            onOpen={open}
            list
          />
        </>
      )}
      {(params.has("new") || params.has("taskId")) && (
        <TaskDialog
          key={params.get("taskId") ?? "new"}
          id={params.get("taskId") ?? undefined}
          onClose={close}
        />
      )}
    </>
  );
}
/** Loads an independent status page and supports keyboard-accessible card movement. */
function TaskGroup({
  filters,
  title,
  onOpen,
  hiddenMobile,
  list,
}: {
  filters: TaskListQuery;
  title: string;
  onOpen: (id: string) => void;
  hiddenMobile?: boolean;
  list?: boolean;
}) {
  const [page, setPage] = useState(1),
    client = useQueryClient(),
    f = { ...filters, page };
  const query = useQuery({
    queryKey: queryKeys.tasks.list(f),
    queryFn: ({ signal }) => requestJson(queryPath("/tasks", f), taskPageSchema, { signal }),
    placeholderData: keepPreviousData,
  });
  const move = useMutation({
    mutationFn: ({ task, status }: { task: Task; status: TaskStatus }) =>
      mutate(api + "/tasks/" + task.id, taskSchema, "PATCH", { status, version: task.version }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["tasks"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: () => {
      void query.refetch();
    },
  });
  return (
    <section
      className={
        "task-group " + (list ? "list-group " : "") + (hiddenMobile ? "mobile-hidden" : "")
      }
    >
      <div className="page-head">
        <h2>{title}</h2>
        <span className="badge">{query.data?.total ?? "…"}</span>
      </div>
      <ErrorPanel error={move.error} />
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorPanel error={query.error} retry={() => void query.refetch()} />
      ) : query.data?.items.length ? (
        query.data.items.map((t) => (
          <article className="task-card" key={t.id}>
            <button className="task-title" onClick={() => onOpen(t.id)}>
              {t.title}
            </button>
            <p>{t.description.slice(0, 100)}</p>
            <div className="chips">
              <span className={"badge " + (t.priority === "high" ? "high" : "")}>{t.priority}</span>
              <span className="badge">{t.dueDate ?? "No deadline"}</span>
              {list && <span className="badge">{statusName[t.status]}</span>}
            </div>
            <label className="move">
              Move to
              <select
                aria-label={"Move " + t.title}
                value={t.status}
                disabled={move.isPending}
                onChange={(e) => move.mutate({ task: t, status: e.target.value as TaskStatus })}
              >
                {statuses.map((s) => (
                  <option value={s} key={s}>
                    {statusName[s]}
                  </option>
                ))}
              </select>
            </label>
          </article>
        ))
      ) : (
        <Empty>No tasks here.</Empty>
      )}
      {query.data && <Pagination {...query.data} onPage={setPage} />}
    </section>
  );
}
/** Fetches an existing task or opens an empty draft. */
function TaskDialog({ id, onClose }: { id?: string; onClose: () => void }) {
  const detail = useQuery({
    queryKey: queryKeys.tasks.detail(id ?? ""),
    queryFn: ({ signal }) => requestJson(api + "/tasks/" + id, taskSchema, { signal }),
    enabled: !!id,
  });
  return (
    <Dialog title={id ? "Edit task" : "New task"} onClose={onClose}>
      {!id ? (
        <TaskForm onClose={onClose} />
      ) : detail.isPending ? (
        <Loading />
      ) : detail.error ? (
        <ErrorPanel error={detail.error} />
      ) : (
        <TaskForm task={detail.data} onClose={onClose} />
      )}
    </Dialog>
  );
}
/** Edits all task fields and retains the draft if a save fails. */
function TaskForm({ task, onClose }: { task?: Task; onClose: () => void }) {
  const [title, setTitle] = useState(task?.title ?? ""),
    [description, setDescription] = useState(task?.description ?? ""),
    [priority, setPriority] = useState<TaskPriority>(task?.priority ?? "medium"),
    [status, setStatus] = useState<TaskStatus>(task?.status ?? "todo"),
    [dueDate, setDue] = useState(task?.dueDate ?? ""),
    [version, setVersion] = useState(task?.version),
    [notice, setNotice] = useState("");
  const client = useQueryClient();
  const done = () => {
    void client.invalidateQueries({ queryKey: ["tasks"] });
    void client.invalidateQueries({ queryKey: ["dashboard"] });
    onClose();
  };
  const save = useMutation({
    mutationFn: () =>
      mutate(api + "/tasks" + (task ? "/" + task.id : ""), taskSchema, task ? "PATCH" : "POST", {
        title,
        description,
        priority,
        status,
        dueDate: dueDate || null,
        ...(task ? { version } : {}),
      }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () => emptyRequest(api + "/tasks/" + task!.id + "?version=" + version),
    onSuccess: done,
  });
  const reload = useMutation({
    mutationFn: () => requestJson(api + "/tasks/" + task!.id, taskSchema),
    onSuccess: (t) => {
      setVersion(t.version);
      setNotice("Latest version loaded; review your retained draft before saving.");
    },
  });
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <label>
        Title
        <input
          autoFocus
          required
          maxLength={160}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        Description
        <textarea
          aria-label="Description"
          maxLength={4000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <label>
        Priority
        <select
          aria-label="Priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority)}
        >
          {["low", "medium", "high"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label>
        Status
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as TaskStatus)}
        >
          {statuses.map((s) => (
            <option key={s} value={s}>
              {statusName[s]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Due date
        <input type="date" value={dueDate} onChange={(e) => setDue(e.target.value)} />
      </label>
      <ErrorPanel error={save.error ?? remove.error ?? reload.error} />
      <p role="status">{notice}</p>
      {((save.error instanceof HttpError && save.error.status === 409) ||
        (remove.error instanceof HttpError && remove.error.status === 409)) && (
        <button type="button" className="secondary" onClick={() => reload.mutate()}>
          Load latest version, keep draft
        </button>
      )}
      <div className="toolbar">
        <button disabled={save.isPending || remove.isPending}>
          {save.isPending ? "Saving…" : "Save task"}
        </button>
        {task && (
          <button
            className="danger"
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              if (confirm("Delete this task?")) remove.mutate();
            }}
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
