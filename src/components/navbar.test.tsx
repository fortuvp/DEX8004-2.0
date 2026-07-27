import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/verified" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));
vi.mock("@/components/web3/connect-button", () => ({ ConnectButton: () => <button>Wallet</button> }));
vi.mock("@/components/verification-environment-provider", () => ({
  useVerificationEnvironment: () => ({
    environment: "testnet",
    setEnvironment: vi.fn(),
    withEnvironment: (href: string) => `${href}?verificationEnvironment=testnet`,
  }),
}));

import { Navbar } from "@/components/navbar";

describe("Navbar", () => {
  it("renders the verification environment selector for desktop and mobile navigation", async () => {
    const user = userEvent.setup();
    render(<Navbar />);
    expect(screen.getAllByRole("link", { name: "Agent Reputation by Kleros home" })).toHaveLength(2);
    const selectors = screen.getAllByLabelText("Verification registry network");
    expect(selectors).toHaveLength(2);
    expect(selectors.every((selector) => selector.textContent === "Testnet")).toBe(true);
    expect(selectors.every((selector) => selector.querySelector("svg"))).toBe(true);
    expect(selectors[1].parentElement).toHaveClass("hidden", "sm:block");
    const compactMyAgentsLink = screen
      .getAllByRole("link", { name: "My agents" })
      .find((link) => link.getAttribute("aria-label") === "My agents");
    expect(compactMyAgentsLink).toHaveClass("hidden", "sm:inline-flex");
    expect(screen.queryByRole("link", { name: "Explore" })).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "Verified Agents" }).every((link) =>
        link.getAttribute("href")?.includes("verificationEnvironment=testnet")
      )
    ).toBe(true);
    expect(screen.getByRole("link", { name: "Build a Certificate" })).toHaveAttribute("href", "/launch");
    await user.click(screen.getByRole("button", { name: "Open navigation" }));
    expect(screen.getByRole("button", { name: "Use Testnet registry" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Use Mainnet registry" })).toHaveAttribute("aria-pressed", "false");
  });

  it("keeps Skills local and removes the mistaken Source code navigation item", () => {
    render(<Navbar />);

    expect(
      screen
        .getAllByRole("link", { name: "Skills" })
        .every((link) => link.getAttribute("href") === "/skills" && link.getAttribute("target") === null)
    ).toBe(true);
    expect(screen.queryByRole("link", { name: "Source code" })).not.toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Primary navigation" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Primary navigation" })).not.toHaveClass("border");
  });
});
