import type { ReactNode } from "react";
import { toast } from "@/components/rareui/toast";
import { ChainError } from "@/lib/chain/client";
import { explorerTx } from "@/lib/chain/deployment";

export const viewTx = (signature: string) => ({
  label: "View tx",
  onClick: () => window.open(explorerTx(signature), "_blank", "noopener,noreferrer"),
});

export type ToastCopy<T> = {
  loading: string;
  pending?: string;
  success: (result: T) => { title: string; description?: ReactNode };
  error: string;
};

export async function runWithToast<T extends { signature?: string }>(
  task: () => Promise<T>,
  copy: ToastCopy<T>,
): Promise<T | null> {
  const id = toast.loading(copy.loading, { description: copy.pending });
  try {
    const result = await task();
    const message = copy.success(result);
    toast.success(message.title, {
      id,
      duration: 6000,
      description: message.description,
      action: result.signature ? viewTx(result.signature) : undefined,
    });
    return result;
  } catch (error) {
    toast.error(copy.error, {
      id,
      duration: 9000,
      description: error instanceof Error ? error.message : String(error),
      action: error instanceof ChainError && error.signature ? viewTx(error.signature) : undefined,
    });
    return null;
  }
}
