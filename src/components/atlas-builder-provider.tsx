"use client";

import * as React from "react";
import { createSiweMessage } from "viem/siwe";
import { useAccount, useChainId, useSignMessage } from "wagmi";

const ATLAS_URI = process.env.NEXT_PUBLIC_ATLAS_URI?.trim() || "https://atlas.production.kleros.link";
const ATLAS_PRODUCT = "Curate";
const TOKEN_STORAGE_KEY = "agent-reputation.atlas-auth-token";

export const ATLAS_ROLES = {
  logo: "logo",
  policy: "policy",
  curateItemFile: "curate-item-file",
} as const;

export type AtlasRole = (typeof ATLAS_ROLES)[keyof typeof ATLAS_ROLES];

const ATLAS_ROLE_NAMES: Record<AtlasRole, string> = {
  [ATLAS_ROLES.logo]: "Logo",
  [ATLAS_ROLES.policy]: "Policy",
  [ATLAS_ROLES.curateItemFile]: "CurateItemFile",
};

type AtlasContextValue = {
  isVerified: boolean;
  isSigningIn: boolean;
  isUploadingFile: boolean;
  authoriseUser: () => Promise<void>;
  uploadFile: (file: File, role: AtlasRole) => Promise<string | null>;
};

type AtlasRoleRestriction = {
  name: string;
  restriction: {
    maxSize: number;
    allowedMimeTypes: string[];
  };
};

const AtlasContext = React.createContext<AtlasContextValue | null>(null);

