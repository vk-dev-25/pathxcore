import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TimeTrackingClient } from "@/components/pathx/time-tracking-client";
import { listStaffMembers } from "@/lib/staff/actions";
import {
  listTimeEntriesAction,
  listTimeTargetsAction,
} from "@/lib/time/actions";
import { getViewerContext } from "@/lib/trackers/access";

export const metadata: Metadata = {
  title: "Time tracking | PathX",
  description: "Log hours spent on quotes and LIMS projects.",
};

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfWeekIso(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

export default async function TimeTrackingPage() {
  const viewer = await getViewerContext();
  if (!viewer) redirect("/pathx/sign-in");
  if (viewer.role !== "staff") redirect("/pathx/trackers");

  const weekFrom = startOfWeekIso();
  const to = todayIso();

  const [entriesRes, targetsRes, staff] = await Promise.all([
    listTimeEntriesAction({
      from: weekFrom,
      to,
      staffEmail: viewer.email,
    }),
    listTimeTargetsAction(),
    listStaffMembers(),
  ]);

  const ready = entriesRes.ok ? entriesRes.ready !== false : true;
  const entries = entriesRes.ok ? entriesRes.entries : [];
  const targets = targetsRes.ok ? targetsRes.targets : [];

  const staffEmails = [
    ...new Set([
      ...staff.members.map((m) => m.email.toLowerCase()),
      ...entries.map((e) => e.staffEmail.toLowerCase()),
    ]),
  ].sort();

  return (
    <TimeTrackingClient
      currentEmail={viewer.email}
      currentUserId={viewer.userId}
      initialEntries={entries}
      targets={targets}
      ready={ready}
      staffEmails={staffEmails}
      initialFrom={weekFrom}
      initialTo={to}
    />
  );
}
