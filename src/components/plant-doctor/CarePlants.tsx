"use client";

import {
  CalendarPlus,
  Camera,
  Check,
  ChevronDown,
  Droplets,
  ImagePlus,
  Loader2,
  Plus,
  Sprout,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import Loader from "@/components/ui/Loader";
import ProductCard from "@/components/storefront/ProductCard";
import { ApiError, apiDownload, apiFetch } from "@/lib/api-client";
import {
  type CarePlantDto,
  type CarePreview,
  CUSTOM_MONTHS,
  DEFAULT_REMIND_MONTHS,
  dueState,
  type DueState,
  MAX_CARE_PLANTS,
  REMIND_PRESETS,
  remindUntilFrom,
} from "@/lib/plant-care";
import { shrinkImage } from "@/lib/shrink-image";

const DAY_MS = 86_400_000;
const COMMON_WATER = [2, 3, 4, 5, 7, 10, 14, 21, 30];
const COMMON_FEED = [14, 21, 30, 45, 60, 90];
const AGO = [
  { days: 0, label: "Today" },
  { days: 1, label: "Yesterday" },
  { days: 2, label: "2 days ago" },
  { days: 3, label: "3 days ago" },
  { days: 5, label: "5 days ago" },
  { days: 7, label: "A week ago" },
  { days: 14, label: "2 weeks ago" },
];
/** Feeding is often weeks apart, so "last fed" reaches further back. */
const FEED_AGO = [...AGO, { days: 30, label: "A month ago" }, { days: 60, label: "2 months ago" }];

const shortDate = (date: Date) =>
  date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Months chosen in the "Remind me for" control: a preset, or the custom number (clamped to CUSTOM_MONTHS). */
function chosenMonths(period: string, custom: string): number {
  if (period !== "custom") return Number(period);
  const months = Math.round(Number(custom));
  return Number.isFinite(months)
    ? Math.min(CUSTOM_MONTHS.max, Math.max(CUSTOM_MONTHS.min, months))
    : DEFAULT_REMIND_MONTHS;
}

const friendly = (error: unknown): string =>
  error instanceof ApiError
    ? error.status === 429
      ? "You've reached today's limit. Please come back tomorrow."
      : error.message
    : "Something went wrong. Please check your connection and try again.";

const unique = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);

function dueText(state: DueState, due: Date | null, now: Date): string {
  if (!due || state === "none") return "No reminder";
  if (state === "today") return "Due today";
  const days = Math.abs(
    Math.round(
      (new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime() -
        new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
        DAY_MS,
    ),
  );
  if (state === "overdue") return days === 1 ? "1 day overdue" : `${days} days overdue`;
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}

const TONE: Record<DueState, string> = {
  overdue: "bg-clay/15 text-clay-deep",
  today: "bg-forest text-cream",
  soon: "bg-sage-light text-forest",
  later: "bg-muted text-muted-foreground",
  none: "bg-muted text-muted-foreground",
};

function Task({
  label,
  due,
  every,
  onDone,
  doneLabel,
  busy,
  now,
}: {
  label: string;
  due: string | null;
  every: number | null;
  onDone: () => void;
  doneLabel: string;
  busy: boolean;
  now: Date;
}) {
  const date = due ? new Date(due) : null;
  const state = dueState(date, now);
  return (
    <div className="flex flex-1 items-center justify-between gap-3 rounded-2xl bg-background p-3 ring-1 ring-border/60">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p className="mt-1 text-sm text-foreground">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[state]}`}>
            {dueText(state, date, now)}
          </span>
          {every ? (
            <span className="ml-2 text-xs text-muted-foreground">every {every} days</span>
          ) : null}
        </p>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onDone}
        aria-label={doneLabel}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-forest px-4 text-xs font-semibold text-cream transition-colors hover:bg-forest-deep disabled:opacity-50"
      >
        <Check className="size-3.5" aria-hidden />
        Done
      </button>
    </div>
  );
}

function PlantCard({
  plant,
  onChange,
  onRemove,
  now,
}: {
  plant: CarePlantDto;
  onChange: (plant: CarePlantDto) => void;
  onRemove: () => void;
  now: Date;
}) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [splash, setSplash] = useState(false);
  const name = plant.nickname || plant.commonName;

  const mark = async (action: "watered" | "fed") => {
    setBusy(true);
    setError(null);
    try {
      onChange(
        await apiFetch<CarePlantDto>(`/api/care/plants/${plant.id}`, {
          method: "PATCH",
          json: { action },
        }),
      );
      setSplash(true);
      setTimeout(() => setSplash(false), 1400);
    } catch (caught) {
      setError(friendly(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/60">
      <div className="flex items-start gap-3">
        <span className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-sage-light text-forest">
          <Sprout className="size-6" aria-hidden />
          {splash ? (
            <Droplets
              aria-hidden
              className="animate-care-drop absolute -right-2 -top-2 size-6 text-clay"
            />
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-xl font-medium text-forest">{name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {plant.nickname ? `${plant.commonName} · ` : ""}
            {plant.scientificName ?? "Houseplant"}
          </p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Task
          label="Water"
          due={plant.nextWater}
          every={plant.waterEveryDays}
          busy={busy}
          now={now}
          doneLabel={`Mark ${name} as watered`}
          onDone={() => void mark("watered")}
        />
        {plant.feedEveryDays ? (
          <Task
            label="Feed"
            due={plant.nextFeed}
            every={plant.feedEveryDays}
            busy={busy}
            now={now}
            doneLabel={`Mark ${name} as fed`}
            onDone={() => void mark("fed")}
          />
        ) : null}
      </div>
      {plant.nextWater || plant.nextFeed ? (
        <ReminderPeriod plant={plant} now={now} onChange={onChange} />
      ) : null}
      <p role="status" className="sr-only">
        {splash ? `${name} updated` : ""}
      </p>
      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      {plant.advice || plant.products.length > 0 ? (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="mt-4 flex min-h-11 w-full items-center justify-between rounded-xl px-1 text-sm font-semibold text-forest"
          >
            Care notes{plant.products.length > 0 ? " and what to buy" : ""}
            <ChevronDown
              className={`size-4 transition-transform ${open ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {open ? (
            <div className="space-y-4">
              {plant.advice ? <AdviceList advice={plant.advice} /> : null}
              <SourceList sources={plant.sources} />
              {plant.products.length > 0 ? <ProductRow products={plant.products} /> : null}
            </div>
          ) : null}
        </>
      ) : null}
    </li>
  );
}

