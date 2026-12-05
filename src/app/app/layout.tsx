import type { Metadata } from "next";
import { WalletProviders } from "@/components/terminal/wallet-providers";

export const metadata: Metadata = {
  title: "Trade",
  description: "Open basket margin positions on two tokens and watch each leg’s liquidation price move live.",
};

export default function TradeLayout({ children }: LayoutProps<"/app">) {
  return <WalletProviders>{children}</WalletProviders>;
}
