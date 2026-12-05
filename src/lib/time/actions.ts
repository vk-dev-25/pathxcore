"use server";

import { revalidatePath } from "next/cache";

import { getViewerContext } from "@/lib/trackers/access";
import { createClient } from "@/lib/supabase/server";
import type {
  TimeEntriesFilter,
  TimeEntryRow,
  TimeTarget,
} from "@/lib/time/types";

export type ActionResult = { ok: true } | { ok: false; error: string };

const MIGRATION_MISSING =
  "The time entries table isn't set up yet. Apply the 20261205120000_time_entries migration in Supabase, then reload this page.";

function isTableMissing(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST205" ||
    err.code === "42P01" ||
    (err.message ?? "").includes("Could not find the table") ||
    (err.message ?? "").includes("does not exist")
  );
}

function todayIsoLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function normalizeHours(raw: number): number | null {
  if (!Number.isFinite(raw)) return null;
  const rounded = Math.round(raw * 4) / 4;
  if (rounded <= 0 || rounded > 24) return null;
  // Reject values that aren't already on a quarter-hour (after float noise).
  if (Math.abs(raw - rounded) > 0.001) return null;
  return rounded;
}

type QuoteEmbed = {
  quote_reference: string | null;
  project_title: string | null;
  client_org_name: string | null;
} | null;

type ProjectEmbed = {
  project_reference: string | null;
  project_title: string | null;
  client_org_name: string | null;
} | null;

