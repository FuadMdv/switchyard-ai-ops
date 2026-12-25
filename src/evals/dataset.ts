import { officeDay } from "@/lib/clock";
import { fingerprint } from "@/lib/hash";
import type { Check, PromptId } from "@/lib/types";

export type EvalCase<Input, Expected> = {
  id: string;
  title: string;
  /** Where the recorded answer is filed: a claim, or the case itself when it was made up for the eval. */
  subject: string;
  /** Failing a critical case blocks a release even if the version in use fails it too. */
  critical: boolean;
  addedOn: string;
  input: Input;
  expected: Expected;
};

/** Questions with known answers for one prompt. `grade` is plain code: no model judges another. */
export type Dataset<Input, Output, Expected> = {
  promptId: PromptId;
  /** Raise this when `grade` changes, so older results stop counting. */
  graderVersion: number;
  cases: EvalCase<Input, Expected>[];
  grade(output: Output, expected: Expected): Check[];
};
export type AnyDataset = Dataset<unknown, unknown, unknown>;

export const casesOn = <Input, Expected>(dataset: { cases: EvalCase<Input, Expected>[] }, moment: string) =>
  dataset.cases.filter(({ addedOn }) => addedOn <= officeDay(moment));

/** The fingerprint of the questions as they stood at that moment. */
export const datasetChecksum = (dataset: AnyDataset, moment: string) =>
  fingerprint({ graderVersion: dataset.graderVersion, cases: casesOn(dataset, moment) });

export const check = (name: string, passed: boolean, detail: string): Check => ({ name, passed, detail: passed ? null : detail });
export const checkSame = (name: string, actual: unknown, expected: unknown) =>
  check(name, fingerprint(actual) === fingerprint(expected), `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
