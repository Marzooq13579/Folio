import { useEffect, useRef, useState, type PropsWithChildren } from "react";
import { X } from "lucide-react";
import { ZodError } from "zod";
/** Accessible error panel for network and validation errors. */
export function ErrorPanel({ error, retry }: { error: unknown; retry?: () => void }) {
  const message =
    error instanceof ZodError
      ? [...new Set(error.issues.map((issue) => issue.message))].join(" ")
      : error instanceof Error
        ? error.message
        : "Something went wrong.";
  return error ? (
    <div className="error" role="alert">
      {message}
      {retry && (
        <button className="secondary" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  ) : null;
}
/** Compact loading feedback. */
export function Loading() {
  return (
    <p className="muted skeleton" role="status">
      Loading…
    </p>
  );
}
/** Useful empty state with optional action. */
export function Empty({ children }: PropsWithChildren) {
  return <div className="empty">{children}</div>;
}
/** Controls a bounded result page. */
export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  return (
    <div className="pagination">
      <button className="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span>
        {total ? (page - 1) * pageSize + 1 + "–" + Math.min(page * pageSize, total) : "0"} of{" "}
        {total}
      </span>
      <button
        className="secondary"
        disabled={page * pageSize >= total}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
/** Native modal dialog provides focus trapping and Escape handling. */
export function Dialog({
  title,
  onClose,
  children,
}: PropsWithChildren<{ title: string; onClose: () => void }>) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={title}
    >
      <div className="page-head">
        <h2>{title}</h2>
        <button className="icon-button" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
/** Debounces input without retaining obsolete pending timers. */
export function useDebounce<T>(value: T, ms = 300) {
  const [result, setResult] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setResult(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return result;
}