function mapEntry(row: {
  id: string;
  user_id: string;
  staff_email: string;
  work_date: string;
  hours: number | string;
  description: string;
  quote_id: string | null;
  lims_project_id: string | null;
  created_at: string;
  updated_at: string;
  quotes?: QuoteEmbed | QuoteEmbed[];
  lims_projects?: ProjectEmbed | ProjectEmbed[];
}): TimeEntryRow {
  const quote = Array.isArray(row.quotes) ? row.quotes[0] : row.quotes;
  const project = Array.isArray(row.lims_projects)
    ? row.lims_projects[0]
    : row.lims_projects;

  if (row.quote_id) {
    return {
      id: row.id,
      userId: row.user_id,
      staffEmail: row.staff_email,
      workDate: row.work_date,
      hours: Number(row.hours),
      description: row.description,
      quoteId: row.quote_id,
      limsProjectId: null,
      targetKind: "quote",
      targetReference: quote?.quote_reference?.trim() || "Quote",
      targetTitle: quote?.project_title ?? null,
      targetClientOrgName: quote?.client_org_name ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  return {
    id: row.id,
    userId: row.user_id,
    staffEmail: row.staff_email,
    workDate: row.work_date,
    hours: Number(row.hours),
    description: row.description,
    quoteId: null,
    limsProjectId: row.lims_project_id,
    targetKind: "project",
    targetReference: project?.project_reference?.trim() || "Project",
    targetTitle: project?.project_title ?? null,
    targetClientOrgName: project?.client_org_name ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function requireStaff() {
  const viewer = await getViewerContext();
  if (!viewer) {
    return { ok: false as const, error: "You must be signed in.", viewer: null };
  }
  if (viewer.role !== "staff") {
    return {
      ok: false as const,
      error: "Only PathX staff can log time.",
      viewer: null,
    };
  }
  return { ok: true as const, viewer };
}

const ENTRY_SELECT =
  "id, user_id, staff_email, work_date, hours, description, quote_id, lims_project_id, created_at, updated_at, quotes(quote_reference, project_title, client_org_name), lims_projects(project_reference, project_title, client_org_name)";

export async function listTimeTargetsAction(): Promise<
  | { ok: true; targets: TimeTarget[] }
  | { ok: false; error: string }
> {
  const gate = await requireStaff();
  if (!gate.ok || !gate.viewer) return { ok: false, error: gate.error };

  const supabase = await createClient();
  const [{ data: quotes, error: qErr }, { data: projects, error: pErr }] =
    await Promise.all([
      supabase
        .from("quotes")
        .select(
          "id, quote_reference, project_title, client_org_name, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("lims_projects")
        .select(
          "id, project_reference, project_title, client_org_name, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

  if (qErr) {
    console.error("listTimeTargetsAction quotes:", qErr.message);
    return { ok: false, error: "Could not load quotes." };
  }
  if (pErr) {
    console.error("listTimeTargetsAction projects:", pErr.message);
    return { ok: false, error: "Could not load projects." };
  }

  const quoteTargets: TimeTarget[] = (quotes ?? []).map((q) => ({
    kind: "quote" as const,
    id: q.id as string,
    reference: (q.quote_reference as string | null)?.trim() || "Untitled quote",
    title: (q.project_title as string | null) ?? null,
    clientOrgName: (q.client_org_name as string | null) ?? null,
  }));

  const projectTargets: TimeTarget[] = (projects ?? []).map((p) => ({
    kind: "project" as const,
    id: p.id as string,
    reference:
      (p.project_reference as string | null)?.trim() || "Untitled project",
    title: (p.project_title as string | null) ?? null,
    clientOrgName: (p.client_org_name as string | null) ?? null,
  }));

  return { ok: true, targets: [...projectTargets, ...quoteTargets] };
}

export async function listTimeEntriesAction(
  filter: TimeEntriesFilter,
): Promise<
  | { ok: true; entries: TimeEntryRow[]; ready: boolean }
  | { ok: false; error: string; ready?: boolean }
> {
  const gate = await requireStaff();
  if (!gate.ok || !gate.viewer) return { ok: false, error: gate.error };

  if (!isIsoDate(filter.from) || !isIsoDate(filter.to)) {
    return { ok: false, error: "Invalid date range." };
  }
  if (filter.from > filter.to) {
    return { ok: false, error: "Start date must be on or before end date." };
  }

  const supabase = await createClient();
  let query = supabase
    .from("time_entries")
    .select(ENTRY_SELECT)
    .gte("work_date", filter.from)
    .lte("work_date", filter.to)
    .order("work_date", { ascending: false })
    .order("created_at", { ascending: false });

  const staffEmail = filter.staffEmail?.trim().toLowerCase();
  if (staffEmail && staffEmail !== "all") {
    query = query.eq("staff_email", staffEmail);
  }

  const targetId = filter.targetId?.trim();
  if (targetId && filter.targetKind === "quote") {
    query = query.eq("quote_id", targetId);
  } else if (targetId && filter.targetKind === "project") {
    query = query.eq("lims_project_id", targetId);
  }

  const { data, error } = await query;
  if (error) {
    if (isTableMissing(error)) {
      return { ok: true, entries: [], ready: false };
    }
    console.error("listTimeEntriesAction:", error.message);
    return { ok: false, error: "Could not load time entries." };
  }

  return {
    ok: true,
    ready: true,
    entries: (data ?? []).map((row) => mapEntry(row as Parameters<typeof mapEntry>[0])),
  };
}

export async function createTimeEntryAction(input: {
  workDate: string;
  hours: number;
  description: string;
  targetKind: "quote" | "project";
  targetId: string;
}): Promise<ActionResult> {
  const gate = await requireStaff();
  if (!gate.ok || !gate.viewer) return { ok: false, error: gate.error };

  if (!isIsoDate(input.workDate)) {
    return { ok: false, error: "Pick a valid date." };
  }
  if (input.workDate > todayIsoLocal()) {
    return { ok: false, error: "Future dates are not allowed." };
  }

  const hours = normalizeHours(Number(input.hours));
  if (hours == null) {
    return {
      ok: false,
      error: "Hours must be greater than 0, at most 24, in 0.25 steps.",
    };
  }

  const description = input.description.trim();
  if (!description) {
    return { ok: false, error: "Describe what the hours were spent on." };
  }
  if (description.length > 2000) {
    return { ok: false, error: "Description is too long (max 2000 characters)." };
  }

  const targetId = input.targetId.trim();
  if (!targetId) {
    return { ok: false, error: "Select a quote or project." };
  }

  const supabase = await createClient();

  if (input.targetKind === "quote") {
    const { data: quote, error } = await supabase
      .from("quotes")
      .select("id")
      .eq("id", targetId)
      .maybeSingle();
    if (error || !quote) {
      return { ok: false, error: "That quote was not found." };
    }
  } else {
    const { data: project, error } = await supabase
      .from("lims_projects")
      .select("id")
      .eq("id", targetId)
      .maybeSingle();
    if (error || !project) {
      return { ok: false, error: "That project was not found." };
    }
  }

  const { error } = await supabase.from("time_entries").insert({
    user_id: gate.viewer.userId,
    staff_email: gate.viewer.email,
    work_date: input.workDate,
    hours,
    description,
    quote_id: input.targetKind === "quote" ? targetId : null,
    lims_project_id: input.targetKind === "project" ? targetId : null,
  });

  if (error) {
    if (isTableMissing(error)) return { ok: false, error: MIGRATION_MISSING };
    if (error.code === "42501") {
      return { ok: false, error: "Only PathX staff can log time." };
    }
    console.error("createTimeEntryAction:", error.message);
    return { ok: false, error: "Could not save time entry." };
  }

  revalidatePath("/pathx/time");
  return { ok: true };
}

export async function updateTimeEntryAction(input: {
  id: string;
  workDate: string;
  hours: number;
  description: string;
  targetKind: "quote" | "project";
  targetId: string;
}): Promise<ActionResult> {
  const gate = await requireStaff();
  if (!gate.ok || !gate.viewer) return { ok: false, error: gate.error };

  const id = input.id.trim();
  if (!id) return { ok: false, error: "Missing entry id." };

  if (!isIsoDate(input.workDate)) {
    return { ok: false, error: "Pick a valid date." };
  }
  if (input.workDate > todayIsoLocal()) {
    return { ok: false, error: "Future dates are not allowed." };
  }

  const hours = normalizeHours(Number(input.hours));
  if (hours == null) {
    return {
      ok: false,
      error: "Hours must be greater than 0, at most 24, in 0.25 steps.",
    };
  }

  const description = input.description.trim();
  if (!description) {
    return { ok: false, error: "Describe what the hours were spent on." };
  }
  if (description.length > 2000) {
    return { ok: false, error: "Description is too long (max 2000 characters)." };
  }

  const targetId = input.targetId.trim();
  if (!targetId) {
    return { ok: false, error: "Select a quote or project." };
  }

  const supabase = await createClient();

  if (input.targetKind === "quote") {
    const { data: quote, error } = await supabase
      .from("quotes")
      .select("id")
      .eq("id", targetId)
      .maybeSingle();
    if (error || !quote) {
      return { ok: false, error: "That quote was not found." };
    }
  } else {
    const { data: project, error } = await supabase
      .from("lims_projects")
      .select("id")
      .eq("id", targetId)
      .maybeSingle();
    if (error || !project) {
      return { ok: false, error: "That project was not found." };
    }
  }

  const { data, error } = await supabase
    .from("time_entries")
    .update({
      work_date: input.workDate,
      hours,
      description,
      quote_id: input.targetKind === "quote" ? targetId : null,
      lims_project_id: input.targetKind === "project" ? targetId : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", gate.viewer.userId)
    .select("id")
    .maybeSingle();

  if (error) {
    if (isTableMissing(error)) return { ok: false, error: MIGRATION_MISSING };
    console.error("updateTimeEntryAction:", error.message);
    return { ok: false, error: "Could not update time entry." };
  }
  if (!data) {
    return { ok: false, error: "Entry not found or you can only edit your own." };
  }

  revalidatePath("/pathx/time");
  return { ok: true };
}

export async function deleteTimeEntryAction(input: {
  id: string;
}): Promise<ActionResult> {
  const gate = await requireStaff();
  if (!gate.ok || !gate.viewer) return { ok: false, error: gate.error };

  const id = input.id.trim();
  if (!id) return { ok: false, error: "Missing entry id." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("time_entries")
    .delete()
    .eq("id", id)
    .eq("user_id", gate.viewer.userId)
    .select("id")
    .maybeSingle();

  if (error) {
    if (isTableMissing(error)) return { ok: false, error: MIGRATION_MISSING };
    console.error("deleteTimeEntryAction:", error.message);
    return { ok: false, error: "Could not delete time entry." };
  }
  if (!data) {
    return {
      ok: false,
      error: "Entry not found or you can only delete your own.",
    };
  }

  revalidatePath("/pathx/time");
  return { ok: true };
}

export async function sumHoursForDateAction(input: {
  workDate: string;
  excludeId?: string;
}): Promise<{ ok: true; total: number } | { ok: false; error: string }> {
  const gate = await requireStaff();
  if (!gate.ok || !gate.viewer) return { ok: false, error: gate.error };
  if (!isIsoDate(input.workDate)) {
    return { ok: false, error: "Invalid date." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("time_entries")
    .select("id, hours")
    .eq("user_id", gate.viewer.userId)
    .eq("work_date", input.workDate);
  if (error) {
    if (isTableMissing(error)) return { ok: true, total: 0 };
    console.error("sumHoursForDateAction:", error.message);
    return { ok: false, error: "Could not check daily total." };
  }

  const exclude = input.excludeId?.trim();
  const total = (data ?? [])
    .filter((r) => !exclude || r.id !== exclude)
    .reduce((sum, r) => sum + Number(r.hours), 0);

  return { ok: true, total };
}
