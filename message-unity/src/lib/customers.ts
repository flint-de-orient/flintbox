// Existing customers of the client (backend: /customers, stored in the
// `customers` collection). Rows are added by hand, imported from a spreadsheet,
// or carried over when a contact is marked "closed won" in Contacts.

const API = "/api-backend";

export type CustomerChannel = "whatsapp" | "facebook" | "instagram" | "email";
export type CustomerSource = "manual" | "import" | "won";

export interface CustomerNote {
  text: string;
  author: string;
  at: string;
  type: string;
}

export interface Customer {
  _id: string;
  channel: CustomerChannel;
  customer_name: string;
  customer_id: string; // WhatsApp number (91…), handle, or email
  email: string;
  company: string;
  note: string;
  notes: CustomerNote[];
  source: CustomerSource;
  createdAt: string;
  updatedAt: string;
}

export const CHANNELS: CustomerChannel[] = ["whatsapp", "facebook", "instagram", "email"];

export const SOURCE_LABEL: Record<CustomerSource, string> = {
  manual: "Added",
  import: "Imported",
  won: "Won deal",
};

/** Digits only, with the country code added to a bare 10-digit Indian number —
 *  the same shape the inbox stores, so chats line up. Mirrors the server. */
export function normaliseCustomerId(raw: string, channel: CustomerChannel): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (channel === "email") {
    const email = value.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  }
  let digits = value.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

// Numbers are shown exactly as they are stored (919876543210), so what is on
// screen matches the database and the chat records.

// ── API ──────────────────────────────────────────────────────────────────────

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error || `Request failed (${res.status})`, res.status);
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export interface CustomerInput {
  customer_name: string;
  customer_id: string;
  channel: CustomerChannel;
  email?: string;
  company?: string;
  note?: string;
}

export interface ImportResult {
  added: number;
  alreadyExisted: number;
  duplicateInFile: number;
  invalid: { row: number; reason: string }[];
  total: number;
}

export const listCustomers = () =>
  // Never hand back undefined: an unexpected response shape should show an empty
  // list, not blank the page.
  call<{ customers: Customer[] }>("/customers").then((b) => (Array.isArray(b?.customers) ? b.customers : []));

export const createCustomer = (input: CustomerInput) =>
  call<{ customer: Customer }>("/customers", json("POST", input)).then((b) => b.customer);

export const importCustomers = (rows: ParsedRow[]) =>
  call<ImportResult>("/customers/import", json("POST", { rows }));

export const updateCustomer = (
  id: string,
  changes: Partial<Pick<Customer, "customer_name" | "email" | "company" | "note">> & {
    addNote?: { text: string; author?: string; type?: string };
  }
) => call<{ customer: Customer }>(`/customers/${id}`, json("PATCH", changes)).then((b) => b.customer);

export const deleteCustomer = (id: string) =>
  call<{ success: boolean }>(`/customers/${id}`, { method: "DELETE" });

// ── Spreadsheet import ───────────────────────────────────────────────────────
// The file is read in the browser; only the rows travel to the server.

export interface ParsedRow {
  __row: number; // the row number in the file, so problems can be pointed at
  customer_name: string;
  customer_id: string;
  email: string;
  company: string;
  note: string;
  channel?: CustomerChannel;
}

export interface ParseResult {
  rows: ParsedRow[];
  headers: string[];
  /** Which spreadsheet column was used for each field. */
  mapping: Partial<Record<keyof ParsedRow, string>>;
  missingNumberColumn: boolean;
}

// Header names people actually use, lower-cased and stripped of punctuation.
const HEADER_ALIASES: Record<"customer_name" | "customer_id" | "email" | "company" | "note", string[]> = {
  customer_name: ["name", "customername", "customer", "fullname", "clientname", "contactname", "partyname"],
  customer_id: ["number", "phone", "mobile", "whatsapp", "whatsappnumber", "phonenumber", "mobilenumber", "contact", "contactnumber", "customerid"],
  email: ["email", "emailid", "mail", "emailaddress"],
  company: ["company", "business", "businessname", "firm", "organisation", "organization"],
  note: ["note", "notes", "remark", "remarks", "comment", "comments", "description"],
};

const tidy = (h: unknown) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const IMPORT_COLUMNS = "Name · Number · Email · Company · Note";

/** Read an .xlsx / .xls / .csv file into rows ready for import. */
export async function parseSpreadsheet(file: File): Promise<ParseResult> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) throw new Error("That file has no sheets in it");

  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, defval: "" });
  if (!grid.length) throw new Error("That file is empty");

  const headers = (grid[0] || []).map((h) => String(h ?? "").trim());
  const tidied = headers.map(tidy);

  const columnFor = (field: keyof typeof HEADER_ALIASES) => {
    const aliases = HEADER_ALIASES[field];
    const exact = tidied.findIndex((h) => aliases.includes(h));
    if (exact !== -1) return exact;
    // "customer phone no." style headers: fall back to a contains match.
    return tidied.findIndex((h) => h && aliases.some((a) => h.includes(a)));
  };

  const index = {
    customer_name: columnFor("customer_name"),
    customer_id: columnFor("customer_id"),
    email: columnFor("email"),
    company: columnFor("company"),
    note: columnFor("note"),
  };

  const mapping: ParseResult["mapping"] = {};
  (Object.keys(index) as (keyof typeof index)[]).forEach((field) => {
    if (index[field] !== -1) mapping[field] = headers[index[field]];
  });

  const cell = (row: unknown[], i: number) => (i === -1 ? "" : String(row[i] ?? "").trim());

  const rows: ParsedRow[] = [];
  for (let r = 1; r < grid.length; r++) {
    const row = grid[r] || [];
    const parsed: ParsedRow = {
      __row: r + 1, // 1-based, as shown in Excel
      customer_name: cell(row, index.customer_name),
      customer_id: cell(row, index.customer_id),
      email: cell(row, index.email),
      company: cell(row, index.company),
      note: cell(row, index.note),
    };
    // Skip rows that are entirely blank.
    if (!parsed.customer_name && !parsed.customer_id && !parsed.email && !parsed.company && !parsed.note) continue;
    rows.push(parsed);
  }

  return { rows, headers, mapping, missingNumberColumn: index.customer_id === -1 };
}

/** A small .xlsx with the expected headings, so the client knows the format. */
export async function downloadImportTemplate() {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Name", "Number", "Email", "Company", "Note"],
    ["Rahul Sharma", "9876543210", "rahul@example.com", "Sharma Traders", "Bought Flat A-402"],
    ["Priya Das", "+91 98300 11122", "", "", "Repeat customer"],
  ]);
  sheet["!cols"] = [{ wch: 22 }, { wch: 18 }, { wch: 26 }, { wch: 22 }, { wch: 30 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Customers");
  const buf = XLSX.write(book, { bookType: "xlsx", type: "array" });
  const url = URL.createObjectURL(new Blob([buf], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "flintbox-customers-template.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}
