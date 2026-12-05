"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  pathxCardClass,
  pathxFieldClass,
} from "@/components/pathx/workspace-field-classes";
import {
  createTimeEntryAction,
  deleteTimeEntryAction,
  listTimeEntriesAction,
  sumHoursForDateAction,
  updateTimeEntryAction,
} from "@/lib/time/actions";
import type {
  TimeEntryRow,
  TimeStaffOption,
  TimeTarget,
  TimeTargetKind,
} from "@/lib/time/types";
import { cn } from "@/lib/utils";

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfWeekIso(ref = new Date()): string {
  const d = new Date(ref);
  const day = d.getDay(); // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function formatHours(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function targetKey(t: Pick<TimeTarget, "kind" | "id">): string {
  return `${t.kind}:${t.id}`;
}

function targetLabel(t: TimeTarget): string {
  const parts = [t.reference];
  if (t.clientOrgName?.trim()) parts.push(t.clientOrgName.trim());
  if (t.title?.trim()) parts.push(t.title.trim());
  return parts.join(" · ");
}

function staffDisplayName(
  email: string,
  staffByEmail: Map<string, TimeStaffOption>,
): string {
  const row = staffByEmail.get(email.toLowerCase());
  const name = row?.fullName?.trim();
  return name || email;
}

function parseTargetFilter(value: string): {
  kind: TimeTargetKind | null;
  id: string | null;
} {
  if (!value || value === "all") return { kind: null, id: null };
  const [kind, ...rest] = value.split(":");
  const id = rest.join(":");
  if ((kind === "quote" || kind === "project") && id) {
    return { kind, id };
  }
  return { kind: null, id: null };
}

