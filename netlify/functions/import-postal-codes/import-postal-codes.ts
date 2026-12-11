// The monthly import of each country's postal codes from GeoNames, for the
// organisations that keep a list of them (netlify/scheduled.ts).
import { startsJob } from "../../scheduled";

export default startsJob("import-postal-codes");

// 06:30 UTC on the 1st, after the day's other jobs, in the same wake of the database (import-luma.ts).
export const config = { schedule: "30 6 1 * *" };
