import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DeploymentReviewDialog } from "@/app/launch/builder/page";
import { createPgtcrBuilderState } from "@/lib/pgtcr-factory";

describe("Stake Curate deployment review", () => {
  it("previews permanent settings and requires explicit confirmation", () => {
    const onConfirm = vi.fn();
    const state = {
      ...createPgtcrBuilderState(11155111),
      tcrTitle: "Trusted payment agents",
      tcrDescription: "Agents approved for payment workflows.",
      tokenAddress: "0x0000000000000000000000000000000000000001",
      governorAddress: "0x0000000000000000000000000000000000000002",
    };

    render(
      <DeploymentReviewDialog
        open
        onOpenChange={vi.fn()}
        state={state}
        chainName="Sepolia"
        deploying={false}
        onConfirm={onConfirm}
      />
    );

    expect(screen.getByRole("heading", { name: "Are you sure this list is ready?" })).toBeInTheDocument();
    expect(screen.getByText("The stake token is permanent")).toBeInTheDocument();
    expect(screen.getByText("The governor controls future changes")).toBeInTheDocument();
    expect(screen.getByText(state.tokenAddress)).toBeInTheDocument();
    expect(screen.getByText(state.governorAddress)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Yes, deploy this list" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
