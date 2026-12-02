import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { FONT_VARIABLES } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Solvix",
  description: "Mock IELTS tests with an estimated Band Score.",
};

/**
 * Every page is drawn per request, so Next.js can put the proxy's nonce on its scripts (the
 * Content Security Policy allows no script without it).
 */
export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>): Promise<ReactNode> {
  await connection();
  return (
    <html lang="en" className={FONT_VARIABLES}>
      <body className="bg-paper text-ink min-h-dvh antialiased">{children}</body>
    </html>
  );
}
