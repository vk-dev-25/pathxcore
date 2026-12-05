export type TimeTargetKind = "quote" | "project";

export type TimeTarget = {
  kind: TimeTargetKind;
  id: string;
  reference: string;
  title: string | null;
  clientOrgName: string | null;
};

export type TimeEntryRow = {
  id: string;
  userId: string;
  staffEmail: string;
  workDate: string;
  hours: number;
  description: string;
  quoteId: string | null;
  limsProjectId: string | null;
  targetKind: TimeTargetKind;
  targetReference: string;
  targetTitle: string | null;
  targetClientOrgName: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TimeEntriesFilter = {
  from: string;
  to: string;
  /** Lowercased email, or null/"all" for everyone. */
  staffEmail?: string | null;
  /** Optional quote or LIMS project filter. */
  targetKind?: TimeTargetKind | null;
  targetId?: string | null;
};

export type TimeStaffOption = {
  email: string;
  fullName: string | null;
};