function TargetCombobox({
  id,
  targets,
  selected,
  onSelect,
  disabled,
}: {
  id: string;
  targets: TimeTarget[];
  selected: TimeTarget | null;
  onSelect: (t: TimeTarget | null) => void;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected) setQuery(targetLabel(selected));
  }, [selected]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = targets;
    const filtered = !q
      ? pool
      : pool.filter((t) => {
          const hay = [
            t.reference,
            t.title ?? "",
            t.clientOrgName ?? "",
            t.kind,
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });
    return filtered.slice(0, 12);
  }, [query, targets]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        if (selected) setQuery(targetLabel(selected));
        else setQuery("");
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [selected]);

  function choose(t: TimeTarget) {
    onSelect(t);
    setQuery(targetLabel(t));
    setOpen(false);
  }

  const showList = open && matches.length > 0;

  return (
    <div ref={wrapRef} className="relative">
      <Input
        id={id}
        value={query}
        disabled={disabled}
        placeholder="Search quote or project…"
        className={pathxFieldClass}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-listbox`}
        onChange={(e) => {
          setQuery(e.target.value);
          onSelect(null);
          setOpen(true);
          setHighlight(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlight((h) => Math.min(h + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
          } else if (e.key === "Enter") {
            const pick = matches[highlight];
            if (pick) {
              e.preventDefault();
              choose(pick);
            }
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {showList ? (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          className="absolute z-50 mt-1 max-h-72 w-full overflow-auto rounded-md border border-border bg-card p-1 shadow-xl"
        >
          {matches.map((t, i) => (
            <li key={targetKey(t)} role="option" aria-selected={i === highlight}>
              <button
                type="button"
                className={cn(
                  "flex w-full flex-col items-start rounded-sm px-2.5 py-1.5 text-left text-sm",
                  i === highlight
                    ? "bg-accent text-accent-foreground"
                    : "hover:bg-accent/60",
                )}
                onMouseEnter={() => setHighlight(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(t)}
              >
                <span className="font-medium">
                  <span className="mr-1.5 inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t.kind === "quote" ? "Quote" : "Project"}
                  </span>
                  {t.reference}
                </span>
                <span className="text-xs text-muted-foreground">
                  {[t.clientOrgName, t.title].filter(Boolean).join(" · ") ||
                    "No client / title"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type FormState = {
  workDate: string;
  hours: string;
  description: string;
  target: TimeTarget | null;
};

const emptyForm = (): FormState => ({
  workDate: todayIso(),
  hours: "",
  description: "",
  target: null,
});

export function TimeTrackingClient({
  currentEmail,
  currentUserId,
  initialEntries,
  targets,
  ready,
  staffOptions,
  initialFrom,
  initialTo,
}: {
  currentEmail: string;
  currentUserId: string;
  initialEntries: TimeEntryRow[];
  targets: TimeTarget[];
  ready: boolean;
  staffOptions: TimeStaffOption[];
  initialFrom: string;
  initialTo: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [personFilter, setPersonFilter] = useState<"me" | "all" | string>("me");
  const [targetFilter, setTargetFilter] = useState("all");
  const [entries, setEntries] = useState(initialEntries);
  const [listReady, setListReady] = useState(ready);
  const [reloadToken, setReloadToken] = useState(0);

  const staffByEmail = useMemo(() => {
    const map = new Map<string, TimeStaffOption>();
    for (const s of staffOptions) {
      map.set(s.email.toLowerCase(), s);
    }
    return map;
  }, [staffOptions]);

  function staffEmailForFilter(): string {
    if (personFilter === "me") return currentEmail;
    if (personFilter === "all") return "all";
    return personFilter;
  }

  useEffect(() => {
    let cancelled = false;
    const target = parseTargetFilter(targetFilter);
    startTransition(async () => {
      const res = await listTimeEntriesAction({
        from,
        to,
        staffEmail: staffEmailForFilter(),
        targetKind: target.kind,
        targetId: target.id,
      });
      if (cancelled) return;
      if (res.ok) {
        setEntries(res.entries);
        setListReady(res.ready);
      } else {
        setError(res.error);
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload after mutations via reloadToken
  }, [from, to, personFilter, targetFilter, currentEmail, reloadToken]);

  const totalHours = useMemo(
    () => entries.reduce((s, e) => s + e.hours, 0),
    [entries],
  );

  const byTarget = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; kind: string; hours: number }
    >();
    for (const e of entries) {
      const key = e.quoteId
        ? `quote:${e.quoteId}`
        : `project:${e.limsProjectId}`;
      const label = [e.targetReference, e.targetClientOrgName, e.targetTitle]
        .filter(Boolean)
        .join(" · ");
      const cur = map.get(key) ?? {
        key,
        label,
        kind: e.targetKind,
        hours: 0,
      };
      cur.hours += e.hours;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => b.hours - a.hours);
  }, [entries]);

  const filterTargets = useMemo(() => {
    const projects = targets.filter((t) => t.kind === "project");
    const quotes = targets.filter((t) => t.kind === "quote");
    return { projects, quotes };
  }, [targets]);

  function beginEdit(entry: TimeEntryRow) {
    const target =
      targets.find((t) =>
        entry.quoteId
          ? t.kind === "quote" && t.id === entry.quoteId
          : t.kind === "project" && t.id === entry.limsProjectId,
      ) ??
      ({
        kind: entry.targetKind,
        id: (entry.quoteId ?? entry.limsProjectId) as string,
        reference: entry.targetReference,
        title: entry.targetTitle,
        clientOrgName: entry.targetClientOrgName,
      } satisfies TimeTarget);

    setEditingId(entry.id);
    setForm({
      workDate: entry.workDate,
      hours: String(entry.hours),
      description: entry.description,
      target,
    });
    setError(null);
    setWarn(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm());
    setError(null);
    setWarn(null);
  }

  function submit() {
    setError(null);
    setWarn(null);

    if (!form.target) {
      setError("Select a quote or project.");
      return;
    }
    const hoursNum = Number(form.hours);
    if (!Number.isFinite(hoursNum) || hoursNum <= 0) {
      setError("Enter hours greater than 0.");
      return;
    }

    startTransition(async () => {
      const daySum = await sumHoursForDateAction({
        workDate: form.workDate,
        excludeId: editingId ?? undefined,
      });
      if (daySum.ok && daySum.total + hoursNum > 24) {
        setWarn(
          `These hours would bring your total for ${form.workDate} to ${formatHours(daySum.total + hoursNum)} (over 24). Saving anyway.`,
        );
      }

      const payload = {
        workDate: form.workDate,
        hours: hoursNum,
        description: form.description,
        targetKind: form.target!.kind,
        targetId: form.target!.id,
      };

      const res = editingId
        ? await updateTimeEntryAction({ id: editingId, ...payload })
        : await createTimeEntryAction(payload);

      if (!res.ok) {
        setError(res.error);
        return;
      }
      setEditingId(null);
      setForm(emptyForm());
      setReloadToken((n) => n + 1);
      router.refresh();
    });
  }

  function remove(entry: TimeEntryRow) {
    if (!confirm("Delete this time entry?")) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteTimeEntryAction({ id: entry.id });
      if (!res.ok) setError(res.error);
      else {
        setReloadToken((n) => n + 1);
        router.refresh();
      }
    });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Time tracking
        </h1>
        <p className="mt-1 text-muted-foreground">
          Log hours against a quote or LIMS project. Colleagues can see team
          entries; you can only edit your own.
        </p>
      </div>

      {!listReady ? (
        <div className="mb-6 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
          <p className="font-semibold">Time entries not set up yet</p>
          <p className="mt-0.5">
            Apply the{" "}
            <code className="rounded bg-amber-500/20 px-1">
              20261205120000_time_entries
            </code>{" "}
            migration in Supabase, then reload.
          </p>
        </div>
      ) : null}

      <Card className={cn(pathxCardClass, "mb-8")}>
        <CardHeader>
          <CardTitle className="text-lg">
            {editingId ? "Edit entry" : "Log hours"}
          </CardTitle>
          <CardDescription>
            Date, quote or project, hours (0.25 steps), and a short description.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="work-date">Date</Label>
              <Input
                id="work-date"
                type="date"
                max={todayIso()}
                value={form.workDate}
                className={pathxFieldClass}
                onChange={(e) =>
                  setForm((f) => ({ ...f, workDate: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hours">Hours</Label>
              <Input
                id="hours"
                type="number"
                min={0.25}
                max={24}
                step={0.25}
                placeholder="e.g. 1.5"
                value={form.hours}
                className={pathxFieldClass}
                onChange={(e) =>
                  setForm((f) => ({ ...f, hours: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="target">Quote or project</Label>
            <TargetCombobox
              id="target"
              targets={targets}
              selected={form.target}
              onSelect={(t) => setForm((f) => ({ ...f, target: t }))}
              disabled={!listReady}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">What were hours spent on?</Label>
            <Textarea
              id="description"
              value={form.description}
              placeholder="Brief description of the work…"
              className={cn(pathxFieldClass, "min-h-[96px]")}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
            />
          </div>

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          {warn ? (
            <p className="text-sm text-amber-700 dark:text-amber-400">{warn}</p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={submit}
              disabled={pending || !listReady}
            >
              {pending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : editingId ? (
                <Pencil className="mr-2 h-4 w-4" />
              ) : (
                <Plus className="mr-2 h-4 w-4" />
              )}
              {editingId ? "Save changes" : "Add entry"}
            </Button>
            {editingId ? (
              <Button
                type="button"
                variant="outline"
                onClick={cancelEdit}
                disabled={pending}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card className={pathxCardClass}>
        <CardHeader className="space-y-4">
          <div>
            <CardTitle className="text-lg">Entries</CardTitle>
            <CardDescription>
              Filter by date, person, or quote/project. Total for this view:{" "}
              <span className="font-medium text-foreground">
                {formatHours(totalHours)} h
              </span>
            </CardDescription>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="from">From</Label>
              <Input
                id="from"
                type="date"
                value={from}
                className={pathxFieldClass}
                onChange={(e) => setFrom(e.target.value || startOfWeekIso())}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="to">To</Label>
              <Input
                id="to"
                type="date"
                value={to}
                className={pathxFieldClass}
                onChange={(e) => setTo(e.target.value || todayIso())}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person">Person</Label>
              <select
                id="person"
                className={cn(
                  pathxFieldClass,
                  "flex h-10 w-full rounded-md px-3 text-sm",
                )}
                value={personFilter}
                onChange={(e) => setPersonFilter(e.target.value)}
              >
                <option value="me">Me</option>
                <option value="all">Everyone</option>
                {staffOptions
                  .filter(
                    (s) => s.email.toLowerCase() !== currentEmail.toLowerCase(),
                  )
                  .map((s) => (
                    <option key={s.email} value={s.email}>
                      {s.fullName?.trim()
                        ? `${s.fullName.trim()} (${s.email})`
                        : s.email}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="target-filter">Target</Label>
              <select
                id="target-filter"
                className={cn(
                  pathxFieldClass,
                  "flex h-10 w-full rounded-md px-3 text-sm",
                )}
                value={targetFilter}
                onChange={(e) => setTargetFilter(e.target.value)}
              >
                <option value="all">All quotes & projects</option>
                {filterTargets.projects.length > 0 ? (
                  <optgroup label="Projects">
                    {filterTargets.projects.map((t) => (
                      <option key={targetKey(t)} value={targetKey(t)}>
                        {targetLabel(t)}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {filterTargets.quotes.length > 0 ? (
                  <optgroup label="Quotes">
                    {filterTargets.quotes.map((t) => (
                      <option key={targetKey(t)} value={targetKey(t)}>
                        {targetLabel(t)}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No entries in this range.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {entries.map((e) => {
                const own =
                  e.userId === currentUserId ||
                  e.staffEmail.toLowerCase() === currentEmail.toLowerCase();
                const personName = staffDisplayName(e.staffEmail, staffByEmail);
                return (
                  <li
                    key={e.id}
                    className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <span className="font-medium tabular-nums">
                          {e.workDate}
                        </span>
                        <span className="tabular-nums text-primary">
                          {formatHours(e.hours)} h
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {e.targetKind === "quote" ? "Quote" : "Project"}
                        </span>
                        <span className="font-medium">{e.targetReference}</span>
                      </div>
                      <p className="text-sm font-medium text-foreground">
                        {personName}
                        {personName.toLowerCase() !==
                        e.staffEmail.toLowerCase() ? (
                          <span className="ml-1.5 font-normal text-muted-foreground">
                            {e.staffEmail}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[e.targetClientOrgName, e.targetTitle]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </p>
                      <p className="text-sm whitespace-pre-wrap">
                        {e.description}
                      </p>
                    </div>
                    {own ? (
                      <div className="flex shrink-0 gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={pending}
                          onClick={() => beginEdit(e)}
                          aria-label="Edit entry"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={pending}
                          onClick={() => remove(e)}
                          aria-label="Delete entry"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          {byTarget.length > 0 ? (
            <div>
              <h3 className="mb-2 text-sm font-medium">Hours by target</h3>
              <ul className="space-y-1 text-sm">
                {byTarget.map((row) => (
                  <li key={row.key} className="flex justify-between gap-4">
                    <button
                      type="button"
                      className="min-w-0 truncate text-left text-muted-foreground hover:text-foreground hover:underline"
                      onClick={() => setTargetFilter(row.key)}
                      title="Filter to this target"
                    >
                      <span className="mr-1.5 inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                        {row.kind === "quote" ? "Quote" : "Project"}
                      </span>
                      {row.label}
                    </button>
                    <span className="shrink-0 tabular-nums font-medium">
                      {formatHours(row.hours)} h
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
