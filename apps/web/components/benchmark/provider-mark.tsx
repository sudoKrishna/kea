import Image from "next/image";
import type { BenchmarkProvider } from "../../lib/benchmark";

export function ProviderMark({
  provider,
  size = 18,
}: {
  provider: BenchmarkProvider;
  size?: number;
}) {
  return (
    <Image
      src={`/provider-marks/${provider}.svg`}
      alt=""
      width={size}
      height={size}
      unoptimized
      className="shrink-0 object-contain dark:invert"
    />
  );
}
