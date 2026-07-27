import * as React from "react";

export function AgentReputationLogo({
  className = "",
  textClassName = "text-lg",
}: {
  className?: string;
  textClassName?: string;
}) {
  return (
    <span
      className={`inline-flex items-baseline gap-[0.18em] whitespace-nowrap leading-none tracking-[-0.045em] ${className}`}
      style={{ fontFamily: "var(--font-agent-reputation)" }}
    >
      <span aria-hidden="true" className={`font-medium text-[#f8fafc] ${textClassName}`}>
        Agent
      </span>
      <span
        aria-hidden="true"
        className={`bg-gradient-to-br from-[#8be7ff] via-[#55d6ff] to-[#4db8ff] bg-clip-text font-semibold text-transparent drop-shadow-[0_0_12px_rgba(85,214,255,0.16)] ${textClassName}`}
      >
        Reputation
      </span>
      <span className="sr-only">Agent Reputation</span>
    </span>
  );
}
