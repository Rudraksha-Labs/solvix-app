import { REQUEST_PATH } from "@/lib/forms/premium";
import { dateWords } from "@/lib/time";
import type { RequestBanner } from "@/modules/premium";

/**
 * What the banner of a decided Premium Request says (ticket 38; stories 51, 158 and 159;
 * design system 10.22; prototype: the once-only banner on Home and the Tiers page). The Tiers'
 * names are Settings (ADR 0003), passed in. Pure, for the layout and the tests.
 */

export type BannerShown = {
  readonly requestId: string;
  readonly approved: boolean;
  readonly title: string;
  readonly text: string;
  readonly go: { readonly label: string; readonly href: string };
};

const TESTS = { label: "Open the Tests", href: "/tests" };

function approvedText(banner: RequestBanner, tierName: string): string {
  const until = banner.endsAt === null ? "" : dateWords(banner.endsAt);
  if (banner.kind === "upgrade")
    return `You are on ${tierName} now, until ${until}, the same end date.`;
  if (banner.kind === "renewal") return `Your ${tierName} Premium Period now runs until ${until}.`;
  return `You are on ${tierName} until ${until}. Module Mocks are open.`;
}

export function bannerShown(
  banner: RequestBanner,
  names: readonly [string, string, string],
): BannerShown {
  const tierName = names[banner.tierRank];
  if (banner.state === "approved")
    return {
      requestId: banner.requestId,
      approved: true,
      title:
        banner.kind === "upgrade"
          ? "Your upgrade was approved."
          : "Your Premium Request was approved.",
      text: approvedText(banner, tierName),
      go: TESTS,
    };
  return {
    requestId: banner.requestId,
    approved: false,
    title: `Your request for ${tierName} was not approved.`,
    text: "Open it to see why and send a new one.",
    go: { label: "See why", href: REQUEST_PATH },
  };
}
