"use client";

import { House, Layers, ListChecks, MessageSquareText, TrainTrack, Wallet, Workflow, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import type { Person } from "@/lib/types";
import { PersonSwitch } from "./PersonSwitch";
import { SignOut } from "./SignOut";

type Item = { href: string; label: string; icon: ReactNode };

const GROUPS: { title: string; items: Item[] }[] = [
  { title: "Work", items: [
    { href: "/", label: "Home", icon: <House /> },
    { href: "/runs", label: "All runs", icon: <ListChecks /> },
    { href: "/queue", label: "Queue", icon: <Layers /> },
  ] },
  { title: "Setup", items: [
    { href: "/processes", label: "Processes", icon: <Workflow /> },
    { href: "/prompts", label: "Prompts", icon: <MessageSquareText /> },
    { href: "/tools", label: "Tools", icon: <Wrench /> },
  ] },
  { title: "Money", items: [{ href: "/spend", label: "Spend", icon: <Wallet /> }] },
];

type ShellProps = {
  waiting: number;
  person: Person;
  /** Null when people sign in for real. Then nobody can look at it as somebody else. */
  people: Person[] | null;
  children: ReactNode;
};

export function Shell({ waiting, person, people, children }: ShellProps) {
  const path = usePathname();
  const tabs = useRef<HTMLElement>(null);
  // The tab bar is wider than a phone, so the open screen is brought into view.
  useEffect(() => {
    const open = tabs.current?.querySelector<HTMLElement>("[aria-current]");
    if (open) tabs.current!.scrollLeft = open.offsetLeft - (tabs.current!.clientWidth - open.offsetWidth) / 2;
  }, [path]);
  const isOpen = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const link = ({ href, label, icon }: Item) => (
    <Link key={href} href={href} className="nav-item" aria-current={isOpen(href) ? "page" : undefined}>
      {icon}<span>{label}</span>{href === "/" && waiting > 0 && <b aria-label={`${waiting} wait for a person`}>{waiting}</b>}
    </Link>
  );
  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><i><TrainTrack /></i><span><b>Switchyard</b><small>Pellbrook Mutual</small></span></div>
        <nav>{GROUPS.map(({ title, items }) => <div key={title}><h2>{title}</h2>{items.map(link)}</div>)}</nav>
        {people ? <PersonSwitch person={person} people={people} /> : <SignOut person={person} />}
      </aside>
      <main>{children}</main>
      <nav className="tabbar" ref={tabs}>{GROUPS.flatMap(({ items }) => items).map(link)}</nav>
    </div>
  );
}
