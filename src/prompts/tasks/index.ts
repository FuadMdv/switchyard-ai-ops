import { coverageReader } from "./coverage-reader";
import { estimateReviewer } from "./estimate-reviewer";
import { letterWriter } from "./letter-writer";
import { noticeReader } from "./notice-reader";

export const promptTasks = {
  "notice-reader": noticeReader,
  "coverage-reader": coverageReader,
  "estimate-reviewer": estimateReviewer,
  "letter-writer": letterWriter,
};
