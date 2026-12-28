import { z } from "zod";
import { exchangeDay } from "../market/exchange";
import { intervals, periods } from "../market/kraken";
import { names, validDrawing, validStyle, type Tool } from "../drawing/model";
import { initial, validate } from "../ledger/model";

export const maxBytes = 10 * 1024 * 1024;
const utc = z.iso
  .datetime({ precision: 3 })
  .refine(
    (value) =>
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString() === value,
  );
const currency = z.enum(["USD", "EUR"]);
const instrumentId = z.union([z.uuid(), z.literal(["btc-USD", "btc-EUR"])]);
const instrument = z.strictObject({
  id: instrumentId,
  kind: z.enum(["BTC", "ETP"]),
  displayName: z.string(),
  ticker: z.string().optional(),
  currency,
  quantityPrecision: z.literal(8),
  pricePrecision: z.literal(8),
});
const common = {
  id: z.uuid(),
  instrumentId,
  stableSequence: z
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER - 1),
  occurredAtUtc: utc,
  createdAt: utc,
  updatedAt: utc,
  quantityDecimal: z.string(),
  note: z.string(),
  referenceBtcUsdDecimal: z.string().optional(),
  referenceType: z.enum(["chart", "manual", "kraken"]).optional(),
  btcSource: z
    .strictObject({
      origin: z.enum(["feed", "cache", "archive", "rest"]),
      period: z.enum(periods.filter((p) => p !== "1M")),
      edge: z.enum(["open", "close"]),
      asOfUtc: utc,
    })
    .optional(),
  fxSource: z
    .strictObject({ provider: z.literal("ECB"), date: z.iso.date() })
    .optional(),
  fxUsdPerEurDecimal: z.string().optional(),
};
const entry = z.discriminatedUnion("type", [
  z.strictObject({
    ...common,
    type: z.literal("OPEN"),
    costDecimal: z.string(),
  }),
  z.strictObject({
    ...common,
    type: z.enum(["BUY", "SELL"]),
    unitPriceDecimal: z.string(),
    feeDecimal: z.string(),
  }),
]);
const quote = z.strictObject({
  instrumentId,
  currency,
  sourceType: z.literal("manual"),
  priceDecimal: z.string(),
  asOfUtc: utc,
});
const style = z.strictObject({
  color: z.string().regex(/^#[\da-f]{6}$/i),
  width: z.literal([1, 2, 3]),
  dash: z.enum(["solid", "dashed", "dotted"]),
  showPrice: z.boolean(),
  labelVisible: z.boolean(),
  opacity: z.int().min(0).max(100).optional(),
  levels: z.array(z.string()).optional(),
});
const drawing = z
  .strictObject({
    id: z.uuid(),
    symbol: z.literal("BTC/USD"),
    type: z.enum(Object.keys(names) as (keyof typeof names)[]),
    anchors: z
      .array(z.strictObject({ timeUtc: utc, priceUsd: z.string() }))
      .min(1)
      .max(2),
    style,
    text: z.string(),
    locked: z.boolean(),
    hidden: z.boolean(),
    extend: z.boolean(),
    createdAt: utc,
    updatedAt: utc,
  })
  .refine(validDrawing);
const options = z.strictObject({
  theme: z.enum(["light", "dark", "system"]),
  period: z.enum(periods),
  zone: z.enum(["Europe/Rome", "UTC"]),
  quick: z
    .array(z.enum(periods))
    .min(1)
    .max(5)
    .refine((a) => new Set(a).size === a.length),
  volume: z.boolean(),
  log: z.boolean(),
  grid: z.boolean(),
  expanded: z.boolean(),
  showPmc: z.boolean(),
  showSimulation: z.boolean(),
  showMarkers: z.boolean(),
});
const schema = z.strictObject({
  schemaVersion: z.literal(1),
  exportedAt: utc,
  instruments: z.array(instrument),
  ledger: z.array(entry),
  quoteSnapshots: z.array(quote),
  annotations: z.array(drawing),
  preferences: z.strictObject({
    chart: options,
    hidden: z.boolean(),
    defaults: z.partialRecord(
      z.enum(Object.keys(names) as (keyof typeof names)[]),
      style,
    ),
  }),
});
export type Backup = z.infer<typeof schema>;

export function check(value: unknown): Backup {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new Error("Struttura o versione del backup non valida.");
  const data = parsed.data;
  for (const [key, value] of Object.entries(data.preferences.defaults))
    if (!value || !validStyle(key as Tool, value))
      throw new Error("Stile predefinito non valido.");
  if (
    initial.instruments.some((builtin, index) => {
      const i = data.instruments[index];
      return (
        i?.id !== builtin.id ||
        i.kind !== "BTC" ||
        i.currency !== builtin.currency ||
        i.displayName !== builtin.displayName ||
        i.ticker !== undefined
      );
    }) ||
    data.instruments.slice(2).some((i) => i.kind !== "ETP")
  )
    throw new Error("Registri BTC non validi.");
  if (
    new Set(data.annotations.map((d) => d.id)).size !== data.annotations.length
  )
    throw new Error("Disegni duplicati.");
  if (data.ledger.some((t) => !!t.referenceBtcUsdDecimal !== !!t.referenceType))
    throw new Error("Riferimento BTC incompleto.");
  for (const t of data.ledger) {
    if ((t.referenceType === "kraken") !== !!t.btcSource)
      throw new Error("Fonte BTC incompleta.");
    if (t.btcSource) {
      const { period, origin, edge, asOfUtc } = t.btcSource;
      const duration = intervals[period] * 60000;
      const start =
        Date.parse(asOfUtc) - (edge === "close" ? duration - 1000 : 0);
      const offset = Date.parse(t.occurredAtUtc) - start;
      if (
        offset < 0 ||
        offset >= duration ||
        (origin === "archive" && period !== "1D")
      )
        throw new Error("Riferimento BTC fuori intervallo.");
    }
    if (t.fxSource) {
      const gap =
        Date.parse(exchangeDay(t.occurredAtUtc)) - Date.parse(t.fxSource.date);
      if (!t.fxUsdPerEurDecimal || gap < 0 || gap > 7 * 86400000)
        throw new Error("Cambio storico incoerente.");
    }
  }
  validate({
    revision: 0,
    instruments: data.instruments,
    trades: data.ledger,
    quotes: data.quoteSnapshots,
  });
  return data;
}

export function decode(text: string) {
  if (new TextEncoder().encode(text).length > maxBytes)
    throw new Error("File oltre 10 MiB.");
  let raw: unknown;
  try {
    raw = JSON.parse(text, (key, value: unknown) => {
      if (["__proto__", "prototype", "constructor"].includes(key))
        throw new Error();
      return value;
    });
  } catch {
    throw new Error("JSON non valido o contenente chiavi non ammesse.");
  }
  return check(raw);
}

export function latestSequence(data: Backup) {
  return data.ledger.reduce((n, t) => Math.max(n, t.stableSequence), 0);
}

// Il confronto avviene dopo il parsing in ordine di schema. Le sequenze
// possono essere già state riassegnate da una precedente unione.
function additions<T>(
  local: T[],
  incoming: T[],
  key: (item: T) => string,
  kind: string,
  canonical: (item: T) => unknown = (t) => t,
) {
  const index = new Map(local.map((item) => [key(item), item]));
  return incoming.filter((item) => {
    const other = index.get(key(item));
    if (!other) return true;
    if (JSON.stringify(canonical(other)) !== JSON.stringify(canonical(item)))
      throw new Error(
        "Conflitto tra " +
          kind +
          " con lo stesso ID. Controlla il file prima di sostituire i dati.",
      );
    return false;
  });
}
export function merge(local: Backup, file: Backup) {
  let sequence = latestSequence(local);
  const trades = additions(
    local.ledger,
    file.ledger,
    (t) => t.id,
    "operazioni",
    (t) => ({ ...t, stableSequence: 0 }),
  )
    .sort((a, b) => a.stableSequence - b.stableSequence)
    .map((t) => ({ ...t, stableSequence: ++sequence }));
  return check({
    ...local,
    instruments: [
      ...local.instruments,
      ...additions(
        local.instruments,
        file.instruments,
        (i) => i.id,
        "strumenti",
      ),
    ],
    ledger: [...local.ledger, ...trades],
    annotations: [
      ...local.annotations,
      ...additions(local.annotations, file.annotations, (d) => d.id, "disegni"),
    ],
    quoteSnapshots: [
      ...local.quoteSnapshots,
      ...additions(
        local.quoteSnapshots,
        file.quoteSnapshots,
        (q) => q.instrumentId,
        "quotazioni",
      ),
    ],
  });
}
