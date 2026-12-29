import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { taxonomySchema, type TaxonomyItem } from "@folio/contracts";
import { z } from "zod";
import { api, requestJson, mutate, emptyRequest } from "../../lib/http";
import { Dialog, ErrorPanel } from "../../components/ui/Common";
/** Loads the current user's taxonomy in parallel through query cache. */
export function useLabels() {
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => requestJson(api + "/categories", z.array(taxonomySchema), { signal }),
  });
  const tags = useQuery({
    queryKey: ["tags"],
    queryFn: ({ signal }) => requestJson(api + "/tags", z.array(taxonomySchema), { signal }),
  });
  return { categories, tags };
}
/** Manages one taxonomy type and refreshes affected note versions. */
function LabelGroup({ kind, items }: { kind: "categories" | "tags"; items: TaxonomyItem[] }) {
  const [name, setName] = useState(""),
    [edit, setEdit] = useState<TaxonomyItem | null>(null),
    client = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (action: "save" | "delete") => {
      if (action === "delete" && edit)
        return emptyRequest(api + "/" + kind + "/" + edit.id + "?version=" + edit.version);
      return mutate(
        api + "/" + kind + (edit ? "/" + edit.id : ""),
        taxonomySchema,
        edit ? "PATCH" : "POST",
        edit ? { name, version: edit.version } : { name },
      );
    },
    onSuccess: () => {
      setName("");
      setEdit(null);
      void client.invalidateQueries({ queryKey: [kind] });
      void client.invalidateQueries({ queryKey: ["notes"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  return (
    <section>
      <h3>{kind === "tags" ? "Tags" : "Categories"}</h3>
      <div className="chips">
        {items.map((item) => (
          <button
            className="secondary"
            key={item.id}
            onClick={() => {
              setEdit(item);
              setName(item.name);
            }}
          >
            {item.name}
          </button>
        ))}
      </div>
      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate("save");
        }}
      >
        <input
          aria-label={kind + " name"}
          required
          maxLength={40}
          placeholder={edit ? "Rename label" : "New label"}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button disabled={mutation.isPending}>{edit ? "Rename" : "Add"}</button>
        {edit && (
          <>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setEdit(null);
                setName("");
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="danger"
              disabled={mutation.isPending}
              onClick={() => {
                if (confirm("Remove " + edit.name + "? Notes are preserved."))
                  mutation.mutate("delete");
              }}
            >
              Delete
            </button>
          </>
        )}
      </form>
      <ErrorPanel error={mutation.error} />
    </section>
  );
}
/** Opens independent groups in an accessible modal. */
export function LabelsDialog({ onClose }: { onClose: () => void }) {
  const { categories, tags } = useLabels();
  return (
    <Dialog title="Manage labels" onClose={onClose}>
      <ErrorPanel error={categories.error ?? tags.error} />
      <LabelGroup kind="categories" items={categories.data ?? []} />
      <LabelGroup kind="tags" items={tags.data ?? []} />
    </Dialog>
  );
}
