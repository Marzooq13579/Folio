import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useBlocker } from "react-router-dom";
import { noteListQuerySchema, notePageSchema, noteSchema, type Note } from "@folio/contracts";
import { api, requestJson, mutate, emptyRequest, queryPath, HttpError } from "../../lib/http";
import { queryKeys } from "../../lib/queryKeys";
import { Loading, Empty, ErrorPanel, Pagination, useDebounce } from "../../components/ui/Common";
import { useLabels, LabelsDialog } from "./Labels";
import { Plus, Search, Tags } from "lucide-react";
/** Note list filters and split detail view. */
export function NotesPage() {
  const { id } = useParams(),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [tag, setTag] = useState(""),
    [sort, setSort] = useState("updatedAt"),
    [order, setOrder] = useState("desc"),
    [page, setPage] = useState(1),
    [labels, setLabels] = useState(false);
  const q = useDebounce(search),
    { categories, tags } = useLabels();
  const filters = noteListQuerySchema.parse({
    q,
    categoryId: category || undefined,
    tagId: tag || undefined,
    sort,
    order,
    page,
    pageSize: 12,
  });
  const notes = useQuery({
    queryKey: queryKeys.notes.list(filters),
    queryFn: ({ signal }) => requestJson(queryPath("/notes", filters), notePageSchema, { signal }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Notes</h1>
          <p className="muted">Capture ideas, organize and retrieve knowledge.</p>
        </div>
        <div className="toolbar">
          <button className="secondary" onClick={() => setLabels(true)}>
            <Tags size={16} />
            Labels
          </button>
          <Link className="button" to="/notes/new">
            <Plus size={16} />
            New note
          </Link>
        </div>
      </header>
      <div className={"notes-layout " + (id ? "has-editor" : "")}>
        <section className="panel note-list">
          <div className="filter-stack">
            <label className="search">
              <Search size={17} />
              <input
                aria-label="Search notes"
                placeholder="Search notes"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <select
              aria-label="Category filter"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All categories</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Tag filter"
              value={tag}
              onChange={(e) => {
                setTag(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All tags</option>
              {tags.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort notes"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              <option value="updatedAt">Recently updated</option>
              <option value="createdAt">Newest first</option>
              <option value="title">Title</option>
            </select>
            <select
              aria-label="Note sort order"
              value={order}
              onChange={(e) => {
                setOrder(e.target.value);
                setPage(1);
              }}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
            <button
              className="secondary"
              onClick={() => {
                setSearch("");
                setCategory("");
                setTag("");
                setPage(1);
              }}
            >
              Clear filters
            </button>
          </div>
          {notes.isPending ? (
            <Loading />
          ) : notes.error ? (
            <ErrorPanel error={notes.error} retry={() => void notes.refetch()} />
          ) : notes.data?.items.length ? (
            notes.data.items.map((n) => (
              <Link
                className={"record note-record " + (id === n.id ? "selected" : "")}
                to={"/notes/" + n.id}
                key={n.id}
              >
                <strong>{n.title}</strong>
                <p>{n.body.slice(0, 95) || "Empty note"}</p>
                <small>{new Date(n.updatedAt).toLocaleDateString()}</small>
              </Link>
            ))
          ) : (
            <Empty>
              No notes match. <Link to="/notes/new">Create a note</Link>
            </Empty>
          )}
          {notes.data && <Pagination {...notes.data} onPage={setPage} />}
        </section>
        <section className="panel editor">
          {id ? (
            <NoteEditor key={id} id={id} />
          ) : (
            <Empty>Select a note to read and edit, or create a new one.</Empty>
          )}
        </section>
      </div>
      {labels && <LabelsDialog onClose={() => setLabels(false)} />}
    </>
  );
}
/** Loads an owned note before creating a draft editor. */
function NoteEditor({ id }: { id: string }) {
  const detail = useQuery({
    queryKey: queryKeys.notes.detail(id),
    queryFn: ({ signal }) => requestJson(api + "/notes/" + id, noteSchema, { signal }),
    enabled: id !== "new",
  });
  if (id === "new") return <DraftEditor />;
  if (detail.isPending) return <Loading />;
  if (detail.error) return <ErrorPanel error={detail.error} retry={() => void detail.refetch()} />;
  return <DraftEditor note={detail.data} />;
}
/** Preserves unsaved input on conflicts and only retries after explicit version refresh. */
function DraftEditor({ note }: { note?: Note }) {
  const [title, setTitle] = useState(note?.title ?? ""),
    [body, setBody] = useState(note?.body ?? ""),
    [categoryId, setCategory] = useState(note?.categoryId ?? ""),
    [tagIds, setTags] = useState(note?.tagIds ?? []),
    [version, setVersion] = useState(note?.version),
    [baseline, setBaseline] = useState(JSON.stringify([title, body, categoryId, tagIds])),
    [message, setMessage] = useState("");
  const client = useQueryClient(),
    navigate = useNavigate(),
    { categories, tags } = useLabels();
  const dirty = baseline !== JSON.stringify([title, body, categoryId, tagIds]);
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (confirm("Discard unsaved changes?")) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [dirty]);
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["notes"] });
    void client.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const save = useMutation({
    mutationFn: () =>
      mutate(api + "/notes" + (note ? "/" + note.id : ""), noteSchema, note ? "PATCH" : "POST", {
        title,
        body,
        categoryId: categoryId || null,
        tagIds,
        ...(note ? { version } : {}),
      }),
    onSuccess: (n) => {
      setVersion(n.version);
      setBaseline(JSON.stringify([title, body, categoryId, tagIds]));
      setMessage("Saved");
      client.setQueryData(queryKeys.notes.detail(n.id), n);
      refresh();
    },
  });
  useEffect(() => {
    if (!note && save.data && !dirty) navigate("/notes/" + save.data.id, { replace: true });
  }, [note, save.data, dirty, navigate]);
  const remove = useMutation({
    mutationFn: () => emptyRequest(api + "/notes/" + note!.id + "?version=" + version),
    onSuccess: () => {
      setBaseline(JSON.stringify([title, body, categoryId, tagIds]));
      refresh();
    },
  });
  useEffect(() => {
    if (remove.isSuccess && !dirty) navigate("/notes");
  }, [remove.isSuccess, dirty, navigate]);
  const reload = useMutation({
    mutationFn: () => requestJson(api + "/notes/" + note!.id, noteSchema),
    onSuccess: (n) => {
      setVersion(n.version);
      setMessage("Latest version loaded. Your draft is retained; review and save to reapply.");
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
      <div className="page-head">
        <Link to="/notes">← All notes</Link>
        <small role="status">{dirty ? "Unsaved changes" : message}</small>
      </div>
      <label>
        Title
        <input
          className="title-input"
          required
          maxLength={160}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        Category
        <select
          aria-label="Category"
          value={categoryId}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">Uncategorized</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Tags</legend>
        <div className="chips">
          {tags.data?.map((t) => (
            <label className="check chip" key={t.id}>
              <input
                type="checkbox"
                checked={tagIds.includes(t.id)}
                onChange={(e) =>
                  setTags(e.target.checked ? [...tagIds, t.id] : tagIds.filter((x) => x !== t.id))
                }
              />
              {t.name}
            </label>
          ))}
        </div>
        {tagIds.length > 0 && (
          <button type="button" className="secondary" onClick={() => setTags([])}>
            Clear tags
          </button>
        )}
      </fieldset>
      <label>
        Note
        <textarea
          aria-label="Note"
          className="note-body"
          maxLength={30000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Start writing…"
        />
      </label>
      <ErrorPanel error={save.error ?? remove.error ?? reload.error} />
      {((save.error instanceof HttpError && save.error.status === 409) ||
        (remove.error instanceof HttpError && remove.error.status === 409)) && (
        <button type="button" className="secondary" onClick={() => reload.mutate()}>
          Load latest version, keep draft
        </button>
      )}
      <div className="toolbar">
        <button disabled={save.isPending || remove.isPending}>
          {save.isPending ? "Saving…" : "Save note"}
        </button>
        {note && (
          <button
            type="button"
            className="danger"
            disabled={remove.isPending}
            onClick={() => {
              if (confirm("Delete this note permanently?")) remove.mutate();
            }}
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
