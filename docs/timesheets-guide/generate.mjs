/**
 * Staff timesheets quick guide PDF.
 * Run: node docs/timesheets-guide/generate.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, "PathX-timesheets-guide.pdf");
const img = (name) => path.join(__dirname, "images", name);

const TEAL = "#0d9488";
const INK = "#0f172a";
const MUTED = "#475569";

const doc = new PDFDocument({
  size: "LETTER",
  margins: { top: 48, bottom: 48, left: 54, right: 54 },
  info: {
    Title: "PathXdx — Timesheets quick guide",
    Author: "Pathology X Diagnostic Services",
    Subject: "Staff timesheets user guide",
  },
});

const stream = fs.createWriteStream(outPath);
doc.pipe(stream);

function heading(text) {
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(16).text(text);
  doc.moveDown(0.3);
}

function body(text) {
  doc.fillColor(MUTED).font("Helvetica").fontSize(10.5).text(text, {
    lineGap: 2,
  });
  doc.moveDown(0.4);
}

function bullet(text) {
  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(10.5)
    .text(`•  ${text}`, { lineGap: 1.5, indent: 8 });
  doc.moveDown(0.2);
}

function step(n, title, detail) {
  doc
    .fillColor(TEAL)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text(`${n}.  ${title}`);
  doc.moveDown(0.12);
  doc.fillColor(MUTED).font("Helvetica").fontSize(10.5).text(detail, {
    lineGap: 2,
  });
  doc.moveDown(0.35);
}

function caption(text) {
  doc.fillColor("#64748b").font("Helvetica-Oblique").fontSize(8.5).text(text, {
    align: "center",
  });
  doc.moveDown(0.45);
}

function drawImage(file, maxH = 200) {
  const pageW =
    doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const x = doc.page.margins.left;
  const y = doc.y;
  doc.image(file, x, y, { fit: [pageW, maxH], align: "center" });
  const imgObj = doc.openImage(file);
  const scale = Math.min(pageW / imgObj.width, maxH / imgObj.height);
  doc.y = y + imgObj.height * scale + 6;
}

// ——— Header ———
doc
  .fillColor(TEAL)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("PATHXdx  ·  STAFF GUIDE");
doc.moveDown(0.25);
heading("Timesheets — log hours by quote or project");
body(
  "Use Timesheets to record time spent on a saved quote or a LIMS project. Open PathX → Timesheets (or go to /pathx/time).",
);

heading("Log hours");
step(
  1,
  "Pick the date",
  "Defaults to today. You can backdate; future dates are not allowed.",
);
step(
  2,
  "Enter hours",
  "Use quarter-hour steps (0.25, 0.5, 1, 1.5, …). Max 24 hours per entry.",
);
step(
  3,
  "Select quote or project",
  "Search by reference, client, or title. Choose a Quote when there is no LIMS project yet; choose a Project once one exists.",
);
step(
  4,
  "Describe the work",
  "Write a short note on what the hours were for, then click Add entry.",
);

drawImage(img("01-log-hours.png"), 195);
caption("Log hours form — date, hours, quote/project search, description");

heading("View, filter, and edit");
bullet("Filter by date range, person (Me / Everyone / colleague), or target (searchable quote/project).");
bullet("Hours by target shows totals for the current filter.");
bullet("You can edit or delete only your own entries (pencil / trash icons).");
bullet("Colleagues can see team entries; clients cannot access Timesheets.");

drawImage(img("02-entries.png"), 175);
caption("Entries list — filters, your logged hours, and hours by target");

doc.moveDown(0.2);
doc
  .fillColor(INK)
  .font("Helvetica-Bold")
  .fontSize(10)
  .text("Tips");
doc.moveDown(0.2);
bullet("One entry = one date + one quote or project + hours + description.");
bullet("Pre-sales or quote-only work → log against the Quote.");
bullet("Lab / delivery work after a project is created → log against the Project.");

doc.moveDown(0.6);
doc
  .fillColor("#94a3b8")
  .font("Helvetica")
  .fontSize(8.5)
  .text(
    "Pathology X Diagnostic Services  ·  PathX workspace  ·  Staff timesheets guide",
    { align: "center" },
  );

doc.end();

await new Promise((resolve, reject) => {
  stream.on("finish", resolve);
  stream.on("error", reject);
});

console.log(`Wrote ${outPath}`);
