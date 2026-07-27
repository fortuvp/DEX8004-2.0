import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AgentReputationLogo } from "@/components/brand/agent-reputation-logo";

describe("AgentReputationLogo", () => {
  it("renders the title-cased text-only wordmark", () => {
    const { container } = render(<AgentReputationLogo />);

    expect(screen.getByText("Agent")).toBeInTheDocument();
    expect(screen.getByText("Reputation")).toBeInTheDocument();
    expect(screen.getByText("Agent Reputation")).toHaveClass("sr-only");
    expect(container.querySelector("img, svg")).toBeNull();
  });
});
