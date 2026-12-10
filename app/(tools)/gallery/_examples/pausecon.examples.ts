// The PauseCon gallery group's example data, which its server file and its client examples both read.
import { offeredNights } from "@/lib/conferences/pausecon-nights";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";

/** PauseCon's five nights, as the nights form offers them. */
export const EXAMPLE_NIGHTS = offeredNights(
  ["2027-02-26", "2027-02-27", "2027-02-28", "2027-03-01", "2027-03-02"],
  DEFAULT_ORGANISATION,
);
