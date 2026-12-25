import type { Clause, Policy } from "@/mcp/company-schemas";

export const CLAUSES = {
  plumbing: { id: "C1", kind: "covers", text: "We cover sudden and accidental discharge of water from plumbing, heating or a household appliance." },
  seepage: { id: "C2", kind: "excludes", text: "We do not cover damage from water that seeped or leaked over weeks, months or years." },
  storm: { id: "C3", kind: "covers", text: "We cover direct damage to the home from wind or hail, and from rain that enters through an opening they made." },
  fire: { id: "C4", kind: "covers", text: "We cover fire and smoke damage to the home and to the belongings in it." },
  theft: { id: "C5", kind: "covers", text: "We cover theft of belongings from the home, the garage or a locked shed." },
  flood: { id: "C6", kind: "excludes", text: "We do not cover water that rises from the ground, a river or the street." },
  empty: { id: "C7", kind: "condition", text: "If the home stood empty for more than 30 days, frozen pipes are covered only when the heating was left on." },
  tree: { id: "C8", kind: "covers", text: "We cover damage to the home from a falling tree, and up to $500 to take the tree away." },
  lightning: { id: "C9", kind: "covers", text: "We cover damage from lightning, including the power surge it sends through the wiring." },
  backup: { id: "C10", kind: "covers", text: "This added coverage pays for water that backs up through a drain or a sump pump, up to $10,000." },
} satisfies Record<string, Clause>;

const { backup, ...standard } = CLAUSES;
export const STANDARD_CLAUSES: Clause[] = Object.values(standard);
export const CLAUSES_WITH_BACKUP: Clause[] = [...STANDARD_CLAUSES, backup];

const policy = (policyNumber: string, startsOn: string, changes: Partial<Policy> = {}): Policy => ({
  policyNumber,
  startsOn,
  endsOn: startsOn.replace("2026", "2027"),
  limitCents: 32_000_000,
  deductibleCents: 100_000,
  windDeductibleCents: 200_000,
  clauses: STANDARD_CLAUSES,
  payoutAccount: `acct-example-${policyNumber.slice(-3)}`,
  ...changes,
});

export const policies: Policy[] = [
  policy("HO-70112", "2026-03-01"),
  policy("HO-70148", "2026-05-15"),
  policy("HO-70163", "2026-01-20"),
  policy("HO-70177", "2026-08-01"),
  policy("HO-70204", "2026-06-10", { limitCents: 41_000_000 }),
  policy("HO-70219", "2026-02-14"),
  policy("HO-70231", "2026-09-05"),
  policy("HO-70256", "2026-04-22"),
  policy("HO-70270", "2026-07-07"),
  policy("HO-70288", "2026-01-01", { endsOn: "2026-11-30" }),
  policy("HO-70301", "2026-10-12"),
  policy("HO-70315", "2026-03-28", { limitCents: 38_500_000 }),
  policy("HO-70322", "2026-05-02"),
  policy("HO-70340", "2026-06-18", { clauses: CLAUSES_WITH_BACKUP }),
  policy("HO-70356", "2026-02-25"),
  policy("HO-70371", "2026-11-03"),
];
