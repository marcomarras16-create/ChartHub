import { check, latestSequence, type Backup } from "../local/backup";

export type Payload = { data: Backup; deleted: string[]; receipts?: string[] };
export type Remote = { revision: number; payload: Payload };
export type Link = {
  owner: string;
  base: Remote | null;
  last?: number;
  flight?: Remote;
  tag: string;
};
export type Choice = "device" | "cloud";
export type Difference = { key: string; device: unknown; cloud: unknown };
const groups = [
  "instruments",
  "ledger",
  "quoteSnapshots",
  "annotations",
] as const;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

// Proiezione in record indipendenti. Il numero di sequenza è assegnato
// nell'ordine di commit, non è un contenuto modificabile della transazione.
function records(data?: Backup) {
  const result = new Map<string, unknown>();
  if (data) {
    for (const group of groups)
      for (const row of data[group]) {
        const id = "id" in row ? row.id : row.instrumentId;
        result.set(
          group + "/" + id,
          "stableSequence" in row ? { ...row, stableSequence: 0 } : row,
        );
      }
    result.set("hidden", data.preferences.hidden);
    for (const [k, v] of Object.entries(data.preferences.chart))
      result.set("chart/" + k, v);
    for (const [k, v] of Object.entries(data.preferences.defaults))
      result.set("style/" + k, v);
  }
  return result;
}
export function changes(a: Backup | undefined, b: Backup) {
  const x = records(a),
    y = records(b);
  return [...new Set([...x.keys(), ...y.keys()])].filter(
    (k) => !same(x.get(k), y.get(k)),
  ).length;
}
export function parseRemote(value: unknown): Remote {
  const fail = () => {
    throw new Error("Dati remoti non validi");
  };
  if (
    !value ||
    typeof value !== "object" ||
    !("revision" in value) ||
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    !("payload" in value)
  )
    return fail();
  const p = value.payload;
  if (
    !p ||
    typeof p !== "object" ||
    !("deleted" in p) ||
    !Array.isArray(p.deleted) ||
    !("data" in p)
  )
    return fail();
  const data = check(p.data),
    live = records(data);
  if (
    p.deleted.some(
      (k) =>
        typeof k !== "string" ||
        !/^(instruments|annotations|quoteSnapshots|ledger|style)\/[\w-]{1,60}$/.test(
          k,
        ) ||
        live.has(k),
    )
  )
    return fail();
  const receipts = "receipts" in p ? p.receipts : [];
  if (
    !Array.isArray(receipts) ||
    receipts.length > 64 ||
    receipts.some((v) => typeof v !== "string" || !/^[-a-f0-9]{36}$/.test(v))
  )
    return fail();
  return {
    revision: value.revision,
    payload: { data, receipts, deleted: [...new Set<string>(p.deleted)] },
  };
}

// Due broker/importazioni possono descrivere lo stesso eseguito con UUID
// diversi. Mai scartarne uno né sommarli in automatico.
function possibleDuplicates(
  local: Backup,
  cloud: Backup | undefined,
  base: Backup | undefined,
) {
  const signature = (t: Backup["ledger"][number]) =>
    JSON.stringify([
      t.instrumentId,
      t.type,
      t.occurredAtUtc,
      t.quantityDecimal,
      t.type === "OPEN" ? t.costDecimal : t.unitPriceDecimal,
    ]);
  const common = new Set(base?.ledger.map((t) => t.id));
  const left = new Set(local.ledger.map((t) => t.id)),
    right = new Set(cloud?.ledger.map((t) => t.id));
  const incoming = new Set(
    cloud?.ledger
      .filter((t) => !common.has(t.id) && !left.has(t.id))
      .map(signature),
  );
  return local.ledger.filter(
    (t) => !common.has(t.id) && !right.has(t.id) && incoming.has(signature(t)),
  );
}
// Prima connessione: unione per ID con preferenze scelte esplicitamente.
// A regime: confronto a tre vie rispetto all'ultima revisione condivisa.
export function combine(
  local: Backup,
  remote: Remote | null,
  base: Remote | null,
  choice?: Choice,
  firstPrefs: Choice = "cloud",
) {
  const cloud = remote?.payload.data;
  const duplicates = possibleDuplicates(local, cloud, base?.payload.data);
  const old = records(base?.payload.data),
    left = records(local),
    right = records(cloud);
  const result = new Map<string, unknown>();
  const deleted = new Set(remote?.payload.deleted);
  const conflicts: Difference[] = [];
  for (const key of new Set([...right.keys(), ...left.keys(), ...old.keys()])) {
    const a = left.get(key),
      b = right.get(key),
      before = old.get(key);
    let value: unknown;
    if (!cloud) value = a;
    else if (!base && /^(chart\/|style\/|hidden$)/.test(key))
      value = firstPrefs === "device" ? a : b;
    else if (same(a, b)) value = a;
    else if (same(a, before)) value = b;
    else if (same(b, before) && !(deleted.has(key) && !base)) value = a;
    else {
      conflicts.push({ key, device: a, cloud: b });
      value = choice === "device" ? a : b;
    }
    if (value !== undefined) {
      result.set(key, value);
      deleted.delete(key);
    } else if (before !== undefined || b !== undefined) deleted.add(key);
  }
  const entries = (group: string) =>
    [...result]
      .filter(([key]) => key.startsWith(group + "/"))
      .map(([key, v]) => [key.slice(group.length + 1), v] as const);
  const values = (group: string) => entries(group).map(([, v]) => v);
  const sequence = new Map(cloud?.ledger.map((t) => [t.id, t.stableSequence]));
  let last = cloud ? latestSequence(cloud) : 0;
  for (const t of [...local.ledger].sort(
    (a, b) => a.stableSequence - b.stableSequence,
  ))
    if (!sequence.has(t.id))
      sequence.set(t.id, cloud ? ++last : t.stableSequence);
  const ledger = entries("ledger").map(([id, v]) => ({
    ...(v as object),
    stableSequence: sequence.get(id),
  }));
  try {
    const data = check({
      ...local,
      instruments: values("instruments"),
      annotations: values("annotations"),
      quoteSnapshots: values("quoteSnapshots"),
      ledger,
      preferences: {
        chart: Object.fromEntries(entries("chart")),
        defaults: Object.fromEntries(entries("style")),
        hidden: result.get("hidden"),
      },
    });
    return { duplicates, payload: { data, deleted: [...deleted] }, conflicts };
  } catch {
    return {
      duplicates,
      conflicts,
      error:
        "Unione non valida. Controlla doppioni, nomi, saldi e vendite su entrambi i dispositivi prima di riprovare.",
    };
  }
}
