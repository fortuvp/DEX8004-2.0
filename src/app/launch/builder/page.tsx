"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CircleHelp,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  ImageIcon,
  Loader2,
  LockKeyhole,
  Plus,
  RotateCcw,
  Rocket,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { decodeEventLog, isAddress, parseUnits } from "viem";
import { useAccount, useChainId, usePublicClient, useWriteContract } from "wagmi";
import { toast } from "sonner";

import { ConnectButton } from "@/components/web3/connect-button";
import { useVerificationEnvironment } from "@/components/verification-environment-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PERMANENT_GTCR_FACTORY_ABI } from "@/lib/abi/permanent-gtcr-factory";
import { ERC20_ABI } from "@/lib/abi/erc20";
import { executeConfirmedTransaction } from "@/lib/confirmed-transaction";
import { uploadFileToIpfs, uploadJsonToIpfs } from "@/lib/ipfs";
import {
  HIDDEN_VOTE_COURT_ID,
  PGTCR_COLUMN_TYPES,
  PGTCR_FACTORY_CONFIG,
  buildPgtcrMetaEvidence,
  createPgtcrBuilderState,
  encodeKlerosExtraData,
  normalizeJurorCount,
  type PgtcrBuilderState,
  type PgtcrColumn,
  type PgtcrColumnType,
} from "@/lib/pgtcr-factory";

const IDENTIFIER_TYPES = new Set<PgtcrColumnType>(["address", "text"]);
const STEP_LABELS = ["List & policy", "Item schema", "Review & deploy"] as const;

function isSupportedChainId(chainId: number): chainId is keyof typeof PGTCR_FACTORY_CONFIG {
  return chainId === 1 || chainId === 11155111;
}

