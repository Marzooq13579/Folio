import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  assistantResponseSchema,
  taskSchema,
  type AssistantQuery,
  type AssistantResponse,
} from "@folio/contracts";
import { Link } from "react-router-dom";
import { Sparkles, ArrowUpRight } from "lucide-react";
import { api, mutate } from "../../lib/http";
import { ErrorPanel, Empty } from "../../components/ui/Common";

const modes = [
  ["ask", "Ask notes"],
  ["summary", "Summarize notes"],
  ["draftTask", "Create task"],
  ["pending", "Pending tasks"],
  ["overdue", "Overdue tasks"],
] as const;

/** Shows the validated draft and saves it only after explicit user confirmation. */
function TaskDraft({ draft }: { draft: NonNullable<AssistantResponse["draft"]> }) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () => mutate(api + "/tasks", taskSchema, "POST", draft),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["tasks"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  return (
    <div className="record">
      <h3>{draft.title}</h3>
      <p className="preserve">{draft.description}</p>
      <p>
        Priority: {draft.priority} · Due: {draft.dueDate ?? "No due date"} · To do
      </p>
      {save.data ? (
        <Link to={"/tasks?taskId=" + save.data.id}>Task created — view task</Link>
      ) : (
        <button disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Creating…" : "Confirm and create task"}
        </button>
      )}
      <ErrorPanel error={save.error} />
    </div>
  );
}

/** Provides grounded note questions, summaries, task drafts and deterministic task lookups. */
export function AssistantPage() {
  const [mode, setMode] = useState<AssistantQuery["mode"]>("ask"),
    [question, setQuestion] = useState("");
  const result = useMutation({
    mutationFn: (input: AssistantQuery) =>
      mutate(api + "/assistant/query", assistantResponseSchema, "POST", input),
  });
  const textMode = mode === "ask" || mode === "draftTask",
    taskLookup = mode === "pending" || mode === "overdue";
  const submit = () => result.mutate(textMode ? { mode, question } : { mode });
  return (
    <>
      <header>
        <h1>Assistant</h1>
        <p className="muted">Find answers in your own workspace.</p>
      </header>
      <section className="panel assistant">
        <div className="toolbar segmented">
          {modes.map(([m, label]) => (
            <button
              key={m}
              className={mode === m ? "" : "secondary"}
              disabled={result.isPending}
              onClick={() => {
                setMode(m);
                setQuestion("");
                result.reset();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {textMode ? (
            <label>
              {mode === "ask" ? "Question" : "Task instruction"}
              <textarea
                aria-label={mode === "ask" ? "Question" : "Task instruction"}
                required
                maxLength={500}
                placeholder={
                  mode === "ask"
                    ? "Where does the Sunrise run start?"
                    : "Remind me to finish the report tomorrow, high priority"
                }
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </label>
          ) : (
            <p>
              {mode === "summary"
                ? "Summarize up to 12 recent notes with sources. Longer notes use bounded excerpts."
                : "Show the first five " + mode + " tasks and total count."}
            </p>
          )}
          <p className="muted">
            {taskLookup
              ? "Task lookups never call the model."
              : mode === "draftTask"
                ? "Your instruction is sent to the AI provider. Review the draft before saving."
                : "Selected owned note excerpts are sent to the configured AI provider."}
          </p>
          <button disabled={result.isPending}>
            <Sparkles size={17} />
            {result.isPending
              ? "Working."
              : mode === "ask"
                ? "Ask Folio"
                : mode === "summary"
                  ? "Summarize"
                  : mode === "draftTask"
                    ? "Prepare task"
                    : "Find tasks"}
          </button>
        </form>
        <ErrorPanel error={result.error} retry={submit} />
        {result.data ? (
          <section aria-live="polite" className="answer">
            <h2>{result.data.outcome === "answered" ? "Answer" : "Not enough evidence"}</h2>
            <p className="preserve">{result.data.answer}</p>
            {result.data.draft && <TaskDraft key={result.submittedAt} draft={result.data.draft} />}
            {result.data.sources.length > 0 && (
              <>
                <h3>Sources</h3>
                {result.data.sources.map((s, i) => (
                  <Link
                    target="_blank"
                    className="record citation"
                    key={s.ref + i}
                    to={s.kind === "note" ? "/notes/" + s.id : "/tasks?taskId=" + s.id}
                  >
                    <strong>
                      {s.ref} — {s.title}
                      <ArrowUpRight size={15} />
                    </strong>
                    <p>{s.quote}</p>
                  </Link>
                ))}
              </>
            )}
            {taskLookup && <Link to={"/tasks?view=list&due=" + mode}>View matching tasks</Link>}
          </section>
        ) : (
          !result.isPending && <Empty>Choose an assistant action to get started.</Empty>
        )}
      </section>
    </>
  );
}
