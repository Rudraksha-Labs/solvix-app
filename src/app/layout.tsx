import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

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
    <html lang="en">
      <body className="bg-background text-foreground min-h-dvh antialiased">{children}</body>
    </html>
  );
}
