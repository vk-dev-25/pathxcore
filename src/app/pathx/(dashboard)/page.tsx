import type { Metadata } from "next";
import Link from "next/link";
import {
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  Search,
  Settings2,
} from "lucide-react";

import { PathXTissueBankDashboardTile } from "@/components/pathx/tissue-bank-entry-confirm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Dashboard | PathX",
  description: "PathX client workspace—quotes, tissue bank, LIMS, and more.",
};

const modules = [
  {
    href: "/pathx/quotebuilder",
    title: "New quote",
    description:
      "Build a quote from the service catalog, then save it for your team.",
    icon: FileSpreadsheet,
  },
  {
    href: "/pathx/quotes",
    title: "Quote finder",
    description:
      "Browse, search, and sort saved quotes by date or organization.",
    icon: Search,
  },
  {
    href: "/pathx/admin/pricing",
    title: "Quote price config",
    description:
      "Admin: catalog services, unit prices, tiers, rush rates, and segment multipliers.",
    icon: Settings2,
  },
  {
    href: "/pathx/tissue-bank",
    title: "Tissue Blocks",
    description:
      "Internal tissue inventory: filters, status, add blocks, and CSV export.",
    icon: Layers,
  },
  {
    href: "/pathx/lims",
    title: "LIMS",
    description:
      "Laboratory information workflows—specimens, accessioning, and operational views (module scaffold).",
    icon: ClipboardList,
  },
  {
    href: "/pathx/antibodies",
    title: "Antibody registry",
    description:
      "Track antibodies: search across fields, narrow by vendor, species, detection, or date range.",
    icon: FlaskConical,
  },
  {
    href: "/pathx/time",
    title: "Time tracking",
    description:
      "Log hours against a quote or LIMS project, with a short description of the work.",
    icon: Clock,
  },
];

export default function PathXHomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-2 text-muted-foreground">
          Signed-in workspace for PathXdx clients. Open a module below or use
          the navigation bar—each utility is its own page.
        </p>
      </div>

      <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map((m) => (
          <li key={m.href}>
            {m.href === "/pathx/tissue-bank" ? (
              <PathXTissueBankDashboardTile
                title={m.title}
                description={m.description}
              />
            ) : (
              <Link href={m.href} className="group block h-full">
                <Card className="h-full border-border/80 transition-all group-hover:border-primary/40 group-hover:shadow-md">
                  <CardHeader>
                    <m.icon className="h-9 w-9 text-primary" />
                    <CardTitle className="text-xl">{m.title}</CardTitle>
                    <CardDescription>{m.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <span className="text-sm font-medium text-primary group-hover:underline">
                      Open →
                    </span>
                  </CardContent>
                </Card>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