async function atlasGraphql<T>(
  query: string,
  variables: Record<string, unknown>,
  authToken?: string
): Promise<T> {
  const response = await fetch(`${ATLAS_URI}/graphql`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const payload = (await response.json().catch(() => null)) as
    | { data?: T; errors?: Array<{ message?: string }> }
    | null;
  const message = payload?.errors?.[0]?.message;
  if (!response.ok || !payload?.data || message) {
    throw new Error(message || `Atlas request failed (${response.status}).`);
  }
  return payload.data;
}

function readJwtClaims(token: string): { sub?: string; exp?: number } | null {
  try {
    const encoded = token.split(".")[1];
    if (!encoded) return null;
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const bytes = Uint8Array.from(window.atob(padded), (character) => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as { sub?: string; exp?: number };
  } catch {
    return null;
  }
}

function tokenMatchesWallet(token: string | null, address?: string): boolean {
  if (!token || !address) return false;
  const claims = readJwtClaims(token);
  if (!claims?.sub || claims.sub.toLowerCase() !== address.toLowerCase()) return false;
  return !claims.exp || claims.exp > Date.now() / 1000;
}

export default function AtlasBuilderProvider({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { address } = useAccount();
  const chainId = useChainId();
  const { signMessageAsync } = useSignMessage();
  const [authToken, setAuthToken] = React.useState<string | null>(() =>
    typeof window === "undefined" ? null : window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [isSigningIn, setIsSigningIn] = React.useState(false);
  const [isUploadingFile, setIsUploadingFile] = React.useState(false);
  const isVerified = tokenMatchesWallet(authToken, address);

  React.useEffect(() => {
    if (!authToken) return;
    if (!tokenMatchesWallet(authToken, address)) {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      setAuthToken(null);
      return;
    }
    const expiration = readJwtClaims(authToken)?.exp;
    if (!expiration) return;
    const timeout = window.setTimeout(() => {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      setAuthToken(null);
    }, Math.max(0, expiration * 1000 - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [address, authToken]);

  const authoriseUser = React.useCallback(async () => {
    if (!address) throw new Error("Connect a wallet before signing in.");
    setIsSigningIn(true);
    try {
      const nonceResult = await atlasGraphql<{ nonce: string }>(
        `mutation GetNonce($address: Address!) {
          nonce(address: $address)
        }`,
        { address }
      );
      const message = createSiweMessage({
        domain: window.location.host,
        address,
        statement: "Sign In to Kleros with Ethereum.",
        uri: window.location.origin,
        version: "1",
        chainId,
        nonce: nonceResult.nonce,
        expirationTime: new Date(Date.now() + 10 * 60 * 1000),
      });
      const signature = await signMessageAsync({ message });
      const loginResult = await atlasGraphql<{ login: { accessToken: string } }>(
        `mutation Login($message: String!, $signature: String!) {
          login(message: $message, signature: $signature)
        }`,
        { message, signature }
      );
      const token = loginResult.login.accessToken;
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      setAuthToken(token);
    } finally {
      setIsSigningIn(false);
    }
  }, [address, chainId, signMessageAsync]);

  const uploadFile = React.useCallback(
    async (file: File, role: AtlasRole): Promise<string | null> => {
      if (!authToken || !tokenMatchesWallet(authToken, address)) return null;
      setIsUploadingFile(true);
      try {
        const atlasFile =
          role === ATLAS_ROLES.logo && file.type === "image/svg+xml"
            ? new File([file], file.name, { type: "image/svg" })
            : file;
        const rolesResult = await atlasGraphql<{ roles: AtlasRoleRestriction[] }>(
          `query Roles($product: Products!) {
            roles(product: $product) {
              name
              restriction {
                maxSize
                allowedMimeTypes
              }
            }
          }`,
          { product: ATLAS_PRODUCT },
          authToken
        );
        const roleRestriction = rolesResult.roles.find(
          (entry) => entry.name === ATLAS_ROLE_NAMES[role]
        );
        if (!roleRestriction) throw new Error(`Atlas does not support the ${role} upload role.`);
        const mimeAllowed = roleRestriction.restriction.allowedMimeTypes.some((allowed) =>
          allowed.endsWith("/*")
            ? atlasFile.type.startsWith(allowed.slice(0, -1))
            : atlasFile.type === allowed
        );
        if (!mimeAllowed) {
          throw new Error(
            `Atlas does not accept ${atlasFile.type || "this file type"} for ${role}.`
          );
        }
        if (atlasFile.size > roleRestriction.restriction.maxSize) {
          const maxMegabytes = roleRestriction.restriction.maxSize / (1024 * 1024);
          throw new Error(`File is too large. Atlas allows up to ${maxMegabytes.toFixed(2)} MB for ${role}.`);
        }

        const body = new FormData();
        body.append("file", atlasFile, atlasFile.name);
        body.append("name", atlasFile.name);
        body.append("product", ATLAS_PRODUCT);
        body.append("role", role);
        const response = await fetch(`${ATLAS_URI}/ipfs/file`, {
          method: "POST",
          headers: { authorization: `Bearer ${authToken}` },
          body,
        });
        if (!response.ok) {
          if (response.status === 401) {
            window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
            setAuthToken(null);
          }
          const error = (await response.json().catch(() => null)) as { message?: string } | null;
          throw new Error(error?.message || `Atlas upload failed (${response.status}).`);
        }
        const cid = (await response.text()).trim();
        if (!cid) throw new Error("Atlas returned an empty IPFS identifier.");
        return cid.startsWith("/ipfs/") ? cid : `/ipfs/${cid}`;
      } finally {
        setIsUploadingFile(false);
      }
    },
    [address, authToken]
  );

  const value = React.useMemo(
    () => ({
      isVerified,
      isSigningIn,
      isUploadingFile,
      authoriseUser,
      uploadFile,
    }),
    [authoriseUser, isSigningIn, isUploadingFile, isVerified, uploadFile]
  );

  return <AtlasContext.Provider value={value}>{children}</AtlasContext.Provider>;
}

export function useAtlasBuilder(): AtlasContextValue {
  const value = React.useContext(AtlasContext);
  if (!value) throw new Error("useAtlasBuilder must be used inside AtlasBuilderProvider");
  return value;
}
