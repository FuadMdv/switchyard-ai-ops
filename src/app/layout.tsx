import type { Metadata } from "next";
import "./base.css";
import "./shell.css";

export const metadata: Metadata = { title: "Switchyard" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
