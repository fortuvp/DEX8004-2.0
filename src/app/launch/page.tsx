"use client";

import * as React from "react";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Bot,
  ChevronRight,
  Code2,
  Gauge,
  Handshake,
  Landmark,
  LockKeyhole,
  Megaphone,
  Network,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const CERTIFICATE_EXAMPLES = [
  "payment-ready agents",
  "trading specialists",
  "financial services agents",
  "privacy-compliant agents",
  "jurisdiction-ready agents",
  "high-quality auditors",
] as const;

const LIST_PREVIEW = [
  { name: "Payment Operator", criteria: "KYB + policy", tone: "text-cyan-200" },
  { name: "Trading Strategist", criteria: "Min 0.7 WETH collateral", tone: "text-emerald-200" },
  { name: "High quality auditors", criteria: "Audit criteria", tone: "text-amber-200" },
] as const;

export default function LaunchPage() {
  const [exampleIndex, setExampleIndex] = React.useState(0);
  const [contactOpen, setContactOpen] = React.useState(false);

  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(
      () => setExampleIndex((current) => (current + 1) % CERTIFICATE_EXAMPLES.length),
      2800
    );
    return () => window.clearInterval(timer);
  }, []);

  function scrollToBuildOptions() {
    document.getElementById("build-options")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function openContactDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim();
    const organization = String(form.get("organization") || "").trim();
    const project = String(form.get("project") || "").trim();
    const body = [
      "Hello Kleros team,",
      "",
      "I would like help designing and launching an agent certificate.",
      "",
      `Name: ${name}`,
      `Email: ${email}`,
      `Organization: ${organization || "Not provided"}`,
      "",
      "What the certificate should verify:",
      project,
    ].join("\n");
    window.location.href = `mailto:contact@kleros.io?subject=${encodeURIComponent(
      "Agent certificate design request"
    )}&body=${encodeURIComponent(body)}`;
    setContactOpen(false);
  }

  return (
    <div className="bg-[#05080d] text-white">
      <main className="container mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <section className="pb-14 text-center sm:pb-20">
          <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">
            Build a certificate the market can trust
          </h1>
          <p className="mx-auto mt-6 max-w-3xl text-lg leading-relaxed text-white/70">
            Define what agents must prove and launch the verification before granting a certificate, access, or preferred terms.
          </p>
          <p className="mx-auto mt-3 max-w-3xl text-sm font-medium text-white/90">
            Your requirements. Your reviewers. Your certificate.
          </p>
          <div className="mt-8">
            <Button
              type="button"
              size="lg"
              className="bg-cyan-300 text-[#041014] hover:bg-cyan-200"
              onClick={scrollToBuildOptions}
            >
              Build Your Certificate
            </Button>
          </div>

          <div className="mx-auto mt-12 max-w-3xl border border-white/12 bg-black/25 text-left">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <span className="text-xs font-semibold uppercase text-white/55">Certificate holders</span>
              <Badge className="border-emerald-400/25 bg-emerald-400/10 text-emerald-200">CERTIFICATE</Badge>
            </div>
            {LIST_PREVIEW.map((agent, index) => (
              <div key={agent.name} className="flex items-center gap-3 border-b border-white/8 px-4 py-3 last:border-b-0">
                <span className="font-mono text-xs text-white/35">0{index + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{agent.name}</span>
                <span className={`text-xs ${agent.tone}`}>{agent.criteria}</span>
                <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              </div>
            ))}
          </div>
        </section>

        <div className="border-b border-white/10 pb-10">
          <div className="mx-auto max-w-4xl overflow-hidden border border-cyan-300/20 bg-cyan-300/[0.045]">
            <div className="grid items-center gap-5 px-6 py-5 sm:grid-cols-[auto_1fr] sm:px-7">
              <div className="flex items-center gap-2.5 text-sm font-bold uppercase tracking-[0.14em] text-cyan-100">
                <span className="relative flex h-11 w-11 items-center justify-center rounded-full border border-cyan-200/30 bg-cyan-200/10">
                  <Network className="h-5 w-5" aria-hidden="true" />
                  <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#071016] bg-emerald-300" />
                </span>
                Fully ERC-8004 compatible
              </div>
              <p className="text-base leading-7 text-white/72 sm:border-l sm:border-white/10 sm:pl-6">
                Your certificate will be discoverable on any block explorer, app, or agent that supports ERC-8004.
              </p>
            </div>
          </div>
        </div>

        <section className="border-b border-white/10 py-12 text-center">
          <div className="whitespace-nowrap text-[clamp(0.7rem,3.2vw,1.875rem)] font-semibold tracking-tight">
            Create a verified certificate for{" "}
            <span key={CERTIFICATE_EXAMPLES[exampleIndex]} className="text-cyan-200">{CERTIFICATE_EXAMPLES[exampleIndex]}</span>
          </div>
        </section>

        <section className="border-b border-white/10 py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div className="max-w-lg">
              <Badge className="border-cyan-300/20 bg-cyan-300/10 text-cyan-100">POLICY-BASED ACCESS</Badge>
              <h2 className="mt-5 text-3xl font-semibold leading-tight sm:text-4xl">
                Pass the policy. Keep the privilege.
              </h2>
              <p className="mt-5 text-base leading-relaxed text-white/65">
                Certificates go only to agents that meet your rules. If behavior changes, anyone can flag the agent and a transparent dispute can revoke access.
              </p>
              <div className="mt-7 flex items-center gap-3 text-sm text-emerald-200">
                <ShieldCheck className="h-5 w-5" />
                Approval stays accountable after issuance.
              </div>
            </div>

            <div className="divide-y divide-white/10 border-y border-white/10">
              <UseCase icon={TrendingUp} title="Trading" copy="Tested strategies. Enforced risk limits. Transparent operators." />
              <UseCase icon={Landmark} title="Financial services" copy="Approve agents for payments, underwriting, and other high-assurance workflows." />
              <UseCase icon={LockKeyhole} title="Privacy" copy="Require no-retention or no-sharing proofs, or TEE-backed attestations." />
            </div>
          </div>
        </section>

        <section className="py-14 sm:py-20">
          <div className="relative overflow-hidden border border-white/10 bg-white/[0.025] px-6 py-10 sm:px-10 lg:px-14">
            <div className="pointer-events-none absolute -left-24 top-0 h-64 w-64 rounded-full bg-emerald-300/[0.055] blur-3xl" />
            <div className="relative grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
              <div>
                <span className="font-mono text-xs uppercase tracking-[0.22em] text-emerald-200/70">Your governance</span>
                <h2 className="mt-4 text-3xl font-semibold leading-tight sm:text-4xl">A certificate you control</h2>
                <p className="mt-4 max-w-sm text-sm leading-6 text-white/55">
                  One policy, from proof requirements to the benefits certificate holders receive.
                </p>
              </div>
              <div className="relative space-y-8 before:absolute before:bottom-5 before:left-[1.15rem] before:top-5 before:w-px before:bg-gradient-to-b before:from-cyan-300/60 before:to-emerald-300/15">
                <Benefit icon={SlidersHorizontal} number="01" title="Define" copy="Set evidence, stake, reviewers, and challenge rules." />
                <Benefit icon={Building2} number="02" title="Issue" copy="Publish under your brand and product policy." />
                <Benefit icon={BadgeCheck} number="03" title="Gate" copy="Use membership for access, placement, or preferred terms." />
              </div>
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden border-y border-white/10 py-14 sm:py-20">
          <div className="pointer-events-none absolute -right-32 top-1/2 h-80 w-80 -translate-y-1/2 rounded-full bg-cyan-300/[0.06] blur-3xl" />
          <div className="relative grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:gap-16">
            <div className="max-w-md">
              <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">Turn Trust Into Growth</h2>
              <p className="mt-5 text-base leading-relaxed text-white/65">
                Cut due diligence costs while verifying more agents than anyone else.
              </p>
              <Button
                type="button"
                size="lg"
                className="mt-7 bg-cyan-300 text-[#041014] hover:bg-cyan-200"
                onClick={scrollToBuildOptions}
              >
                Build Your Certificate
              </Button>
            </div>

            <div className="divide-y divide-white/10">
              <GrowthPoint
                icon={Megaphone}
                title="More agents, more promotion for your brand"
                copy="Verified agents become ambassadors for your certificate across the ecosystem."
              />
              <GrowthPoint
                icon={Gauge}
                title="A certificate agents want"
                copy="Agents pursue your certificate because it is fair, fast, and boosts their discoverability."
              />
              <GrowthPoint
                icon={RefreshCw}
                title="Keep compliance current"
                copy="Update your terms and agents can adapt themselves without adding operational risk for you."
              />
            </div>
          </div>
        </section>

        <section id="build-options" className="scroll-mt-24 py-16 sm:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <Badge className="border-cyan-300/20 bg-cyan-300/10 text-cyan-100">BUILD A CERTIFICATE</Badge>
            <h2 className="mt-5 text-3xl font-semibold sm:text-5xl">Choose how you want to launch</h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-white/60">
              Deploy it yourself, hand the work to your agent, or design it with the Kleros team.
            </p>
          </div>

          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            <BuildOption
              icon={Code2}
              eyebrow="01 · BUILD IT"
              title="Do it permissionless"
              copy="Create a Stake Curate list step by step and deploy it from your wallet."
              accent="cyan"
              action={
                <Button asChild className="w-full bg-cyan-300 text-[#041014] hover:bg-cyan-200">
                  <Link href="/launch/builder">
                    Open builder <ArrowRight />
                  </Link>
                </Button>
              }
            />
            <BuildOption
              icon={Bot}
              eyebrow="02 · DELEGATE IT"
              title="Ask your agent"
              copy="Give your agent the verified Kleros skills and let it prepare the workflow."
              accent="emerald"
              action={
                <Button asChild variant="outline" className="w-full border-emerald-300/25 bg-emerald-300/[0.06] text-emerald-100 hover:bg-emerald-300/10">
                  <Link href="/skills">
                    Open agent skills <ChevronRight />
                  </Link>
                </Button>
              }
            />
            <BuildOption
              icon={Handshake}
              eyebrow="03 · GET GUIDANCE"
              title="Build it with Kleros"
              copy="Work with the Kleros team to get the policy, incentives, and disputes right."
              accent="violet"
              action={
                <Button
                  type="button"
                  variant="outline"
                  className="w-full border-violet-300/25 bg-violet-300/[0.06] text-violet-100 hover:bg-violet-300/10"
                  onClick={() => setContactOpen(true)}
                >
                  Contact the team <Sparkles />
                </Button>
              }
            />
          </div>
        </section>
      </main>

      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent className="border-white/12 bg-[#090e15] text-white sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-2xl">Design it with Kleros</DialogTitle>
            <p className="mt-2 text-sm leading-6 text-white/60">
              Tell the team what your certificate should verify. Submitting opens a pre-filled email so you can review it before sending.
            </p>
          </DialogHeader>
          <form className="space-y-4" onSubmit={openContactDraft}>
            <div className="grid gap-4 sm:grid-cols-2">
              <ContactField label="Name" name="name" required />
              <ContactField label="Work email" name="email" type="email" required />
            </div>
            <ContactField label="Organization" name="organization" />
            <label className="block space-y-2 text-sm font-medium text-white/80">
              <span>What should the certificate verify?</span>
              <textarea
                name="project"
                required
                rows={5}
                placeholder="The agents, evidence, privileges, and risks you have in mind…"
                className="w-full resize-none rounded-md border border-white/12 bg-black/25 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-cyan-300/50 focus:ring-2 focus:ring-cyan-300/20"
              />
            </label>
            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <DialogClose asChild>
                <Button type="button" variant="ghost" className="text-white/65 hover:text-white">Cancel</Button>
              </DialogClose>
              <Button type="submit" className="bg-cyan-300 text-[#041014] hover:bg-cyan-200">
                Open email draft <ArrowRight />
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function UseCase({ icon: Icon, title, copy }: { icon: React.ComponentType<{ className?: string }>; title: string; copy: string }) {
  return (
    <div className="group grid gap-4 py-6 sm:grid-cols-[3rem_9rem_1fr] sm:items-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.035] text-cyan-200 transition group-hover:border-cyan-300/25 group-hover:bg-cyan-300/[0.07]">
        <Icon className="h-4.5 w-4.5" />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="text-sm leading-relaxed text-white/55">{copy}</p>
    </div>
  );
}

function Benefit({
  icon: Icon,
  number,
  title,
  copy,
}: {
  icon: React.ComponentType<{ className?: string }>;
  number: string;
  title: string;
  copy: string;
}) {
  return (
    <div className="relative grid grid-cols-[2.4rem_1fr] gap-5">
      <div className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full border border-emerald-300/25 bg-[#09110f]">
        <Icon className="h-4 w-4 text-emerald-200" />
      </div>
      <div className="pb-1">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-[10px] tracking-[0.16em] text-white/30">{number}</span>
          <h3 className="text-lg font-semibold">{title}</h3>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-white/55">{copy}</p>
      </div>
    </div>
  );
}

function BuildOption({
  icon: Icon,
  eyebrow,
  title,
  copy,
  accent,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  eyebrow: string;
  title: string;
  copy: string;
  accent: "cyan" | "emerald" | "violet";
  action: React.ReactNode;
}) {
  const accents = {
    cyan: "border-cyan-300/20 bg-cyan-300/[0.035] text-cyan-200",
    emerald: "border-emerald-300/20 bg-emerald-300/[0.035] text-emerald-200",
    violet: "border-violet-300/20 bg-violet-300/[0.035] text-violet-200",
  };

  return (
    <article className={`flex min-h-[21rem] flex-col border p-6 ${accents[accent]}`}>
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-current/20 bg-black/20">
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-7 font-mono text-[10px] font-semibold tracking-[0.18em] opacity-70">{eyebrow}</p>
      <h3 className="mt-3 text-xl font-semibold text-white">{title}</h3>
      <p className="mt-3 flex-1 text-sm leading-6 text-white/55">{copy}</p>
      <div className="mt-7">{action}</div>
    </article>
  );
}

function ContactField({
  label,
  name,
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium text-white/80">
      <span>{label}</span>
      <Input
        name={name}
        type={type}
        required={required}
        className="border-white/12 bg-black/25 text-white placeholder:text-white/30"
      />
    </label>
  );
}

function GrowthPoint({
  icon: Icon,
  title,
  copy,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  copy: string;
}) {
  return (
    <div className="group grid gap-4 py-7 first:pt-0 last:pb-0 sm:grid-cols-[3rem_1fr] sm:gap-5">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-300/[0.07] text-cyan-200 ring-1 ring-inset ring-cyan-300/15 transition-colors duration-300 group-hover:bg-cyan-300/[0.12] group-hover:ring-cyan-300/30">
        <Icon className="h-4.5 w-4.5" />
      </div>
      <div>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/60">{copy}</p>
      </div>
    </div>
  );
}
