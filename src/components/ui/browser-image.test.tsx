import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { BrowserImage } from "./browser-image";

// Ticket 44: next/image writes a style attribute the Content Security Policy refuses, so the
// picture is drawn only in the browser; the server's HTML holds an empty box with its name.

const PICTURE = { src: "/api/x", alt: "Screenshot from Asha", width: 36, height: 64 };

describe("a picture drawn in the browser", () => {
  it("writes no style attribute in the server's HTML, only a named box", () => {
    const html = renderToString(<BrowserImage {...PICTURE} unoptimized className="shot" />);
    expect(html).not.toContain("style=");
    expect(html).toContain('aria-label="Screenshot from Asha"');
    expect(html).toContain('class="shot"');
  });

  it("is the picture once the page runs", () => {
    render(<BrowserImage {...PICTURE} unoptimized className="shot" />);
    expect(screen.getByRole("img", { name: "Screenshot from Asha" }).tagName).toBe("IMG");
  });
});
