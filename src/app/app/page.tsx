import { Terminal } from "@/components/terminal/terminal";

export default function TradePage() {
  return <Terminal pyth={Boolean(process.env.PYTH_API_KEY)} />;
}
