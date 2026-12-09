// A query's values as the text Postgres reads, written as node-postgres
// writes them, so that the server, not the driver, reads each as the type
// the query gives it: a string to a jsonb parameter is JSON, an object is
// its JSON, an array is an array literal of any type, and a Date keeps this
// process's time zone (lib/server/db.server.ts).

/** `value` as the text of a parameter, or null for SQL's NULL (undefined too). */
export function asText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (ArrayBuffer.isView(value)) return `\\x${bytes(value).toString("hex")}`;
  if (value instanceof Date) return dateText(value);
  if (Array.isArray(value)) return arrayText(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function bytes(view: ArrayBufferView): Buffer {
  return Buffer.from(view.buffer, view.byteOffset, view.byteLength);
}

/** An array literal, each element quoted, or NULL; an element that's an array is a dimension of its own. */
function arrayText(values: unknown[]): string {
  const elements = values.map((item) => {
    if (item === null || item === undefined) return "NULL";
    if (Array.isArray(item)) return arrayText(item);
    if (ArrayBuffer.isView(item)) return `\\\\x${bytes(item).toString("hex")}`;
    return `"${asText(item)!.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  });
  return `{${elements.join(",")}}`;
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** The date's local time and offset, "2026-12-09T14:05:00.000+00:00", as BC dates are written too. */
function dateText(date: Date): string {
  const minutes = -date.getTimezoneOffset();
  const sign = minutes < 0 ? "-" : "+";
  const offset = `${sign}${pad(Math.floor(Math.abs(minutes) / 60))}:${pad(Math.abs(minutes) % 60)}`;
  const year = date.getFullYear();
  const day = `${pad(year < 1 ? 1 - year : year, 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
  return `${day}T${time}${offset}${year < 1 ? " BC" : ""}`;
}
