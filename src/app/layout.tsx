import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Splash } from "@/components/brand/page-loading";

import { shownAppearance } from "./_server/theme";
import { FONT_VARIABLES } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Solvix",
  description: "Mock IELTS tests with an estimated Band Score.",
};

/**
 * Every page is drawn per request, so Next.js can put the proxy's nonce on its scripts (the
 * Content Security Policy allows no script without it). The theme chosen (a Student's on their
 * account, else in this browser) and the Animations switch are set on <html> here, so a page is
 * never drawn in the wrong theme or with movement switched off first (stories 22 and 46). A whole
 * load or reload shows the Solvix loader over the page for two seconds (owner, 7 December 2026).
 */
export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>): Promise<ReactNode> {
  await connection();
  const { theme, animations } = await shownAppearance();
  return (
    <html
      lang="en"
      className={FONT_VARIABLES}
      data-theme={theme ?? undefined}
      data-motion={animations ? undefined : "off"}
    >
      <body className="bg-paper text-ink min-h-dvh antialiased">
        {children}
        <Splash />
      </body>
    </html>
  );
}
