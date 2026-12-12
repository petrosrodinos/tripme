import type { BulkInviteRow } from "@/features/groups/interfaces/groups.interfaces";

/** Splits CSV text into rows of cells (quotes, escaped quotes, commas or semicolons, CRLF). */
export const parseCsv = (text: string): string[][] => {
    const clean = text.replace(/^\uFEFF/, "");
    const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
    const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < clean.length; i++) {
        const c = clean[i];
        if (quoted) {
            if (c === '"' && clean[i + 1] === '"') {
                cell += '"';
                i++;
            } else if (c === '"') quoted = false;
            else cell += c;
        } else if (c === '"') quoted = true;
        else if (c === sep) {
            row.push(cell);
            cell = "";
        } else if (c === "\n" || c === "\r") {
            if (c === "\r" && clean[i + 1] === "\n") i++;
            row.push(cell);
            rows.push(row);
            row = [];
            cell = "";
        } else cell += c;
    }
    if (cell || row.length) {
        row.push(cell);
        rows.push(row);
    }
    return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
};

const HEADERS: Record<keyof BulkInviteRow, RegExp> = {
    name: /^(full ?name|name|traveller|traveler|passenger|όνομα|ονοματεπώνυμο)$/i,
    phone: /^(phone|mobile|tel|telephone|phone number|mobile number|κινητό|τηλέφωνο)$/i,
    email: /^(e-?mail|email address)$/i,
};

/**
 * Travellers from a CSV export (any column order). Recognises name / phone / email headers; without
 * a header row, guesses each column from its values. Returns the rows and which columns were found.
 */
export const travellersFromCsv = (text: string): { rows: BulkInviteRow[]; columns: (keyof BulkInviteRow)[] } => {
    const table = parseCsv(text);
    if (!table.length) return { rows: [], columns: [] };
    const header = table[0];
    const fromHeader = Object.fromEntries(
        (Object.keys(HEADERS) as (keyof BulkInviteRow)[]).map((key) => [key, header.findIndex((h) => HEADERS[key].test(h.replace(/[_*]/g, " ").trim()))]),
    ) as Record<keyof BulkInviteRow, number>;
    const hasHeader = Object.values(fromHeader).some((i) => i >= 0);
    const body = hasHeader ? table.slice(1) : table;
    const index = hasHeader ? fromHeader : guessColumns(body);
    const columns = (Object.keys(index) as (keyof BulkInviteRow)[]).filter((k) => index[k] >= 0);
    const rows = body
        .map((r) => ({
            name: index.name >= 0 ? r[index.name] || undefined : undefined,
            phone: index.phone >= 0 ? r[index.phone] || undefined : undefined,
            email: index.email >= 0 ? r[index.email] || undefined : undefined,
        }))
        .filter((r) => r.name || r.phone || r.email);
    return { rows, columns };
};

const guessColumns = (body: string[][]): Record<keyof BulkInviteRow, number> => {
    const width = Math.max(0, ...body.map((r) => r.length));
    const share = (col: number, test: (v: string) => boolean) => body.filter((r) => r[col] && test(r[col])).length / Math.max(1, body.length);
    const result = { name: -1, phone: -1, email: -1 };
    for (let col = 0; col < width; col++) {
        if (result.email < 0 && share(col, (v) => /@/.test(v)) > 0.5) result.email = col;
        else if (result.phone < 0 && share(col, (v) => /^\+?[\d\s().-]{7,}$/.test(v)) > 0.5) result.phone = col;
        else if (result.name < 0 && share(col, (v) => /[A-Za-zΑ-Ωα-ω]/.test(v)) > 0.5) result.name = col;
    }
    return result;
};