function AdviceList({ advice }: { advice: NonNullable<CarePlantDto["advice"]> }) {
  const rows: [string, string][] = [
    ["Light", advice.light],
    ["Watering", advice.waterHow],
    ["Feeding", advice.feedHow],
    ["Humidity", advice.humidity],
    ["Winter", advice.winterNote],
    ["Repotting", advice.repot],
    ["Pets", advice.petSafety],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-semibold uppercase tracking-wider text-clay">{label}</dt>
            <dd className="mt-0.5 leading-relaxed text-foreground/90">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

function SourceList({ sources }: { sources: CarePlantDto["sources"] }) {
  if (sources.length === 0)
    return (
      <p className="text-xs text-muted-foreground">
        No source page was found for this plant, so the notes are general guidance.
      </p>
    );
  return (
    <p className="text-xs text-muted-foreground">
      Sources:{" "}
      {sources.map((source, index) => (
        <span key={source.url}>
          {index > 0 ? ", " : ""}
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-forest underline underline-offset-2"
          >
            {source.title}
          </a>
        </span>
      ))}
    </p>
  );
}

function ProductRow({ products }: { products: CarePlantDto["products"] }) {
  return (
    <div>
      <h4 className="font-display text-lg font-medium text-forest">Helpful for this plant</h4>
      <ul className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {products.map(({ product, reason }) => (
          <li key={product.id}>
            <ProductCard product={product} />
            <p className="mt-1.5 text-xs text-muted-foreground">{reason}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const selectClass =
  "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm";

/** How long a plant's reminders run, with a select to change or renew the period. */
function ReminderPeriod({
  plant,
  now,
  onChange,
}: {
  plant: CarePlantDto;
  now: Date;
  onChange: (plant: CarePlantDto) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const until = plant.remindUntil ? new Date(plant.remindUntil) : null;
  const ended = until !== null && until.getTime() < now.getTime();
  const name = plant.nickname || plant.commonName;

  const change = async (months: number) => {
    setBusy(true);
    setError(null);
    try {
      onChange(
        await apiFetch<CarePlantDto>(`/api/care/plants/${plant.id}`, {
          method: "PATCH",
          json: { remindUntil: remindUntilFrom(new Date(), months).toISOString() },
        }),
      );
    } catch (caught) {
      setError(friendly(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      <span className={ended ? "text-destructive" : "text-muted-foreground"}>
        {until
          ? `${ended ? "Reminders ended" : "Reminders until"} ${shortDate(until)}`
          : "Reminders keep going"}
      </span>
      <select
        aria-label={`${ended ? "Renew" : "Change"} how long reminders run for ${name}`}
        disabled={busy}
        value=""
        onChange={(e) => e.target.value && void change(Number(e.target.value))}
        className="min-h-11 rounded-full border border-input bg-background px-3 text-sm font-semibold text-forest"
      >
        <option value="">{ended ? "Renew…" : "Change…"}</option>
        {[...REMIND_PRESETS, { months: 24, label: "2 years" }].map((preset) => (
          <option key={preset.months} value={preset.months}>
            {preset.label} from today
          </option>
        ))}
      </select>
      {error ? (
        <p role="alert" className="w-full text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Review({
  preview,
  onSaved,
  onCancel,
}: {
  preview: CarePreview;
  onSaved: (plant: CarePlantDto) => void;
  onCancel: () => void;
}) {
  const [nickname, setNickname] = useState("");
  const [water, setWater] = useState<string>(
    preview.schedule.waterEveryDays ? String(preview.schedule.waterEveryDays) : "",
  );
  const [feed, setFeed] = useState<string>(
    preview.schedule.feedEveryDays ? String(preview.schedule.feedEveryDays) : "",
  );
  const [wateredAgo, setWateredAgo] = useState("0");
  const [fedAgo, setFedAgo] = useState("never");
  const [period, setPeriod] = useState(String(DEFAULT_REMIND_MONTHS));
  const [customMonths, setCustomMonths] = useState("9");
  const months = chosenMonths(period, customMonths);
  /** Fixed for the life of the form, so the "until" line doesn't change between renders. */
  const [today] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sourced = preview.sources.length > 0;

  const waterOptions = unique([...COMMON_WATER, ...(water ? [Number(water)] : [])]);
  const feedOptions = unique([...COMMON_FEED, ...(feed ? [Number(feed)] : [])]);
  const save = async () => {
    const now = Date.now();
    const ago = (days: string) => new Date(now - Number(days) * DAY_MS).toISOString();
    setBusy(true);
    setError(null);
    try {
      const plant = await apiFetch<CarePlantDto>("/api/care/plants", {
        method: "POST",
        json: {
          commonName: preview.commonName,
          scientificName: preview.scientificName,
          nickname: nickname.trim(),
          advice: preview.advice,
          waterEveryDays: water ? Number(water) : null,
          feedEveryDays: feed ? Number(feed) : null,
          lastWatered: ago(wateredAgo),
          lastFed: fedAgo === "never" ? null : ago(fedAgo),
          remindUntil:
            water || feed
              ? remindUntilFrom(new Date(now), chosenMonths(period, customMonths)).toISOString()
              : null,
          sources: preview.sources,
          productHandles: preview.products.map(({ product, reason }) => ({
            handle: product.slug,
            reason,
          })),
        },
      });
      onSaved(plant);
    } catch (caught) {
      setError(friendly(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!preview.identified) {
    return (
      <div className="mx-auto max-w-lg space-y-4 text-center">
        <p className="font-display text-2xl text-forest">
          We couldn&apos;t tell which plant this is
        </p>
        <p className="text-sm text-muted-foreground">{preview.summary}</p>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-12 items-center rounded-full bg-forest px-8 text-sm font-semibold text-cream hover:bg-forest-deep"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-clay">
          We think this is
        </p>
        <h2 className="mt-1 font-display text-3xl font-medium text-forest">{preview.commonName}</h2>
        {preview.scientificName ? (
          <p className="text-sm italic text-muted-foreground">{preview.scientificName}</p>
        ) : null}
        {preview.summary ? (
          <p className="mt-2 text-sm text-foreground/90">{preview.summary}</p>
        ) : null}
      </div>

      <div className="rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/60">
        <h3 className="font-display text-xl font-medium text-forest">Your reminders</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {sourced
            ? "Suggested from the pages listed below. Change anything that doesn't suit your home."
            : "We couldn't find a trusted page for this plant, so we haven't guessed. Choose how often if you want a reminder."}
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cp-water" className="mb-1.5 block text-sm font-medium">
              Water every
            </label>
            <select
              id="cp-water"
              className={selectClass}
              value={water}
              onChange={(e) => setWater(e.target.value)}
            >
              <option value="">No reminder</option>
              {waterOptions.map((days) => (
                <option key={days} value={days}>
                  {days} {days === 1 ? "day" : "days"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cp-feed" className="mb-1.5 block text-sm font-medium">
              Feed every
            </label>
            <select
              id="cp-feed"
              className={selectClass}
              value={feed}
              onChange={(e) => setFeed(e.target.value)}
            >
              <option value="">No reminder</option>
              {feedOptions.map((days) => (
                <option key={days} value={days}>
                  {days} days
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cp-watered" className="mb-1.5 block text-sm font-medium">
              Last watered
            </label>
            <select
              id="cp-watered"
              className={selectClass}
              value={wateredAgo}
              onChange={(e) => setWateredAgo(e.target.value)}
            >
              {AGO.map((option) => (
                <option key={option.days} value={option.days}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cp-fed" className="mb-1.5 block text-sm font-medium">
              Last fed
            </label>
            <select
              id="cp-fed"
              className={selectClass}
              value={fedAgo}
              onChange={(e) => setFedAgo(e.target.value)}
            >
              <option value="never">Not yet</option>
              {FEED_AGO.map((option) => (
                <option key={option.days} value={option.days}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {water || feed ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cp-period" className="mb-1.5 block text-sm font-medium">
                Remind me for
              </label>
              <select
                id="cp-period"
                className={selectClass}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                aria-describedby="cp-period-end"
              >
                {REMIND_PRESETS.map((preset) => (
                  <option key={preset.months} value={preset.months}>
                    {preset.label}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </select>
            </div>
            {period === "custom" ? (
              <div>
                <label htmlFor="cp-months" className="mb-1.5 block text-sm font-medium">
                  Number of months ({CUSTOM_MONTHS.min} to {CUSTOM_MONTHS.max})
                </label>
                <input
                  id="cp-months"
                  type="number"
                  inputMode="numeric"
                  min={CUSTOM_MONTHS.min}
                  max={CUSTOM_MONTHS.max}
                  value={customMonths}
                  onChange={(e) => setCustomMonths(e.target.value)}
                  aria-describedby="cp-period-end"
                  className={selectClass}
                />
              </div>
            ) : null}
            <p id="cp-period-end" className="text-sm text-muted-foreground sm:col-span-2">
              Reminders until {shortDate(remindUntilFrom(today, months))}
            </p>
          </div>
        ) : null}
        <div className="mt-4">
          <label htmlFor="cp-nick" className="mb-1.5 block text-sm font-medium">
            Give it a name (optional)
          </label>
          <input
            id="cp-nick"
            maxLength={60}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Living room Monstera"
            className={selectClass}
          />
        </div>
      </div>

      {preview.advice ? (
        <div className="rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/60">
          <h3 className="font-display text-xl font-medium text-forest">How to look after it</h3>
          <div className="mt-3">
            <AdviceList advice={preview.advice} />
          </div>
        </div>
      ) : null}
      <SourceList sources={preview.sources} />
      {preview.products.length > 0 ? <ProductRow products={preview.products} /> : null}

      {error ? (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void save()}
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-forest px-8 text-sm font-semibold text-cream hover:bg-forest-deep disabled:opacity-50 sm:flex-none"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Plus className="size-4" aria-hidden />
          )}
          Save to my plants
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-12 items-center rounded-full border border-forest/30 px-7 text-sm font-semibold text-forest hover:bg-forest hover:text-cream"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

const MESSAGES = [
  "Recognising your plant…",
  "Reading trusted care guides…",
  "Working out how often it needs water…",
  "Matching helpful products…",
];

/** "My plants": add a plant from a photo or a name, review a sourced care schedule, then get reminders. */
export default function CarePlants() {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [plants, setPlants] = useState<CarePlantDto[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CarePreview | null>(null);
  // Dates are relative to the visitor's clock. This component only renders after sign-in is known (never in the
  // server HTML), so reading the clock here cannot cause a hydration mismatch.
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ items: CarePlantDto[] }>("/api/care/plants")
      .then((data) => {
        if (!cancelled) setPlants(data.items);
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setPlants([]);
        setError(friendly(caught));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setStep((value) => (value + 1) % MESSAGES.length), 2600);
    return () => clearInterval(timer);
  }, [busy]);

  const startOver = () => {
    setAdding(false);
    setPreview(null);
    setFile(null);
    setName("");
    setError(null);
  };

  const find = async () => {
    if ((!file && !name.trim()) || busy) return;
    setBusy(true);
    setStep(0);
    setError(null);
    try {
      const form = new FormData();
      if (file) {
        const small = await shrinkImage(file).catch(() => file);
        form.set("photo", new File([small], "plant.jpg", { type: small.type || "image/jpeg" }));
      }
      if (name.trim()) form.set("name", name.trim());
      setPreview(await apiFetch<CarePreview>("/api/care/identify", { method: "POST", form }));
    } catch (caught) {
      setError(friendly(caught));
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    try {
      const { blob, filename } = await apiDownload("/api/care/calendar");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError(friendly(caught));
    }
  };

  const remove = async (plant: CarePlantDto) => {
    try {
      await apiFetch(`/api/care/plants/${plant.id}`, { method: "DELETE" });
      setPlants((items) => (items ?? []).filter((item) => item.id !== plant.id));
    } catch (caught) {
      setError(friendly(caught));
    }
  };

  if (preview)
    return (
      <Review
        preview={preview}
        onCancel={startOver}
        onSaved={(plant) => {
          setPlants((items) => [plant, ...(items ?? [])]);
          startOver();
        }}
      />
    );

  if (adding)
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-3xl border-2 border-dashed border-sage bg-sage-light/30 p-8 text-center sm:p-10">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-forest text-cream shadow-md">
            <Sprout className="size-7" aria-hidden />
          </span>
          <h2 className="mt-5 font-display text-2xl font-medium text-forest sm:text-3xl">
            Which plant is it?
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Take a photo and we&apos;ll recognise it, read trusted care guides and set up your
            watering and feeding reminders.
          </p>
          {file ? (
            <p className="mt-4 text-sm font-medium text-forest">Photo ready: {file.name}</p>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => cameraInput.current?.click()}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-forest px-7 text-sm font-semibold text-cream hover:bg-forest-deep"
            >
              <Camera className="size-4" aria-hidden />
              Take a photo
            </button>
            <button
              type="button"
              onClick={() => galleryInput.current?.click()}
              className="inline-flex min-h-12 items-center gap-2 rounded-full border border-forest/30 px-7 text-sm font-semibold text-forest hover:bg-forest hover:text-cream"
            >
              <ImagePlus className="size-4" aria-hidden />
              Choose a photo
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="cp-name" className="mb-1.5 block text-sm font-medium">
            Or type its name
          </label>
          <input
            id="cp-name"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            placeholder="Monstera, snake plant, peace lily…"
            className={selectClass}
          />
        </div>
        {busy ? (
          <p
            role="status"
            className="flex items-center justify-center gap-2 text-sm font-medium text-forest"
          >
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {MESSAGES[step]}
          </p>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!file && !name.trim()}
              onClick={() => void find()}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-forest px-8 text-sm font-semibold text-cream hover:bg-forest-deep disabled:opacity-50 sm:flex-none"
            >
              Find its care plan
            </button>
            <button
              type="button"
              onClick={startOver}
              className="inline-flex min-h-12 items-center rounded-full border border-forest/30 px-7 text-sm font-semibold text-forest hover:bg-forest hover:text-cream"
            >
              Cancel
            </button>
          </div>
        )}
        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <input
          ref={galleryInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
    );

  if (plants === null)
    return <Loader size={140} label="Loading your plants" showLabel className="min-h-64 py-8" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-medium text-forest">My plants</h2>
          <p className="text-sm text-muted-foreground">
            Tap Done when you water or feed, and the next reminder moves on.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {plants.length > 0 ? (
            <button
              type="button"
              onClick={() => void download()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/30 px-5 text-sm font-semibold text-forest hover:bg-forest hover:text-cream"
            >
              <CalendarPlus className="size-4" aria-hidden />
              Add to my calendar
            </button>
          ) : null}
          {plants.length < MAX_CARE_PLANTS ? (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-cream hover:bg-forest-deep"
            >
              <Plus className="size-4" aria-hidden />
              Add a plant
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {plants.length === 0 ? (
        <div className="rounded-3xl bg-sage-light/50 p-8 text-center">
          <p className="font-display text-2xl text-forest">Add your first plant</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            We&apos;ll recognise it, find out how it likes to be looked after and remind you when it
            needs water or food.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {plants.map((plant) => (
            <PlantCard
              key={plant.id}
              plant={plant}
              now={now}
              onChange={(next) =>
                setPlants((items) =>
                  (items ?? []).map((item) => (item.id === next.id ? next : item)),
                )
              }
              onRemove={() => void remove(plant)}
            />
          ))}
        </ul>
      )}

      <aside className="rounded-3xl bg-forest-deep p-6 text-cream sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sage">
          Rather not do it yourself?
        </p>
        <h3 className="mt-2 font-display text-2xl font-medium">
          Let a Fernwood gardener look after them
        </h3>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-cream/80">
          Regular visits to water, feed and prune, on a plan that suits you.
        </p>
        <Link
          href="/gardener-services"
          className="mt-4 inline-flex min-h-11 items-center rounded-full bg-cream px-6 text-sm font-semibold text-forest-deep hover:bg-sage-light"
        >
          See gardener plans
        </Link>
      </aside>
    </div>
  );
}