function asNonNegativeNumber(value: string): number | null {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function validateStep(step: number, state: PgtcrBuilderState): string | null {
  if (step === 1) {
    if (!state.tcrTitle.trim()) return "Add a list name.";
    if (state.tcrTitle.trim().length > 40) return "Keep the list name under 40 characters.";
    if (!state.tcrDescription.trim()) return "Add a clear list description.";
    if (state.tcrDescription.trim().length > 255) return "Keep the description under 255 characters.";
    if (!state.tcrLogo.trim()) return "Upload a logo or enter its IPFS URI.";
    if (!state.tcrPrimaryDocument.trim()) return "Upload the policy document or enter its IPFS URI.";
  }

  if (step === 2) {
    if (!state.itemName.trim() || !state.itemNamePlural.trim()) return "Add the singular and plural item names.";
    if (state.itemName.trim().length > 20 || state.itemNamePlural.trim().length > 20) {
      return "Keep item names under 20 characters.";
    }
    if (!state.columns.length) return "Add at least one item field.";
    if (state.columns.some((column) => !column.label.trim() || !column.description.trim())) {
      return "Every item field needs a label and description.";
    }
    const identifiers = state.columns.filter((column) => column.isIdentifier);
    if (!identifiers.length) return "Mark at least one field as the unique identifier.";
    if (identifiers.length > 5) return "Stake Curate supports at most five identifier fields.";
    if (identifiers.some((column) => !IDENTIFIER_TYPES.has(column.type))) {
      return "Identifier fields must be an address or short text.";
    }
    if (!isAddress(state.tokenAddress)) return "Enter a valid ERC-20 stake token address.";
    if (asNonNegativeNumber(state.submissionMinDeposit) === null) return "Enter a valid minimum stake.";
  }

  if (step === 3) {
    if (!isAddress(state.governorAddress)) return "Enter a valid governor address.";
    if (!isAddress(state.arbitratorAddress)) return "Enter a valid arbitrator address.";
    const jurors = Number(state.numberOfJurors);
    if (!Number.isInteger(jurors) || jurors < 1 || jurors > 33 || jurors % 2 === 0) {
      return "Choose an odd initial juror count from 1 to 33.";
    }
    const settings = [
      state.submissionPeriodDuration,
      state.reinclusionPeriodDuration,
      state.withdrawingPeriodDuration,
      state.arbitrationParamsCooldown,
      state.challengeStakeMultiplier,
      state.sharedStakeMultiplier,
      state.winnerStakeMultiplier,
      state.loserStakeMultiplier,
    ];
    if (settings.some((value) => asNonNegativeNumber(value) === null)) {
      return "All periods and stake multipliers must be non-negative numbers.";
    }
  }

  return null;
}

export default function StakeCurateBuilderPage() {
  const { environment, deployment, setEnvironment } = useVerificationEnvironment();
  const supportedChainId = isSupportedChainId(deployment.chainId) ? deployment.chainId : 11155111;
  const { address, isConnected } = useAccount();
  const walletChainId = useChainId();
  const publicClient = usePublicClient({ chainId: supportedChainId });
  const { writeContractAsync } = useWriteContract();
  const [step, setStep] = React.useState(1);
  const [state, setState] = React.useState<PgtcrBuilderState>(() => createPgtcrBuilderState(11155111));
  const [storageReady, setStorageReady] = React.useState(false);
  const [uploading, setUploading] = React.useState<"logo" | "policy" | null>(null);
  const [deploying, setDeploying] = React.useState(false);
  const [deploymentReviewOpen, setDeploymentReviewOpen] = React.useState(false);
  const [deployed, setDeployed] = React.useState<{ address: `0x${string}`; hash: `0x${string}` } | null>(null);

  const storageKey = `agent-reputation.pgtcr-builder.${supportedChainId}`;

  React.useEffect(() => {
    setStorageReady(false);
    const cached = window.localStorage.getItem(storageKey);
    let next = createPgtcrBuilderState(supportedChainId, address || "");
    if (cached) {
      try {
        next = { ...next, ...(JSON.parse(cached) as Partial<PgtcrBuilderState>) };
      } catch {
        window.localStorage.removeItem(storageKey);
      }
    }
    const config = PGTCR_FACTORY_CONFIG[supportedChainId];
    next.arbitratorAddress = config.arbitratorAddress;
    next.numberOfJurors = String(normalizeJurorCount(next.numberOfJurors));
    if (!next.governorAddress && address) next.governorAddress = address;
    setState(next);
    setStep(1);
    setDeployed(null);
    setStorageReady(true);
  }, [address, storageKey, supportedChainId]);

  React.useEffect(() => {
    if (!storageReady) return;
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  }, [state, storageKey, storageReady]);

  function update<K extends keyof PgtcrBuilderState>(key: K, value: PgtcrBuilderState[K]) {
    setState((current) => ({ ...current, [key]: value }));
  }

  function goNext() {
    const error = validateStep(step, state);
    if (error) {
      toast.error(error);
      return;
    }
    setStep((current) => Math.min(3, current + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goBack() {
    setStep((current) => Math.max(1, current - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetBuilder() {
    window.localStorage.removeItem(storageKey);
    setState(createPgtcrBuilderState(supportedChainId, address || ""));
    setStep(1);
    setDeployed(null);
    setDeploymentReviewOpen(false);
    toast.success("List creation reset.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleUpload(kind: "logo" | "policy", file?: File) {
    if (!file) return;
    if (kind === "logo" && !file.type.startsWith("image/")) {
      toast.error("The logo must be an image.");
      return;
    }
    setUploading(kind);
    try {
      const uri = await uploadFileToIpfs(file, { operation: "evidence" });
      update(kind === "logo" ? "tcrLogo" : "tcrPrimaryDocument", uri);
      toast.success(kind === "logo" ? "Logo uploaded to IPFS." : "Policy uploaded to IPFS.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(null);
    }
  }

  function updateColumn(index: number, patch: Partial<PgtcrColumn>) {
    update(
      "columns",
      state.columns.map((column, columnIndex) => {
        if (columnIndex !== index) return column;
        const next = { ...column, ...patch };
        if (!IDENTIFIER_TYPES.has(next.type)) next.isIdentifier = false;
        return next;
      })
    );
  }

  function addColumn() {
    update("columns", [
      ...state.columns,
      {
        label: "",
        description: "",
        type: "text",
        isIdentifier: false,
      },
    ]);
  }

  function removeColumn(index: number) {
    if (state.columns.length === 1) {
      toast.error("A list needs at least one item field.");
      return;
    }
    update("columns", state.columns.filter((_, columnIndex) => columnIndex !== index));
  }

  function reviewDeployment() {
    const validationError = validateStep(1, state) || validateStep(2, state) || validateStep(3, state);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    if (!isConnected || !address) {
      toast.error("Connect the wallet that will deploy this list.");
      return;
    }
    if (walletChainId !== supportedChainId) {
      toast.error(`Switch your wallet to ${deployment.chainName}.`);
      return;
    }
    if (!publicClient) {
      toast.error("No RPC client is available for this network.");
      return;
    }
    setDeploymentReviewOpen(true);
  }

  async function confirmDeployment() {
    setDeploymentReviewOpen(false);
    await deploy();
  }

  async function copyDeploymentValue(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(successMessage);
    } catch {
      toast.error("Could not copy this value.");
    }
  }

  async function deploy() {
    const validationError = validateStep(1, state) || validateStep(2, state) || validateStep(3, state);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    if (!isConnected || !address) {
      toast.error("Connect the wallet that will deploy this list.");
      return;
    }
    if (walletChainId !== supportedChainId) {
      toast.error(`Switch your wallet to ${deployment.chainName}.`);
      return;
    }
    if (!publicClient) {
      toast.error("No RPC client is available for this network.");
      return;
    }

    setDeploying(true);
    try {
      const tokenAddress = state.tokenAddress as `0x${string}`;
      const tokenCode = await publicClient.getCode({ address: tokenAddress });
      if (!tokenCode || tokenCode === "0x") throw new Error("The stake token address is not a contract on this network.");

      const [decimals, symbol] = await Promise.all([
        publicClient.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: "decimals",
        }),
        publicClient.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: "symbol",
        }),
      ]);
      if (Number(decimals) > 255) throw new Error("The stake token returned invalid decimals.");

      toast.message("Uploading the final list policy to IPFS…");
      const metaEvidenceUri = await uploadJsonToIpfs(buildPgtcrMetaEvidence(state), {
        operation: "evidence",
        filename: "meta-evidence.json",
      });

      const factory = PGTCR_FACTORY_CONFIG[supportedChainId];
      const periods = [
        BigInt(Math.round(Number(state.submissionPeriodDuration) * 60 * 60)),
        BigInt(Math.round(Number(state.reinclusionPeriodDuration) * 60 * 60)),
        BigInt(Math.round(Number(state.withdrawingPeriodDuration) * 60 * 60)),
        BigInt(Math.round(Number(state.arbitrationParamsCooldown) * 60 * 60)),
      ] as const;
      const multipliers = [
        BigInt(Math.ceil(Number(state.sharedStakeMultiplier)) * 100),
        BigInt(Math.ceil(Number(state.winnerStakeMultiplier)) * 100),
        BigInt(Math.ceil(Number(state.loserStakeMultiplier)) * 100),
        BigInt(Math.ceil(Number(state.challengeStakeMultiplier)) * 100),
      ] as const;
      const minimumDeposit = parseUnits(state.submissionMinDeposit, Number(decimals));

      toast.message(`Confirm the Stake Curate deployment using ${symbol}.`);
      const result = await executeConfirmedTransaction({
        simulate: async () =>
          (
            await publicClient.simulateContract({
              account: address,
              address: factory.factoryAddress,
              abi: PERMANENT_GTCR_FACTORY_ABI,
              functionName: "deploy",
              args: [
                state.arbitratorAddress as `0x${string}`,
                encodeKlerosExtraData(state.numberOfJurors),
                metaEvidenceUri,
                state.governorAddress as `0x${string}`,
                tokenAddress,
                minimumDeposit,
                periods,
                multipliers,
              ],
            })
          ).request,
        write: (request) => writeContractAsync(request),
        wait: (hash) => publicClient.waitForTransactionReceipt({ hash }),
      });

      const event = result.receipt.logs
        .map((log) => {
          try {
            return decodeEventLog({
              abi: PERMANENT_GTCR_FACTORY_ABI,
              data: log.data,
              topics: log.topics,
            });
          } catch {
            return null;
          }
        })
        .find((entry) => entry?.eventName === "NewGTCR");

      const registryAddress =
        event?.eventName === "NewGTCR" ? (event.args._address as `0x${string}`) : undefined;
      if (!registryAddress) {
        throw new Error(
          `The deployment was confirmed, but the new list address could not be decoded. Transaction: ${result.hash}`
        );
      }

      setDeployed({ address: registryAddress, hash: result.hash });
      window.localStorage.removeItem(storageKey);
      toast.success("Stake Curate list deployed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Deployment failed.");
    } finally {
      setDeploying(false);
    }
  }

  if (deployed) {
    const curateUrl = `https://curate.kleros.io/tcr/${supportedChainId}/${deployed.address}`;
    return (
      <div className="min-h-screen bg-[#05080d] text-white">
        <main className="container mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
          <div className="border border-emerald-300/20 bg-emerald-300/[0.045] p-7 text-center sm:p-12">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-300/25 bg-emerald-300/10 text-emerald-200">
              <Check className="h-7 w-7" />
            </div>
            <Badge className="mt-6 border-emerald-300/25 bg-emerald-300/10 text-emerald-100">DEPLOYED</Badge>
            <h1 className="mt-5 text-3xl font-semibold sm:text-5xl">{state.tcrTitle}</h1>
            <p className="mx-auto mt-4 max-w-xl text-white/60">
              Your Stake Curate certificate list is live on {deployment.chainName}. You can now review it in Curate and start accepting submissions.
            </p>
            <div className="mt-7 border border-amber-300/25 bg-amber-300/[0.055] p-4 text-left">
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" />
                <div>
                  <p className="text-sm font-semibold text-amber-100">Save this registry address now</p>
                  <p className="mt-1 text-xs leading-5 text-amber-50/65">
                    This is the public address of your list. If you lose it, you will need to recover it from the deployment transaction or ask the Kleros team for help.
                  </p>
                </div>
              </div>
              <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-amber-100/55">
                Registry contract address
              </p>
              <code className="mt-2 block break-all border border-white/10 bg-black/25 p-3 text-xs text-white/75">
                {deployed.address}
              </code>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  className="border-amber-200/20 bg-amber-100/[0.04] text-amber-50 hover:bg-amber-100/[0.08]"
                  onClick={() => copyDeploymentValue(deployed.address, "Registry address copied.")}
                >
                  <Copy className="h-4 w-4" /> Copy address
                </Button>
                <Button asChild variant="outline" className="border-amber-200/20 bg-amber-100/[0.04] text-amber-50 hover:bg-amber-100/[0.08]">
                  <a href={`${deployment.explorerBaseUrl}/address/${deployed.address}`} target="_blank" rel="noreferrer">
                    View contract <ExternalLink />
                  </a>
                </Button>
              </div>
            </div>
            <div className="mt-4 border border-cyan-300/20 bg-cyan-300/[0.045] p-4 text-left">
              <p className="text-sm font-semibold text-cyan-100">Browse your registry in Curate</p>
              <p className="mt-1 text-xs leading-5 text-cyan-50/60">
                This direct link opens the new list immediately in the Curate interface.
              </p>
              <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-100/50">
                Curate registry link
              </p>
              <a
                href={curateUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 block break-all border border-cyan-200/15 bg-black/25 p-3 font-mono text-[11px] leading-5 text-cyan-100/75 transition hover:border-cyan-200/30 hover:text-cyan-50"
              >
                {curateUrl}
              </a>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button asChild className="bg-cyan-300 text-[#041014] hover:bg-cyan-200">
                  <a href={curateUrl} target="_blank" rel="noreferrer">
                    Open registry in Curate <ExternalLink />
                  </a>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-cyan-200/20 bg-cyan-100/[0.04] text-cyan-50 hover:bg-cyan-100/[0.08]"
                  onClick={() => copyDeploymentValue(curateUrl, "Curate registry link copied.")}
                >
                  <Copy className="h-4 w-4" /> Copy Curate link
                </Button>
              </div>
            </div>
            <div className="mt-4 border border-violet-300/20 bg-violet-300/[0.045] p-4 text-left">
              <p className="text-sm font-semibold text-violet-100">Only the selected governor can make changes</p>
              <p className="mt-1 text-xs leading-5 text-violet-50/60">
                The governor below is the only address authorized to update mutable registry settings. Keep access to it secure.
              </p>
              <code className="mt-3 block break-all font-mono text-[11px] text-violet-100/70">
                {state.governorAddress}
              </code>
            </div>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild variant="outline" className="border-white/15 bg-white/[0.035]">
                <a href={`${deployment.explorerBaseUrl}/tx/${deployed.hash}`} target="_blank" rel="noreferrer">
                  View deployment transaction <ExternalLink />
                </a>
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#05080d] text-white">
      <main className="container mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-col gap-6 border-b border-white/10 pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link href="/launch" className="inline-flex items-center gap-2 text-sm text-white/50 transition hover:text-white">
              <ArrowLeft className="h-4 w-4" /> Certificate launch
            </Link>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-semibold sm:text-5xl">Create your list</h1>
              <Badge className="border-cyan-300/25 bg-cyan-300/10 text-cyan-100">
                <LockKeyhole className="mr-1 h-3 w-3" /> STAKE CURATE · PGTCR
              </Badge>
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-white/55">
              A guided permissionless deployment. Stake Curate is the only list type enabled in this builder.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              className="border-white/15 bg-transparent text-white/65 hover:bg-white/5 hover:text-white"
              onClick={resetBuilder}
              disabled={Boolean(uploading) || deploying}
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
            <ConnectButton />
          </div>
        </div>

        <div className="mt-8 grid gap-2 sm:grid-cols-3">
          {STEP_LABELS.map((label, index) => {
            const number = index + 1;
            const active = number === step;
            const complete = number < step;
            return (
              <div
                key={label}
                className={`flex items-center gap-3 border px-4 py-3 ${
                  active
                    ? "border-cyan-300/35 bg-cyan-300/[0.07]"
                    : complete
                      ? "border-emerald-300/20 bg-emerald-300/[0.035]"
                      : "border-white/10 bg-white/[0.02]"
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs ${
                    active ? "bg-cyan-300 text-slate-950" : complete ? "bg-emerald-300/15 text-emerald-200" : "bg-white/5 text-white/35"
                  }`}
                >
                  {complete ? <Check className="h-3.5 w-3.5" /> : number}
                </span>
                <span className={`text-sm font-medium ${active ? "text-white" : "text-white/50"}`}>{label}</span>
              </div>
            );
          })}
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_17rem]">
          <section className="border border-white/10 bg-white/[0.02] p-5 sm:p-8">
            {step === 1 ? (
              <StepOne
                state={state}
                update={update}
                uploading={uploading}
                onUpload={handleUpload}
              />
            ) : null}
            {step === 2 ? (
              <StepTwo
                state={state}
                update={update}
                updateColumn={updateColumn}
                addColumn={addColumn}
                removeColumn={removeColumn}
              />
            ) : null}
            {step === 3 ? (
              <StepThree
                state={state}
                update={update}
                environment={environment}
                chainName={deployment.chainName}
                onEnvironmentChange={setEnvironment}
                walletReady={Boolean(isConnected && walletChainId === supportedChainId)}
              />
            ) : null}

            <div className="mt-10 flex flex-col-reverse gap-3 border-t border-white/10 pt-6 sm:flex-row sm:justify-between">
              <Button
                type="button"
                variant="ghost"
                className="text-white/60 hover:text-white"
                onClick={goBack}
                disabled={step === 1 || deploying}
              >
                <ArrowLeft /> Back
              </Button>
              {step < 3 ? (
                <Button type="button" className="bg-cyan-300 text-[#041014] hover:bg-cyan-200" onClick={goNext}>
                  Continue <ArrowRight />
                </Button>
              ) : (
                <Button
                  type="button"
                  className="bg-cyan-300 text-[#041014] hover:bg-cyan-200"
                  onClick={reviewDeployment}
                  disabled={deploying || !isConnected || walletChainId !== supportedChainId}
                >
                  {deploying ? <Loader2 className="animate-spin" /> : <Rocket />}
                  {deploying ? "Deploying…" : "Review deployment"}
                </Button>
              )}
            </div>
          </section>

          <aside className="space-y-4">
            <div className="border border-cyan-300/15 bg-cyan-300/[0.035] p-5">
              <ShieldCheck className="h-5 w-5 text-cyan-200" />
              <h2 className="mt-4 text-sm font-semibold">What this deploys</h2>
              <p className="mt-2 text-xs leading-5 text-white/50">
                A Permanent Generalized Token Curated Registry with a challenge period, stake-backed submissions, and Kleros arbitration.
              </p>
            </div>
            <div className="border border-white/10 p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/35">Saved locally</p>
              <p className="mt-2 text-xs leading-5 text-white/50">
                Your draft stays in this browser for {deployment.chainName}. Files and final metadata are uploaded to IPFS.
              </p>
            </div>
          </aside>
        </div>
      </main>

      <DeploymentReviewDialog
        open={deploymentReviewOpen}
        onOpenChange={setDeploymentReviewOpen}
        state={state}
        chainName={deployment.chainName}
        deploying={deploying}
        onConfirm={confirmDeployment}
      />
    </div>
  );
}

function StepOne({
  state,
  update,
  uploading,
  onUpload,
}: {
  state: PgtcrBuilderState;
  update: <K extends keyof PgtcrBuilderState>(key: K, value: PgtcrBuilderState[K]) => void;
  uploading: "logo" | "policy" | null;
  onUpload: (kind: "logo" | "policy", file?: File) => void;
}) {
  return (
    <div>
      <StepHeading number="01" title="Name the certificate" copy="Set the public identity and the policy every listed agent must satisfy." />
      <div className="mt-8 space-y-6">
        <Field
          label="List name"
          hint={`${state.tcrTitle.length}/40`}
          help="The public name shown in Curate, wallets, explorers, and interfaces that display this certificate."
        >
          <Input
            value={state.tcrTitle}
            maxLength={40}
            placeholder="Payment-ready agents"
            onChange={(event) => update("tcrTitle", event.target.value)}
            className="border-white/12 bg-black/20 text-white"
          />
        </Field>
        <Field
          label="Description"
          hint={`${state.tcrDescription.length}/255`}
          help="Explain who qualifies, what the certificate signals, and what users may safely infer from membership."
        >
          <textarea
            value={state.tcrDescription}
            maxLength={255}
            rows={4}
            placeholder="Which agents belong in this list, and what does the certificate mean?"
            onChange={(event) => update("tcrDescription", event.target.value)}
            className="w-full resize-none rounded-md border border-white/12 bg-black/20 px-3 py-2 text-sm text-white outline-none placeholder:text-white/25 focus:border-cyan-300/45 focus:ring-2 focus:ring-cyan-300/15"
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <UploadField
            icon={ImageIcon}
            label="Certificate logo"
            help="The public JPEG, PNG, or SVG used to identify this certificate. It is uploaded to IPFS."
            accept=".jpg,.jpeg,.png,.svg,image/jpeg,image/png,image/svg+xml"
            value={state.tcrLogo}
            busy={uploading === "logo"}
            onValueChange={(value) => update("tcrLogo", value)}
            onFile={(file) => onUpload("logo", file)}
          />
          <UploadField
            icon={FileText}
            label="Policy document"
            help="The acceptance policy challengers and Hidden Vote jurors will use when evaluating an entry."
            accept=".pdf,application/pdf"
            value={state.tcrPrimaryDocument}
            busy={uploading === "policy"}
            onValueChange={(value) => update("tcrPrimaryDocument", value)}
            onFile={(file) => onUpload("policy", file)}
          />
        </div>
      </div>
    </div>
  );
}

function StepTwo({
  state,
  update,
  updateColumn,
  addColumn,
  removeColumn,
}: {
  state: PgtcrBuilderState;
  update: <K extends keyof PgtcrBuilderState>(key: K, value: PgtcrBuilderState[K]) => void;
  updateColumn: (index: number, patch: Partial<PgtcrColumn>) => void;
  addColumn: () => void;
  removeColumn: (index: number) => void;
}) {
  return (
    <div>
      <StepHeading number="02" title="Define a list entry" copy="Choose the information an agent must submit and the token staked with each request." />
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <Field
          label="Item name"
          help="The singular noun used throughout the registry, for example agent, strategy, or operator."
        >
          <Input value={state.itemName} maxLength={20} onChange={(event) => update("itemName", event.target.value)} className="border-white/12 bg-black/20 text-white" />
        </Field>
        <Field
          label="Plural"
          help="The plural form used in list headings and instructions, for example agents or strategies."
        >
          <Input value={state.itemNamePlural} maxLength={20} onChange={(event) => update("itemNamePlural", event.target.value)} className="border-white/12 bg-black/20 text-white" />
        </Field>
      </div>

      <div className="mt-8 space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              Submission fields
              <HelpTip text="These fields define the data encoded in every list entry. Their order also controls how entries are displayed." />
            </h3>
            <p className="mt-1 text-xs text-white/45">At least one address or short-text field must uniquely identify each entry.</p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={addColumn} className="border-white/15 bg-white/[0.03]">
            <Plus /> Add field
          </Button>
        </div>
        {state.columns.map((column, index) => (
          <div key={index} className="border border-white/10 bg-black/15 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={`Field ${index + 1} label`}
                help="The public name submitters see for this piece of evidence or identity data."
              >
                <Input value={column.label} onChange={(event) => updateColumn(index, { label: event.target.value })} className="border-white/12 bg-black/20 text-white" />
              </Field>
              <Field
                label="Type"
                help="Controls how Curate validates, encodes, and displays the submitted value."
              >
                <select
                  value={column.type}
                  onChange={(event) => updateColumn(index, { type: event.target.value as PgtcrColumnType })}
                  className="flex h-9 w-full rounded-md border border-white/12 bg-[#080d13] px-3 text-sm text-white outline-none focus:border-cyan-300/45"
                >
                  {PGTCR_COLUMN_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field
              label="Help text"
              className="mt-4"
              help="Tell submitters exactly what to provide and how jurors should interpret it."
            >
              <Input value={column.description} onChange={(event) => updateColumn(index, { description: event.target.value })} className="border-white/12 bg-black/20 text-white" />
            </Field>
            {column.type === "file" ? (
              <Field
                label="Allowed file types"
                className="mt-4"
                help="Space-separated extensions accepted for this field, without dots."
              >
                <Input
                  value={column.allowedFileTypes || ""}
                  placeholder="pdf png json"
                  onChange={(event) => updateColumn(index, { allowedFileTypes: event.target.value })}
                  className="border-white/12 bg-black/20 text-white"
                />
              </Field>
            ) : null}
            <div className="mt-4 flex items-center justify-between">
              <div className={`inline-flex items-center gap-2 text-xs ${IDENTIFIER_TYPES.has(column.type) ? "text-white/65" : "text-white/25"}`}>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={column.isIdentifier}
                    disabled={!IDENTIFIER_TYPES.has(column.type)}
                    onChange={(event) => updateColumn(index, { isIdentifier: event.target.checked })}
                    className="accent-cyan-300"
                  />
                  <span className="border-b border-dotted border-current/45">Unique identifier</span>
                </label>
                <HelpTip text="Identifier fields are combined to prevent duplicate entries. Use stable values such as an agent address or canonical ID." />
              </div>
              <Button type="button" size="sm" variant="ghost" className="text-white/35 hover:text-red-200" onClick={() => removeColumn(index)}>
                <Trash2 /> Remove
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-5 border-t border-white/10 pt-8 sm:grid-cols-[1.4fr_0.6fr]">
        <Field
          label="ERC-20 stake token"
          hint="Selected network"
          help="The token submitters and challengers deposit. The builder verifies the contract before deployment. This token cannot be changed after the list is created."
        >
          <Input
            value={state.tokenAddress}
            placeholder="0x…"
            onChange={(event) => update("tokenAddress", event.target.value.trim())}
            className="border-white/12 bg-black/20 font-mono text-xs text-white"
          />
          <span className="flex gap-2 border border-amber-300/20 bg-amber-300/[0.045] px-3 py-2 text-xs leading-5 text-amber-100/75">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
            <span>
              <strong className="font-semibold text-amber-100">Permanent setting:</strong> the stake token cannot be updated after list creation. Verify the network and contract address carefully.
            </span>
          </span>
        </Field>
        <Field
          label="Minimum stake"
          help="The base token deposit required to request inclusion. It must be high enough to cover dispute incentives without blocking legitimate submissions."
        >
          <Input
            type="number"
            min="0"
            step="any"
            value={state.submissionMinDeposit}
            onChange={(event) => update("submissionMinDeposit", event.target.value)}
            className="border-white/12 bg-black/20 text-white"
          />
        </Field>
      </div>
    </div>
  );
}

function StepThree({
  state,
  update,
  environment,
  chainName,
  onEnvironmentChange,
  walletReady,
}: {
  state: PgtcrBuilderState;
  update: <K extends keyof PgtcrBuilderState>(key: K, value: PgtcrBuilderState[K]) => void;
  environment: "testnet" | "mainnet";
  chainName: string;
  onEnvironmentChange: (environment: "testnet" | "mainnet") => void;
  walletReady: boolean;
}) {
  const settings: Array<{ key: keyof PgtcrBuilderState; label: string; suffix: string; help: string }> = [
    {
      key: "submissionPeriodDuration",
      label: "Submission challenge period",
      suffix: "hours",
      help: "How long a new entry remains challengeable before it becomes accepted.",
    },
    {
      key: "reinclusionPeriodDuration",
      label: "Reinclusion period",
      suffix: "hours",
      help: "The delay before a removed entry can request inclusion again.",
    },
    {
      key: "withdrawingPeriodDuration",
      label: "Withdrawal period",
      suffix: "hours",
      help: "How long an accepted entry must wait after announcing a withdrawal.",
    },
    {
      key: "arbitrationParamsCooldown",
      label: "Arbitration settings cooldown",
      suffix: "hours",
      help: "The notice period before governor changes to arbitration settings take effect.",
    },
    {
      key: "challengeStakeMultiplier",
      label: "Challenge base deposit",
      suffix: "%",
      help: "The extra stake a challenger posts on top of the arbitration cost.",
    },
    {
      key: "sharedStakeMultiplier",
      label: "Shared appeal stake",
      suffix: "%",
      help: "Appeal stake when the prior round has no winner, such as a refusal to arbitrate.",
    },
    {
      key: "winnerStakeMultiplier",
      label: "Winner appeal stake",
      suffix: "%",
      help: "Appeal stake required from the side that won the previous round.",
    },
    {
      key: "loserStakeMultiplier",
      label: "Loser appeal stake",
      suffix: "%",
      help: "Appeal stake required from the side that lost the previous round.",
    },
  ];

  return (
    <div>
      <StepHeading number="03" title="Review and deploy" copy="Confirm the chain, ownership, policy, and economic settings before opening your wallet." />

      <div className="mt-8">
        <p className="flex items-center gap-2 text-sm font-semibold">
          Deployment network
          <HelpTip text="Sepolia is for testing. Ethereum mainnet creates a permanent production registry and uses real funds." />
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onEnvironmentChange("testnet")}
            className={`border p-4 text-left transition ${environment === "testnet" ? "border-cyan-300/40 bg-cyan-300/[0.07]" : "border-white/10 bg-black/10 hover:border-white/20"}`}
          >
            <span className="text-sm font-semibold">Sepolia testnet</span>
            <span className="mt-1 block text-xs text-white/45">Test the complete deployment first.</span>
          </button>
          <button
            type="button"
            onClick={() => onEnvironmentChange("mainnet")}
            className={`border p-4 text-left transition ${environment === "mainnet" ? "border-amber-300/40 bg-amber-300/[0.07]" : "border-white/10 bg-black/10 hover:border-white/20"}`}
          >
            <span className="text-sm font-semibold">Ethereum mainnet</span>
            <span className="mt-1 block text-xs text-amber-100/55">Real deployment and real funds.</span>
          </button>
        </div>
      </div>

      <div className="mt-7 grid gap-px bg-white/10 sm:grid-cols-2">
        <ReviewItem label="Registry type" value="Stake Curate (PGTCR)" />
        <ReviewItem label="Network" value={chainName} />
        <ReviewItem label="List" value={state.tcrTitle} />
        <ReviewItem label="Entries" value={`${state.itemNamePlural} · ${state.columns.length} field${state.columns.length === 1 ? "" : "s"}`} />
        <ReviewItem label="Minimum stake" value={`${state.submissionMinDeposit} token units`} />
        <ReviewItem label="Wallet" value={walletReady ? "Connected to correct network" : "Connect or switch network"} tone={walletReady ? "good" : "warning"} />
        <ReviewItem label="Court" value={`Curate Hidden Vote · ID ${HIDDEN_VOTE_COURT_ID}`} />
      </div>

      <div className="mt-7 grid gap-5 sm:grid-cols-2">
        <Field
          label="Governor address"
          hint="Registry administrator"
          help="The address allowed to update registry parameters after the configured cooldown. Use a multisig for production when possible."
        >
          <Input
            value={state.governorAddress}
            onChange={(event) => update("governorAddress", event.target.value.trim())}
            className="border-white/12 bg-black/20 font-mono text-xs text-white"
          />
        </Field>
        <Field
          label="Kleros arbitrator"
          help="The deployed Kleros arbitrator contract for the selected chain. This is fixed to the official address."
        >
          <Input value={state.arbitratorAddress} readOnly className="border-white/12 bg-white/[0.025] font-mono text-xs text-white/55" />
        </Field>
      </div>

      <div className="mt-7 grid gap-5 border border-violet-300/18 bg-violet-300/[0.035] p-5 sm:grid-cols-2">
        <Field
          label="Court"
          hint="Fixed"
          help="All disputes are routed to Curate Hidden Vote, court ID 19. The court is encoded as the first 32-byte word of arbitrator extra data."
        >
          <Input
            value={`Curate Hidden Vote (ID ${HIDDEN_VOTE_COURT_ID})`}
            readOnly
            className="border-violet-300/15 bg-black/20 text-violet-100/75"
          />
        </Field>
        <Field
          label="Initial jurors"
          hint="Odd · 1–33"
          help="The jurors drawn in the first dispute round. More jurors increase arbitration costs and required deposits. Curate recommends 3 for standard cases."
        >
          <Input
            type="number"
            min="1"
            max="33"
            step="2"
            value={state.numberOfJurors}
            onChange={(event) => update("numberOfJurors", event.target.value)}
            onBlur={(event) => update("numberOfJurors", String(normalizeJurorCount(event.target.value)))}
            className="border-violet-300/15 bg-black/20 text-white"
          />
        </Field>
        <div className="sm:col-span-2">
          <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-white/35">
            Encoded arbitrator extra data
            <HelpTip text="This read-only value is generated from court ID 19 and the selected odd juror count. It is passed directly to the Kleros arbitrator." />
          </p>
          <code className="mt-2 block break-all border border-white/8 bg-black/25 p-3 font-mono text-[10px] leading-5 text-white/45">
            {encodeKlerosExtraData(state.numberOfJurors)}
          </code>
        </div>
      </div>

      <details className="group mt-7 border border-white/10 bg-black/10">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-4 text-sm font-semibold">
          <span className="flex items-center gap-2">
            Advanced dispute settings
            <HelpTip text="These values control challenge timing and appeal incentives. Defaults match the standard Stake Curate permanent-list flow." />
          </span>
          <ChevronDown className="h-4 w-4 text-white/40 transition group-open:rotate-180" />
        </summary>
        <div className="grid gap-5 border-t border-white/10 p-4 sm:grid-cols-2">
          {settings.map((setting) => (
            <Field key={setting.key} label={setting.label} hint={setting.suffix} help={setting.help}>
              <Input
                type="number"
                min="0"
                value={String(state[setting.key])}
                onChange={(event) => update(setting.key, event.target.value as never)}
                className="border-white/12 bg-black/20 text-white"
              />
            </Field>
          ))}
        </div>
      </details>

      {environment === "mainnet" ? (
        <div className="mt-6 border border-amber-300/25 bg-amber-300/[0.06] p-4 text-sm leading-6 text-amber-100/80">
          Mainnet deployment is permanent and costs real ETH. Verify the token contract, governor, periods, and policy before confirming.
        </div>
      ) : null}
    </div>
  );
}

function StepHeading({ number, title, copy }: { number: string; title: string; copy: string }) {
  return (
    <div>
      <span className="font-mono text-xs tracking-[0.2em] text-cyan-200/65">{number}</span>
      <h2 className="mt-3 text-2xl font-semibold sm:text-3xl">{title}</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-white/50">{copy}</p>
    </div>
  );
}

function Field({
  label,
  hint,
  help,
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  help: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block space-y-2 ${className}`}>
      <span className="flex items-center justify-between gap-3 text-sm font-medium text-white/75">
        <span className="flex items-center gap-2">
          <span className="border-b border-dotted border-white/25">{label}</span>
          <HelpTip text={help} />
        </span>
        {hint ? <span className="text-[10px] font-normal text-white/30">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

function UploadField({
  icon: Icon,
  label,
  help,
  accept,
  value,
  busy,
  onValueChange,
  onFile,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  help: string;
  accept: string;
  value: string;
  busy: boolean;
  onValueChange: (value: string) => void;
  onFile: (file?: File) => void;
}) {
  return (
    <div className="border border-white/10 bg-black/15 p-4">
      <Icon className="h-5 w-5 text-cyan-200" />
      <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
        <span className="border-b border-dotted border-white/25">{label}</span>
        <HelpTip text={help} />
      </p>
      <label className="mt-4 flex h-9 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-white/[0.035] text-xs font-medium text-white/65 transition hover:border-cyan-300/30 hover:text-white">
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        {busy ? "Uploading…" : "Choose file"}
        <input type="file" accept={accept} className="sr-only" disabled={busy} onChange={(event) => onFile(event.target.files?.[0])} />
      </label>
      <div className="my-3 flex items-center gap-3 text-[10px] text-white/25 before:h-px before:flex-1 before:bg-white/10 after:h-px after:flex-1 after:bg-white/10">OR</div>
      <Input
        value={value}
        placeholder="/ipfs/…"
        onChange={(event) => onValueChange(event.target.value.trim())}
        className="border-white/12 bg-black/20 font-mono text-[11px] text-white"
      />
    </div>
  );
}

function HelpTip({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="button"
          aria-label="More information"
          className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full text-white/35 outline-none transition hover:text-cyan-200 focus-visible:text-cyan-200 focus-visible:ring-1 focus-visible:ring-cyan-300/60"
        >
          <CircleHelp className="h-3.5 w-3.5" />
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="border-white/12 bg-[#0a1017] text-white/80">
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

export function DeploymentReviewDialog({
  open,
  onOpenChange,
  state,
  chainName,
  deploying,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: PgtcrBuilderState;
  chainName: string;
  deploying: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[92dvh] max-w-2xl rounded-2xl border-white/12 bg-[#090e15] p-0 text-white"
        onEscapeKeyDown={(event) => {
          if (deploying) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (deploying) event.preventDefault();
        }}
      >
        <DialogHeader className="mb-0 border-b border-white/10 bg-gradient-to-br from-amber-300/[0.1] via-transparent to-transparent px-5 py-5 sm:px-6">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200">Final confirmation</p>
          <DialogTitle className="text-xl sm:text-2xl">Are you sure this list is ready?</DialogTitle>
          <DialogPrimitive.Description className="mt-2 max-w-xl text-sm leading-6 text-white/55">
            Review the public list and permanent settings before opening your wallet.
          </DialogPrimitive.Description>
        </DialogHeader>

        <div className="space-y-5 px-5 py-5 sm:px-6">
          <section className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.025]">
            <div className="border-b border-white/10 px-4 py-4">
              <Badge className="border-cyan-300/20 bg-cyan-300/[0.08] text-cyan-100">{chainName}</Badge>
              <h3 className="mt-3 text-xl font-semibold text-white">{state.tcrTitle}</h3>
              <p className="mt-2 text-sm leading-6 text-white/55">{state.tcrDescription}</p>
            </div>
            <dl className="grid gap-px bg-white/[0.08] sm:grid-cols-2">
              <DeploymentPreviewValue label="Entry schema" value={`${state.columns.length} field${state.columns.length === 1 ? "" : "s"} for ${state.itemNamePlural}`} />
              <DeploymentPreviewValue label="Minimum stake" value={state.submissionMinDeposit} />
              <DeploymentPreviewValue label="Stake token" value={state.tokenAddress} mono />
              <DeploymentPreviewValue label="Governor" value={state.governorAddress} mono />
              <DeploymentPreviewValue label="Court" value={`Curate Hidden Vote · ID ${HIDDEN_VOTE_COURT_ID}`} />
              <DeploymentPreviewValue label="Initial jurors" value={state.numberOfJurors} />
            </dl>
          </section>

          <div className="space-y-2">
            <div className="flex gap-3 rounded-xl border border-amber-300/25 bg-amber-300/[0.055] p-3.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" />
              <div>
                <p className="text-sm font-semibold text-amber-100">The stake token is permanent</p>
                <p className="mt-1 text-xs leading-5 text-amber-50/60">
                  It cannot be replaced after deployment. Confirm the token contract and selected network now.
                </p>
              </div>
            </div>
            <div className="flex gap-3 rounded-xl border border-violet-300/20 bg-violet-300/[0.045] p-3.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-200" />
              <div>
                <p className="text-sm font-semibold text-violet-100">The governor controls future changes</p>
                <p className="mt-1 text-xs leading-5 text-violet-50/60">
                  Only the selected governor address can update mutable registry settings.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="sticky bottom-0 border-t border-white/10 bg-[#090e15]/95 px-5 py-4 backdrop-blur sm:px-6">
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="border-white/15 bg-transparent text-white/70 hover:bg-white/5 hover:text-white"
              onClick={() => onOpenChange(false)}
              disabled={deploying}
            >
              Go back and edit
            </Button>
            <Button
              type="button"
              className="bg-cyan-300 text-[#041014] hover:bg-cyan-200 sm:min-w-44"
              onClick={onConfirm}
              disabled={deploying}
            >
              {deploying ? <Loader2 className="animate-spin" /> : <Rocket />}
              {deploying ? "Deploying…" : "Yes, deploy this list"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeploymentPreviewValue({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0 bg-[#070b10] px-4 py-3">
      <dt className="text-[10px] uppercase tracking-[0.12em] text-white/30">{label}</dt>
      <dd className={`mt-1 break-all text-sm text-white/75 ${mono ? "font-mono text-[11px]" : ""}`}>
        {value || "Not set"}
      </dd>
    </div>
  );
}

function ReviewItem({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "good" | "warning";
}) {
  return (
    <div className="bg-[#070b10] p-4">
      <p className="text-[10px] uppercase tracking-[0.14em] text-white/30">{label}</p>
      <p className={`mt-2 text-sm ${tone === "good" ? "text-emerald-200" : tone === "warning" ? "text-amber-200" : "text-white/75"}`}>
        {value || "Not set"}
      </p>
    </div>
  );
}
