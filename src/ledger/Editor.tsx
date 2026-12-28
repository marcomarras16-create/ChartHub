import { useReferences } from "./useReferences";
import { exchangeDay } from "../market/exchange";
import { newId } from "../uuid";
import { useState } from "react";
import { Dialog } from "./Dialog";
import {
  amounts,
  LedgerError,
  usesKraken,
  type Currency,
  type Trade,
  type Instrument,
  type Quote,
} from "./model";
import { format, labels, normalize, title } from "./format";
import { localTime, utcTime } from "./time";
import type { Account, Editor } from "./useLedger";

type Props = { account: Account };
function Input({
  label,
  value,
  set,
  optional = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  optional?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        required={!optional}
        inputMode="decimal"
        maxLength={32}
        placeholder={optional ? "Facoltativo" : "0"}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
function DateField({
  account,
  time,
  set,
}: {
  account: Account;
  time: string;
  set: (v: string) => void;
}) {
  return (
    <label>
      Data e ora · {account.zone === "UTC" ? "UTC" : "Roma"}
      <input
        type="datetime-local"
        step="1"
        required
        value={time}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
function validTime(time: string, account: Account, original?: string) {
  const iso = utcTime(time, account.zone, original);
  if (Date.parse(iso) > Date.now())
    throw new LedgerError("Inserisci una data non futura.");
  return iso;
}
function InstrumentForm({ account, edit }: Props & { edit?: boolean }) {
  const { book, instrument, save, open } = account;
  const [name, setName] = useState(edit ? instrument.displayName : "");
  const [ticker, setTicker] = useState(edit ? (instrument.ticker ?? "") : "");
  const [currency, setCurrency] = useState<Currency>(
    edit ? instrument.currency : "EUR",
  );
  const used = edit && !!(account.position.entries.length || account.quote);
  async function submit() {
    if (!name.trim())
      throw new LedgerError("Inserisci il nome dello strumento.");
    const item: Instrument = {
      kind: "ETP",
      id: edit ? instrument.id : newId(),
      displayName: name.trim(),
      ticker: ticker.trim() || undefined,
      currency,
      quantityPrecision: 8,
      pricePrecision: 8,
    };
    const instruments = edit
      ? book.instruments.map((i) => (i.id === item.id ? item : i))
      : [...book.instruments, item];
    await save({ ...book, instruments }, item.id);
  }
  return (
    <Dialog
      title={edit ? "Modifica ETP" : "Nuovo ETP"}
      action="Salva ETP"
      close={() => open(undefined)}
      submit={submit}
      remove={
        edit && !used
          ? () =>
              save(
                {
                  ...book,
                  instruments: book.instruments.filter(
                    (i) => i.id !== instrument.id,
                  ),
                },
                book.instruments[0]!.id,
              )
          : undefined
      }
    >
      <label>
        Nome ETP
        <input
          required
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        ISIN o ticker
        <input
          maxLength={24}
          placeholder="Facoltativo"
          value={ticker}
          onChange={(e) => setTicker(e.target.value)}
        />
      </label>
      <label>
        Valuta
        <select
          disabled={used}
          value={currency}
          onChange={(e) =>
            setCurrency(e.target.value === "EUR" ? "EUR" : "USD")
          }
        >
          <option>EUR</option>
          <option>USD</option>
        </select>
      </label>
      <p>
        {used
          ? "Valuta ed eliminazione bloccate finché esistono operazioni o quotazioni."
          : "Unità in quote. Inserisci il prezzo effettivo del titolo manualmente."}
      </p>
    </Dialog>
  );
}
function QuoteForm({ account }: Props) {
  const { book, instrument: i, quote, save, open } = account;
  const [price, setPrice] = useState(quote?.priceDecimal ?? "");
  const [time, setTime] = useState(() =>
    localTime(new Date().toISOString(), account.zone),
  );
  const rest = book.quotes.filter((q) => q.instrumentId !== i.id);
  async function submit() {
    const q: Quote = {
      instrumentId: i.id,
      priceDecimal: normalize(price),
      currency: i.currency,
      asOfUtc: validTime(time, account),
      sourceType: "manual",
    };
    await save({ ...book, quotes: [...rest, q] });
  }
  return (
    <Dialog
      title="Quotazione manuale"
      action="Salva prezzo"
      close={() => open(undefined)}
      submit={submit}
      remove={quote ? () => save({ ...book, quotes: rest }) : undefined}
    >
      <b>{title(i)}</b>
      <Input
        label={"Prezzo unitario · " + i.currency}
        value={price}
        set={setPrice}
      />
      <DateField account={account} time={time} set={setTime} />
      <p>
        Indica l’ora della quotazione. La valutazione usa l’ultimo prezzo
        salvato per questo strumento.
      </p>
    </Dialog>
  );
}
function TradeForm({
  account,
  editor,
}: Props & { editor: Extract<Editor, { kind: "trade" }> }) {
  const { book, save, open, zone } = account;
  const { trade, point } = editor;
  const [id, setId] = useState(trade?.instrumentId ?? account.instrument.id);
  const i = book.instruments.find((item) => item.id === id)!;
  const [type, setType] = useState(editor.type);
  const [time, setTime] = useState(() =>
    localTime(
      trade?.occurredAtUtc ?? point?.timeUtc ?? new Date().toISOString(),
      zone,
    ),
  );
  const [quantity, setQuantity] = useState(trade?.quantityDecimal ?? "");
  const [price, setPrice] = useState(
    trade
      ? trade.type === "OPEN"
        ? trade.costDecimal
        : trade.unitPriceDecimal
      : "",
  );
  const [fee, setFee] = useState(
    trade && trade.type !== "OPEN" ? trade.feeDecimal : "0",
  );
  let iso;
  try {
    iso = validTime(time, account, trade?.occurredAtUtc ?? point?.timeUtc);
  } catch {
    // L'errore di data viene mostrato anche in fase di conferma.
  }
  const references = useReferences(account, i, iso, trade, point);
  const { btc, fx, ref, chart: fromChart, verified, setVerified } = references;
  const etp = i.kind === "ETP";
  const [note, setNote] = useState(trade?.note ?? "");
  const currency = i.currency;
  const opening = type === "OPEN";
  const marker = normalize(ref) || (usesKraken(i) ? normalize(price) : "");
  const other = book.trades.filter((t) => t.id !== trade?.id);
  let totals;
  try {
    if (!opening)
      totals = amounts(
        type,
        normalize(quantity),
        normalize(price),
        normalize(fee),
      );
  } catch {
    /* Valida al salvataggio. */
  }
  async function submit() {
    const now = new Date().toISOString();
    const reference = normalize(ref) || undefined;
    const next: Trade = {
      id: trade?.id ?? newId(),
      instrumentId: id,
      stableSequence: trade?.stableSequence ?? book.revision + 1,
      occurredAtUtc: validTime(
        time,
        account,
        trade?.occurredAtUtc ?? point?.timeUtc,
      ),
      createdAt: trade?.createdAt ?? now,
      updatedAt: now,
      quantityDecimal: normalize(quantity),
      note,
      fxUsdPerEurDecimal:
        currency === "EUR" ? normalize(fx.value) || undefined : undefined,
      fxSource: currency === "EUR" ? fx.source : undefined,
      btcSource: btc.source,
      referenceBtcUsdDecimal: reference,
      referenceType: reference
        ? btc.source
          ? "kraken"
          : fromChart && !verified
            ? "chart"
            : "manual"
        : undefined,
      ...(type === "OPEN"
        ? { type, costDecimal: normalize(price) }
        : {
            type,
            unitPriceDecimal: normalize(price),
            feeDecimal: normalize(fee),
          }),
    };
    await save({ ...book, trades: [...other, next] }, id);
  }
  return (
    <Dialog
      title={
        trade
          ? "Modifica operazione"
          : opening
            ? "Saldo iniziale"
            : "Registra operazione"
      }
      close={() => open(undefined)}
      submit={submit}
      danger={type === "SELL"}
      waiting={references.pending}
      remove={trade ? () => save({ ...book, trades: other }) : undefined}
      action={
        trade
          ? "Conferma modifiche"
          : opening
            ? "Salva saldo"
            : "Registra " + labels[type].toLowerCase()
      }
      switcher={
        !opening && (
          <div className="switch" aria-label="Tipo operazione" role="group">
            {(["BUY", "SELL"] as const).map((t) => (
              <button
                type="button"
                key={t}
                aria-pressed={type === t}
                className={t}
                onClick={() => setType(t)}
              >
                {labels[t]}
              </button>
            ))}
          </div>
        )
      }
    >
      <label>
        Strumento
        <select
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setPrice("");
            setFee("0");
            setQuantity("");
          }}
        >
          {book.instruments.map((item) => (
            <option key={item.id} value={item.id}>
              {title(item)}
            </option>
          ))}
        </select>
      </label>
      {point && (
        <div className="reference">
          Punto BTC/USD <b>{format(point.priceUsd, "USD")}</b> · Chiusura{" "}
          {point.close === undefined
            ? "non disponibile"
            : format(String(point.close), "USD")}
          . Prezzo selezionato indicativo. Verifica ora e prezzo eseguito.
        </div>
      )}
      {opening && (
        <p>
          Posizione preesistente. Inserisci il costo residuo complessivo,
          incluse le commissioni storiche.
        </p>
      )}
      <DateField account={account} time={time} set={setTime} />
      <Input
        label={"Quantità · " + (i.kind === "BTC" ? "BTC" : "quote")}
        value={quantity}
        set={setQuantity}
      />
      <Input
        label={
          (opening
            ? "Costo attribuito"
            : i.kind === "ETP"
              ? "Prezzo per quota"
              : "Prezzo per BTC") +
          " · " +
          currency
        }
        value={price}
        set={setPrice}
      />
      {!opening && (
        <Input label={"Commissioni · " + currency} value={fee} set={setFee} />
      )}
      <Input
        label="Riferimento BTC/USD"
        value={ref}
        set={references.setRef}
        optional
      />
      {etp && (
        <div className="reference source" aria-live="polite">
          {btc.source ? (
            <>
              Kraken ·{" "}
              {
                {
                  feed: "grafico",
                  cache: "cache",
                  archive: "CSV locale",
                  rest: "REST",
                }[btc.source.origin]
              }{" "}
              · {btc.source.period} ·{" "}
              {btc.source.edge === "open" ? "apertura" : "chiusura"} ≈{" "}
              {btc.source.asOfUtc.slice(0, 19).replace("T", " ")} UTC
            </>
          ) : ref ? (
            fromChart && !verified ? (
              "Punto del grafico · indicativo"
            ) : (
              "BTC/USD manuale"
            )
          ) : btc.pending ? (
            "Ricerca BTC/USD…"
          ) : btc.failed ? (
            "BTC/USD storico non disponibile. Inseriscilo manualmente."
          ) : null}
          {point && !fromChart && (
            <button
              type="button"
              onClick={() => references.pick(point.priceUsd)}
            >
              Usa punto selezionato
            </button>
          )}
        </div>
      )}
      {fromChart && type === "BUY" && etp && (
        <label className="verify-btc">
          <input
            type="checkbox"
            checked={verified}
            onChange={(e) => setVerified(e.target.checked)}
          />
          Ho verificato il prezzo BTC/USD per il PMC equivalente
        </label>
      )}
      {currency === "EUR" && (
        <>
          <Input
            label="Cambio USD per EUR"
            value={fx.value}
            set={fx.setManual}
            optional
          />
          {etp && (
            <div className="reference source" aria-live="polite">
              {fx.source ? (
                <>
                  BCE · {fx.source.date} · ≈ cambio giornaliero
                  {iso && exchangeDay(iso) !== fx.source.date
                    ? " precedente"
                    : ""}{" "}
                  ·{" "}
                  <a
                    href="https://github.com/datasets/euro-exchange-rates"
                    target="_blank"
                    rel="noreferrer"
                  >
                    DataHub
                  </a>{" "}
                  ·{" "}
                  <a
                    href="https://creativecommons.org/licenses/by/4.0/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY 4.0
                  </a>
                </>
              ) : fx.value ? (
                "Cambio manuale"
              ) : fx.pending ? (
                "Ricerca cambio BCE…"
              ) : fx.failed ? (
                "Cambio storico non disponibile. Inseriscilo manualmente."
              ) : null}
            </div>
          )}
        </>
      )}
      {etp &&
        !references.pending &&
        iso &&
        (!normalize(ref) || (currency === "EUR" && !normalize(fx.value))) && (
          <button
            className="complete-references"
            type="button"
            onClick={references.complete}
          >
            Completa riferimenti mancanti
          </button>
        )}
      <label className="ledger-note">
        Nota facoltativa
        <textarea
          maxLength={1000}
          value={note}
          rows={2}
          placeholder="Aggiungi una nota"
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {!opening && (
        <>
          <div className="marker-preview">
            {marker ? (
              <>
                <b className={"badge " + type}>{type}</b> BTC/USD · {marker}
              </>
            ) : (
              "Marcatore non disponibile senza riferimento BTC/USD."
            )}
          </div>
          <div className="ledger-total">
            <span>
              Lordo {format(totals?.gross, currency)}{" "}
              {type === "BUY" ? "+" : "−"} commissioni{" "}
              {format(totals?.fees, currency)}
            </span>
            <div>
              {type === "BUY" ? "Costo netto" : "Ricavo netto"}
              <strong>{format(totals?.net, currency)}</strong>
            </div>
          </div>
        </>
      )}
    </Dialog>
  );
}
export function LedgerEditor({ account }: Props) {
  const { editor } = account;
  if (!editor) return null;
  if (editor.kind === "instrument")
    return <InstrumentForm account={account} edit={editor.edit} />;
  if (editor.kind === "quote") return <QuoteForm account={account} />;
  return <TradeForm account={account} editor={editor} />;
}
