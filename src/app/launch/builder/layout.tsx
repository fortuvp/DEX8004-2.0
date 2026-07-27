"use client";

import AtlasBuilderProvider from "@/components/atlas-builder-provider";

export default function StakeCurateBuilderLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AtlasBuilderProvider>{children}</AtlasBuilderProvider>;
}
