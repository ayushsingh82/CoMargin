"use client";

import type { Adapter, WalletError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { useCallback, type ReactNode } from "react";
import { toast } from "@/components/rareui/toast";

const WALLETS: Adapter[] = [];
const ENDPOINT = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

export function WalletProviders({ children }: { children: ReactNode }) {
  const onError = useCallback((error: WalletError) => {
    if (error.name === "WalletNotReadyError") return;
    toast.error("Wallet error", { description: error.message || error.name });
  }, []);

  return (
    <ConnectionProvider endpoint={ENDPOINT}>
      <WalletProvider wallets={WALLETS} autoConnect onError={onError}>
        {children}
      </WalletProvider>
    </ConnectionProvider>
  );
}
