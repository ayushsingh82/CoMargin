"use client";

import { useRehydrateStores } from "@/lib/trade/hydration";
import { ChainSync } from "./chain-sync";
import { TerminalHeader } from "./header";
import { Keeper } from "./keeper";
import { MainView } from "./main-view";
import { MarketBar } from "./market-bar";
import { MarketFeed } from "./market-feed";
import { OrderPanel } from "./order-panel";
import { Positions } from "./positions";
import { WalletModal } from "./wallet";

export function Terminal({ pyth }: { pyth: boolean }) {
  useRehydrateStores();

  return (
    <div className="flex min-h-dvh flex-col gap-px bg-gutter lg:h-dvh lg:overflow-hidden">
      <MarketFeed pyth={pyth} />
      <ChainSync />
      <Keeper />
      <TerminalHeader />
      <MarketBar />
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-px lg:grid-cols-[minmax(0,1fr)_352px]">
        <div className="contents lg:grid lg:min-h-0 lg:min-w-0 lg:grid-cols-[minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_minmax(200px,34%)] lg:gap-px">
          <MainView className="order-1 h-[620px] lg:order-none lg:h-auto" />
          <Positions className="order-3 min-h-72 lg:order-none lg:min-h-0" />
        </div>
        <OrderPanel className="order-2 lg:order-none" />
      </div>
      <WalletModal />
    </div>
  );
}
