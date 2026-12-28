import { useEffect, useMemo, useState } from "react";
import type { Snapshot } from "./cache";
import { archivePage } from "./archive";
import { missing, prepareDays } from "./history";
import { intervals, isCurrent, type Candle, type Period } from "./kraken";

const empty: Candle[] = [];

// Ogni istanza appartiene a un solo timeframe. Il feed caldo conserva
// gli oggetti delle barre immutate quando sostituisce l'ultima via WS.
function dailySeries(archive: Candle[], monthly: boolean) {
  let prefix: Candle[] | undefined;
  let time: number | undefined;
  let finish: ReturnType<typeof prepareDays> | undefined;
  return (snapshot?: Snapshot) => {
    const bars = snapshot?.bars ?? empty;
    const last = bars.at(-1);
    const partial =
      last && snapshot && isCurrent(last, "1D", snapshot.received / 1000);
    const open =
      partial && last.time > (archive.at(-1)?.time ?? 0) ? last : undefined;
    const length = bars.length - (partial ? 1 : 0);
    if (
      !finish ||
      time !== open?.time ||
      prefix?.length !== length ||
      prefix.some((bar, i) => bar !== bars[i])
    ) {
      prefix = bars.slice(0, length);
      time = open?.time;
      finish = prepareDays(archive, prefix, time, monthly);
    }
    return finish(open);
  };
}

export function useHistory(period: Period, snapshot?: Snapshot) {
  const daily = period === "1D" || period === "1M";
  const [archive, setArchive] = useState<Candle[]>(empty);
  const [before, setBefore] = useState<string>();
  const [more, setMore] = useState<string>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!daily) return;
    let active = true;
    setBusy(true);
    void archivePage(before)
      .then((page) => {
        if (!active) return;
        setArchive((old) => page.bars.concat(old));
        setMore(page.before);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [daily, before]);
  const render = useMemo(
    () => dailySeries(archive, period === "1M"),
    [archive, period],
  );
  const series = useMemo(() => {
    if (daily) return render(snapshot);
    const bars = snapshot?.bars ?? empty;
    return { bars, skipped: 0, gaps: missing(bars, intervals[period] * 60) };
  }, [daily, period, render, snapshot]);
  return {
    ...series,
    archive: archive.length > 0,
    busy,
    error,
    more: more && !error ? () => setBefore(more) : undefined,
  };
}
