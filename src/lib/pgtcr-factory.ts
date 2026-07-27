export type PgtcrColumnType =
  | "address"
  | "rich address"
  | "number"
  | "text"
  | "boolean"
  | "image"
  | "file"
  | "link"
  | "long text";

export type PgtcrColumn = {
  label: string;
  description: string;
  type: PgtcrColumnType;
  isIdentifier: boolean;
  allowedFileTypes?: string;
};

export type PgtcrBuilderState = {
  tcrTitle: string;
  tcrDescription: string;
  tcrLogo: string;
  tcrPrimaryDocument: string;
  itemName: string;
  itemNamePlural: string;
  columns: PgtcrColumn[];
  tokenAddress: string;
  submissionMinDeposit: string;
  governorAddress: string;
  arbitratorAddress: string;
  numberOfJurors: string;
  submissionPeriodDuration: string;
  reinclusionPeriodDuration: string;
  withdrawingPeriodDuration: string;
  arbitrationParamsCooldown: string;
  challengeStakeMultiplier: string;
  sharedStakeMultiplier: string;
  winnerStakeMultiplier: string;
  loserStakeMultiplier: string;
};

export const PGTCR_COLUMN_TYPES: ReadonlyArray<{ value: PgtcrColumnType; label: string }> = [
  { value: "address", label: "Wallet address" },
  { value: "rich address", label: "Address with chain" },
  { value: "text", label: "Short text" },
  { value: "long text", label: "Long text" },
  { value: "number", label: "Number" },
  { value: "boolean", label: "Yes / no" },
  { value: "link", label: "Link" },
  { value: "image", label: "Image" },
  { value: "file", label: "File" },
] as const;

export const HIDDEN_VOTE_COURT_ID = 19;

export const PGTCR_FACTORY_CONFIG = {
  1: {
    factoryAddress: "0x69816b499b0ed9a60ac52cf2beb24827e5f13a89",
    arbitratorAddress: "0x988b3A538b618C7A603e1c11Ab82Cd16dbE28069",
  },
  11155111: {
    factoryAddress: "0x22a57cd65092da41c5c1dffad03594fffc28ce20",
    arbitratorAddress: "0x90992fb4e15ce0c59aeffb376460fda4ee19c879",
  },
} as const;

export const PGTCR_EVIDENCE_DISPLAY_URI =
  "/ipfs/QmbNJRDrrd5r9cHeApTP7pZaM7jgacDFMLED5Lj1RJMn79/index.html";

export function createPgtcrBuilderState(
  chainId: keyof typeof PGTCR_FACTORY_CONFIG,
  governorAddress = ""
): PgtcrBuilderState {
  const config = PGTCR_FACTORY_CONFIG[chainId];
  return {
    tcrTitle: "",
    tcrDescription: "",
    tcrLogo: "",
    tcrPrimaryDocument: "",
    itemName: "agent",
    itemNamePlural: "agents",
    columns: [
      {
        label: "Agent address",
        description: "The onchain address that identifies the agent.",
        type: "address",
        isIdentifier: true,
      },
    ],
    tokenAddress: "",
    submissionMinDeposit: "0.05",
    governorAddress,
    arbitratorAddress: config.arbitratorAddress,
    numberOfJurors: "3",
    submissionPeriodDuration: "84",
    reinclusionPeriodDuration: "12",
    withdrawingPeriodDuration: "84",
    arbitrationParamsCooldown: "168",
    challengeStakeMultiplier: "50",
    sharedStakeMultiplier: "100",
    winnerStakeMultiplier: "100",
    loserStakeMultiplier: "200",
  };
}

export function normalizeJurorCount(value: string | number): number {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed)) return 3;
  const bounded = Math.min(33, Math.max(1, parsed));
  return bounded % 2 === 0 ? Math.max(1, bounded - 1) : bounded;
}

export function encodeKlerosExtraData(numberOfJurors: string | number): `0x${string}` {
  const jurors = normalizeJurorCount(numberOfJurors);
  return `0x${HIDDEN_VOTE_COURT_ID.toString(16).padStart(64, "0")}${jurors
    .toString(16)
    .padStart(64, "0")}`;
}

function articleFor(value: string): "a" | "an" {
  return /^[aeiou]/i.test(value.trim()) ? "an" : "a";
}

export function buildPgtcrMetaEvidence(state: PgtcrBuilderState) {
  const itemName = state.itemName.trim().toLowerCase() || "item";
  const common = {
    category: "Curated Lists",
    question: `Does the ${itemName} comply with the required criteria?`,
    fileURI: state.tcrPrimaryDocument,
    evidenceDisplayInterfaceURI: PGTCR_EVIDENCE_DISPLAY_URI,
    metadata: {
      tcrTitle: state.tcrTitle.trim(),
      tcrDescription: state.tcrDescription.trim(),
      columns: state.columns,
      itemName,
      itemNamePlural: state.itemNamePlural.trim().toLowerCase(),
      logoURI: state.tcrLogo,
      requireRemovalEvidence: true,
    },
  };

  return {
    title: `Keep ${articleFor(itemName)} ${itemName} in ${state.tcrTitle.trim()}`,
    description: `Someone requested to remove ${articleFor(itemName)} ${itemName} from ${state.tcrTitle.trim()}`,
    rulingOptions: {
      titles: ["Yes, Keep It Included", "No, Remove It"],
      descriptions: [
        `Select this if the ${itemName} complies with the required criteria and should be kept included.`,
        `Select this if the ${itemName} does not comply with the required criteria and should be removed.`,
      ],
    },
    ...common,
  };
}
