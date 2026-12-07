import { render } from "@testing-library/react";

import { NewsRead } from "./news-read";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

describe("NewsRead", () => {
  it("asks for the frame once more, and shows nothing", () => {
    const { container } = render(<NewsRead />);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });
});
