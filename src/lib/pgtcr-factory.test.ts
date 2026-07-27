import { describe, expect, it } from "vitest";

import {
  PGTCR_FACTORY_CONFIG,
  PGTCR_COLUMN_TYPES,
  buildPgtcrMetaEvidence,
  createPgtcrBuilderState,
  encodeKlerosExtraData,
  normalizeJurorCount,
} from "@/lib/pgtcr-factory";

describe("Stake Curate factory configuration", () => {
  it("uses the official permanent factory on Ethereum and Sepolia", () => {
    expect(PGTCR_FACTORY_CONFIG[1].factoryAddress.toLowerCase()).toBe(
      "0x69816b499b0ed9a60ac52cf2beb24827e5f13a89"
    );
    expect(PGTCR_FACTORY_CONFIG[11155111].factoryAddress.toLowerCase()).toBe(
      "0x22a57cd65092da41c5c1dffad03594fffc28ce20"
    );
  });

  it("builds permanent-list meta-evidence with the required policy and schema", () => {
    const state = createPgtcrBuilderState(
      11155111,
      "0x0000000000000000000000000000000000000001"
    );
    state.tcrTitle = "Payment-ready agents";
    state.tcrDescription = "Agents approved for payments.";
    state.tcrLogo = "/ipfs/logo";
    state.tcrPrimaryDocument = "/ipfs/policy";

    expect(buildPgtcrMetaEvidence(state)).toMatchObject({
      category: "Curated Lists",
      question: "Does the agent comply with the required criteria?",
      fileURI: "/ipfs/policy",
      metadata: {
        tcrTitle: "Payment-ready agents",
        itemName: "agent",
        itemNamePlural: "agents",
        logoURI: "/ipfs/logo",
        requireRemovalEvidence: true,
        columns: [
          {
            label: "Agent address",
            type: "address",
            isIdentifier: true,
          },
        ],
      },
      rulingOptions: {
        titles: ["Yes, Keep It Included", "No, Remove It"],
      },
    });
  });

  it("encodes Hidden Vote court 19 followed by an odd initial juror count", () => {
    expect(encodeKlerosExtraData(3)).toBe(
      `0x${"13".padStart(64, "0")}${"3".padStart(64, "0")}`
    );
    expect(normalizeJurorCount(34)).toBe(33);
    expect(normalizeJurorCount(8)).toBe(7);
    expect(normalizeJurorCount(0)).toBe(1);
  });

  it("does not offer a nested Curate address field type", () => {
    expect(PGTCR_COLUMN_TYPES.map((type) => type.value)).not.toContain("GTCR address");
  });
});
