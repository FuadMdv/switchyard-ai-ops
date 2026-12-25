import type { Recordings } from "../recorded";
import { coverageRecordings } from "./coverage";
import { estimateRecordings } from "./estimates";
import { letterRecordings } from "./letters";
import { noticeRecordings } from "./notices";

export const recordings: Recordings = {
  "notice-reader": noticeRecordings,
  "coverage-reader": coverageRecordings,
  "estimate-reviewer": estimateRecordings,
  "letter-writer": letterRecordings,
};
