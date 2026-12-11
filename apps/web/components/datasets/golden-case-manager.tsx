"use client";

import { useCallback, useEffect, useState } from "react";
import { workspaceFetch } from "../../lib/workspace-session";
import { apiUrl } from "../dashboard/sidebar";
import { Button, Card } from "../ui/primitives";

type GoldenCase = { id: string; name: string; prompt: string; referenceAnswer: string; tags: string[] };
const blank = { id: "", name: "", prompt: "", referenceAnswer: "", tags: "" };
const inputClass = "mt-1 block w-full rounded-lg border border-solid border-border bg-background p-2 text-sm";

export function GoldenCaseManager({ reviewKey, reviewRevision }: { reviewKey: string; reviewRevision: number }) {
  const [cases, setCases] = useState<GoldenCase[]>([]);
  const [editor, setEditor] = useState<typeof blank>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [offset, setOffset] = useState(0);
  const request = useCallback(async (path: string, options?: RequestInit) => {
    const headers = new Headers(options?.headers);
    if (reviewKey) headers.set("x-kea-review-key", reviewKey);
    if (options?.body) headers.set("Content-Type", "application/json");
    const response = await workspaceFetch(`${apiUrl}/api/v1/golden-cases${path}`, { ...options, headers, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Could not manage golden cases.");
    return body;
  }, [reviewKey]);

  const load = useCallback(async (at: number, signal?: AbortSignal) => {
    const result: { items: GoldenCase[] } = await request(`?limit=25&offset=${at}`, { signal });
    if (!signal?.aborted) setCases(result.items);
  }, [request]);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    void load(offset, controller.signal)
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [load, offset, reviewRevision]);

  async function mutate(action: () => Promise<void>, message: string, nextOffset: number) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setEditor(undefined);
      setNotice(message);
      if (nextOffset === offset) await load(offset);
      else setOffset(nextOffset);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3" aria-labelledby="golden-cases-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="golden-cases-heading" className="font-semibold">Saved golden cases</h2>
        <Button variant="primary" disabled={busy} onClick={() => setEditor(blank)}>New golden case</Button>
      </div>
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {editor && (
        <Card className="p-4">
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            const { id, name, prompt, referenceAnswer, tags } = editor;
            const cleanedTags = Array.from(new Set(tags.split(",").map((tag) => tag.trim()).filter(Boolean)));
            void mutate(async () => {
              await request(id ? `/${encodeURIComponent(id)}` : "", {
                method: id ? "PATCH" : "POST",
                body: JSON.stringify({ name, tags: cleanedTags, ...(id ? {} : { prompt, referenceAnswer }) }),
              });
            }, id ? "Golden case updated." : "Golden case created.", id ? offset : 0);
          }}>
            <h3 className="font-semibold">{editor.id ? "Edit case name and tags" : "Create a golden case"}</h3>
            <label className="block text-sm">Name<input required maxLength={120} value={editor.name} className={inputClass} onChange={(event) => setEditor({ ...editor, name: event.target.value })} /></label>
            <label className="block text-sm">Tags, separated by commas<input value={editor.tags} className={inputClass} onChange={(event) => setEditor({ ...editor, tags: event.target.value })} /></label>
            {editor.id ? <p className="text-xs text-muted-foreground">Create a new case to change the prompt or reference answer so existing evaluation runs retain their original input.</p> : (
              <>
                <label className="block text-sm">Prompt<textarea required maxLength={12000} value={editor.prompt} className={inputClass} onChange={(event) => setEditor({ ...editor, prompt: event.target.value })} /></label>
                <label className="block text-sm">Reference answer<textarea required maxLength={50000} value={editor.referenceAnswer} className={inputClass} onChange={(event) => setEditor({ ...editor, referenceAnswer: event.target.value })} /></label>
              </>
            )}
            <div className="flex justify-end gap-2">
              <Button disabled={busy} onClick={() => setEditor(undefined)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={busy}>Save case</Button>
            </div>
          </form>
        </Card>
      )}
      {!busy && !cases.length && !error && <p className="text-sm text-muted-foreground">No saved golden cases on this page.</p>}
      {cases.map((item) => (
        <Card key={item.id} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium">{item.name}</h3>
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => setEditor({ ...item, tags: item.tags.join(", ") })}>Edit</Button>
              <Button disabled={busy} className="text-destructive" onClick={() => {
                if (!window.confirm(`Permanently delete “${item.name}”? Past evaluation runs will remain and evaluator proposals linked to this case will be removed.`)) return;
                void mutate(async () => {
                  await request(`/${encodeURIComponent(item.id)}`, { method: "DELETE", body: JSON.stringify({ confirm: item.id }) });
                }, "Golden case deleted.", cases.length === 1 ? Math.max(0, offset - 25) : offset);
              }}>Delete</Button>
            </div>
          </div>
          {item.tags.length > 0 && <p className="text-xs text-muted-foreground">{item.tags.join(", ")}</p>}
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Prompt and reference answer</summary>
            <p className="mt-2 whitespace-pre-wrap break-words">{item.prompt}</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground">{item.referenceAnswer}</p>
          </details>
        </Card>
      ))}
      <div className="flex gap-2">
        {offset > 0 && <Button disabled={busy} onClick={() => setOffset(offset - 25)}>Previous</Button>}
        {cases.length === 25 && <Button disabled={busy} onClick={() => setOffset(offset + 25)}>Next</Button>}
      </div>
    </section>
  );
}
