"use client";

import type { Adapter, WalletError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { useCallback, type ReactNode } from "react";
import { toast } from "@/components/rareui/toast";
import { RPC_URL } from "@/lib/chain/deployment";

const WALLETS: Adapter[] = [];
const HANDLED = new Set(["WalletNotReadyError", "WalletSendTransactionError", "WalletSignTransactionError"]);

export function WalletProviders({ children }: { children: ReactNode }) {
  const onError = useCallback((error: WalletError) => {
    if (HANDLED.has(error.name)) return;
    toast.error("Wallet error", { description: error.message || error.name });
  }, []);

  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={WALLETS} autoConnect onError={onError}>
        {children}
      </WalletProvider>
    </ConnectionProvider>
  );
}
