import type { ReactNode } from "react";

/** The main numbers of a page, side by side. */
export const Figures = ({ children }: { children: ReactNode }) => <ul className="figures">{children}</ul>;

type FigureProps = { icon: ReactNode; name: string; value: ReactNode; note?: string };

export const Figure = ({ icon, name, value, note }: FigureProps) => (
  <li className="card"><p>{icon}{name}</p><strong>{value}</strong>{note && <small>{note}</small>}</li>
);

export const percentOf = (part: number, all: number) => `${Math.round((part / Math.max(1, all)) * 100)}%`;
