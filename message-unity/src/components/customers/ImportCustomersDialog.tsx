import { useState } from "react";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Loader2 } from "lucide-react";
import { FileUploadIcon } from "@/components/icons/FileUploadIcon";
import { ExcelDownloadIcon } from "@/components/icons/ExcelDownloadIcon";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  IMPORT_COLUMNS, ImportResult, ParseResult, ParsedRow,
  downloadImportTemplate, importCustomers, normaliseCustomerId, parseSpreadsheet,
} from "@/lib/customers";

const primaryBtn =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-60";
const outlineBtn =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-border px-5 text-sm font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60";

const PREVIEW_ROWS = 6;

interface Props {
  onClose: () => void;
  /** Called after a successful import so the list can reload. */
  onImported: () => void;
}

export default function ImportCustomersDialog({ onClose, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pickFile = async (picked: File) => {
    setError("");
    setResult(null);
    setFile(picked);
    setBusy(true);
    try {
      const out = await parseSpreadsheet(picked);
      if (!out.rows.length) throw new Error("No rows found below the heading row");
      setParsed(out);
    } catch (e) {
      setParsed(null);
      setError(e instanceof Error ? e.message : "Could not read that file");
    } finally {
      setBusy(false);
    }
  };

  // What the server will accept, worked out here so the client sees it first.
  const readable = parsed ? parsed.rows.filter((r) => normaliseCustomerId(r.customer_id, "whatsapp")) : [];
  const unreadable = parsed ? parsed.rows.length - readable.length : 0;

  const runImport = async () => {
    if (!parsed) return;
    setBusy(true);
    setError("");
    try {
      const out = await importCustomers(parsed.rows as ParsedRow[]);
      setResult(out);
      if (out.added) {
        toast.success(`${out.added} customer${out.added === 1 ? "" : "s"} imported`);
        onImported();
      } else {
        toast.info("Nothing new was imported");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import customers from a file</DialogTitle>
          <DialogDescription>
            Excel (.xlsx, .xls) or CSV. Columns read: <span className="font-medium">{IMPORT_COLUMNS}</span>. Only
            the number is required.
          </DialogDescription>
        </DialogHeader>

        {/* ── Result ── */}
        {result ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-900 dark:bg-emerald-950/30">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <span className="font-semibold">{result.added}</span> of {result.total} rows imported
              </span>
            </div>

            <ul className="space-y-1 text-sm text-muted-foreground">
              {result.alreadyExisted > 0 && (
                <li>{result.alreadyExisted} were already in your customer list — left untouched.</li>
              )}
              {result.duplicateInFile > 0 && (
                <li>{result.duplicateInFile} appeared more than once in the file — saved only once.</li>
              )}
              {result.invalid.length > 0 && (
                <li className="text-red-600">{result.invalid.length} could not be read — listed below.</li>
              )}
            </ul>

            {result.invalid.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-secondary/50 text-[10px] uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">Row</th>
                      <th className="px-3 py-2 text-left font-semibold">Problem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.invalid.map((p) => (
                      <tr key={p.row}>
                        <td className="px-3 py-1.5 font-mono">{p.row}</td>
                        <td className="px-3 py-1.5">{p.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end">
              <button type="button" className={primaryBtn} onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* ── Pick a file ── */}
            <div className="flex flex-wrap items-center gap-3">
              <label className={cn(outlineBtn, busy ? "pointer-events-none opacity-60" : "cursor-pointer")}>
                <FileUploadIcon className="h-[19px] w-[19px]" /> {file ? "Choose another file" : "Choose file"}
                <input
                  type="file"
                  className="sr-only"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = "";
                    if (picked) pickFile(picked);
                  }}
                />
              </label>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-primary hover:underline"
                onClick={() => downloadImportTemplate().catch(() => toast.error("Could not build the template"))}
              >
                <ExcelDownloadIcon className="h-[20px] w-[20px]" /> Download a sample file
              </button>
              {file && (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FileSpreadsheet className="h-3.5 w-3.5" /> {file.name}
                </span>
              )}
            </div>

            {busy && !parsed && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Reading the file…
              </p>
            )}

            {error && (
              <p className="flex items-center gap-1.5 text-sm font-medium text-red-600">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </p>
            )}

            {/* ── Preview ── */}
            {parsed && (
              <>
                {parsed.missingNumberColumn ? (
                  <p className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    No phone-number column found. Name one of your columns <b>Number</b>, <b>Phone</b>,{" "}
                    <b>Mobile</b> or <b>WhatsApp</b> and try again.
                  </p>
                ) : (
                  <div className="space-y-1 text-sm">
                    <p>
                      <span className="font-semibold">{readable.length}</span> row{readable.length === 1 ? "" : "s"} ready to import
                      {unreadable > 0 && (
                        <span className="text-red-600"> · {unreadable} without a usable number will be skipped</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Using your columns:{" "}
                      {Object.entries(parsed.mapping).map(([field, header], i) => (
                        <span key={field}>
                          {i > 0 && " · "}
                          <span className="font-medium text-foreground">{header}</span> → {field.replace("customer_", "")}
                        </span>
                      ))}
                    </p>
                  </div>
                )}

                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead className="bg-secondary/50 text-[10px] uppercase tracking-wide text-muted-foreground">
                      <tr>
                        {["Row", "Name", "Number", "Email", "Company", "Note"].map((h) => (
                          <th key={h} className="whitespace-nowrap px-2.5 py-2 text-left font-semibold">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {parsed.rows.slice(0, PREVIEW_ROWS).map((r) => {
                        const ok = !!normaliseCustomerId(r.customer_id, "whatsapp");
                        return (
                          <tr key={r.__row} className={cn(!ok && "bg-red-50/60 dark:bg-red-950/20")}>
                            <td className="px-2.5 py-1.5 font-mono text-muted-foreground">{r.__row}</td>
                            <td className="px-2.5 py-1.5">{r.customer_name || "—"}</td>
                            <td className={cn("whitespace-nowrap px-2.5 py-1.5", !ok && "text-red-600")}>
                              {r.customer_id || "missing"}
                            </td>
                            <td className="px-2.5 py-1.5 text-muted-foreground">{r.email || "—"}</td>
                            <td className="px-2.5 py-1.5 text-muted-foreground">{r.company || "—"}</td>
                            <td className="max-w-[16rem] truncate px-2.5 py-1.5 text-muted-foreground">{r.note || "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {parsed.rows.length > PREVIEW_ROWS && (
                  <p className="text-xs text-muted-foreground">
                    Showing the first {PREVIEW_ROWS} of {parsed.rows.length} rows.
                  </p>
                )}
              </>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" className={outlineBtn} onClick={onClose} disabled={busy}>Cancel</button>
              <button
                type="button"
                className={primaryBtn}
                onClick={runImport}
                disabled={busy || !parsed || parsed.missingNumberColumn || readable.length === 0}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUploadIcon className="h-[19px] w-[19px]" />}
                {busy ? "Importing…" : `Import ${readable.length || ""}`.trim()}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
