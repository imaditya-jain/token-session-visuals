"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import FilterPopover from "@/components/storefront/FilterPopover";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  activeFilterCount,
  resetPaging,
  shopHref,
  SORT_KEYS,
  SORT_LABELS,
  type ShopQuery,
  type SortKey,
} from "@/lib/shop";

const parsePrice = (value: string): number | undefined => {
  if (value.trim() === "") return undefined;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
};

/**
 * Filter and sort bar for the shop. State lives in the URL (shareable); any change returns to the first page.
 */
export default function ListingToolbar({
  query,
  types,
  basePath,
  onNavigate,
}: {
  query: ShopQuery;
  types: string[];
  basePath: string;
  /** When given, filters change in the browser (no server round trip); otherwise the page is requested again. */
  onNavigate?: (href: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Local drafts keep typing smooth; they are cleared once committed so the URL is the source of truth.
  const [draft, setDraft] = useState<{ min?: string; max?: string }>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const minValue = draft.min ?? query.min?.toString() ?? "";
  const maxValue = draft.max ?? query.max?.toString() ?? "";

  const navigate = (patch: Partial<ShopQuery>) => {
    const href = shopHref(resetPaging({ ...query, ...patch }), basePath);
    if (onNavigate) onNavigate(href);
    else startTransition(() => router.push(href, { scroll: false }));
  };

  const commitPrice = (rawMin: string, rawMax: string) => {
    clearTimeout(timer.current);
    const nextMin = parsePrice(rawMin);
    const nextMax = parsePrice(rawMax);
    setDraft({});
    if (nextMin === query.min && nextMax === query.max) return;
    const next: ShopQuery = { ...query };
    if (nextMin === undefined) delete next.min;
    else next.min = nextMin;
    if (nextMax === undefined) delete next.max;
    else next.max = nextMax;
    navigate(next);
  };

  /** Debounced so typing "40" doesn't navigate on "4"; Enter commits immediately. */
  const editPrice = (field: "min" | "max", value: string) => {
    const nextDraft = { ...draft, [field]: value };
    setDraft(nextDraft);
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => commitPrice(nextDraft.min ?? minValue, nextDraft.max ?? maxValue),
      700,
    );
  };

  const toggleType = (type: string, checked: boolean) =>
    navigate({ types: checked ? [...query.types, type] : query.types.filter((t) => t !== type) });

  const activeCount = activeFilterCount(query);
  const [sheetOpen, setSheetOpen] = useState(false);

  const clearAll = () => {
    clearTimeout(timer.current);
    setDraft({});
    const href = shopHref(
      { sort: query.sort, ...(query.search ? { search: query.search } : {}) },
      basePath,
    );
    if (onNavigate) onNavigate(href);
    else startTransition(() => router.push(href, { scroll: false }));
  };

  // The same controls appear in the desktop popovers and in the phone panel.
  const availabilityFields = (
    <>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-sm sm:min-h-0">
        <Checkbox
          checked={query.inStock}
          onCheckedChange={(value) => navigate({ inStock: value === true })}
        />
        In stock
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-sm sm:min-h-0">
        <Checkbox
          checked={query.outOfStock}
          onCheckedChange={(value) => navigate({ outOfStock: value === true })}
        />
        Out of stock
      </label>
    </>
  );
  const priceFields = (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        commitPrice(minValue, maxValue);
      }}
      className="flex items-center gap-2"
    >
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        placeholder="From"
        aria-label="Minimum price"
        value={minValue}
        onChange={(event) => editPrice("min", event.target.value)}
        className="h-11 rounded-md sm:h-9"
      />
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        placeholder="To"
        aria-label="Maximum price"
        value={maxValue}
        onChange={(event) => editPrice("max", event.target.value)}
        className="h-11 rounded-md sm:h-9"
      />
      <button type="submit" className="sr-only">
        Apply price filter
      </button>
    </form>
  );
  const typeFields = types.map((type) => (
    <label
      key={type}
      className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-sm sm:min-h-0"
    >
      <Checkbox
        checked={query.types.includes(type)}
        onCheckedChange={(value) => toggleType(type, value === true)}
      />
      {type}
    </label>
  ));

  return (
    <>
      {/* Phones: one button that opens every filter and the sort order in a panel. */}
      <div className="flex items-center justify-between gap-3 border-b border-border pb-4 sm:hidden">
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold text-forest transition-colors hover:border-forest"
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              Filter &amp; sort
              {activeCount > 0 ? (
                <span className="rounded-full bg-forest px-2 py-0.5 text-xs text-cream">
                  {activeCount}
                  <span className="sr-only"> active</span>
                </span>
              ) : null}
            </button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="flex max-h-[85vh] flex-col rounded-t-3xl border-border bg-cream p-0 text-forest-deep"
            closeClassName="right-3 top-3 flex size-11 items-center justify-center rounded-full text-forest opacity-100 hover:bg-forest/5 data-[state=open]:bg-transparent [&_svg]:size-5"
          >
            <SheetHeader className="border-b border-border px-6 pb-3 pt-5 pr-16 text-left">
              <SheetTitle className="font-display text-2xl text-forest">
                Filter &amp; sort
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                Changes apply as you choose them.
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5" aria-busy={pending}>
              <fieldset>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Sort by
                </legend>
                {SORT_KEYS.map((key) => (
                  <label
                    key={key}
                    className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
                  >
                    <input
                      type="radio"
                      name="sort"
                      value={key}
                      checked={query.sort === key}
                      onChange={() => navigate({ sort: key })}
                      className="size-4 accent-forest"
                    />
                    {SORT_LABELS[key]}
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Availability
                </legend>
                {availabilityFields}
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Price
                </legend>
                {priceFields}
              </fieldset>
              {types.length > 1 ? (
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Product type
                  </legend>
                  {typeFields}
                </fieldset>
              ) : null}
            </div>
            <div className="flex gap-3 border-t border-border bg-card px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
              <button
                type="button"
                disabled={activeCount === 0}
                onClick={clearAll}
                className="min-h-12 flex-1 rounded-full border border-border text-sm font-semibold text-forest transition-colors hover:border-forest disabled:opacity-40"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="min-h-12 flex-1 rounded-full bg-forest text-sm font-semibold text-cream transition-colors hover:bg-forest-deep"
              >
                Show results
              </button>
            </div>
          </SheetContent>
        </Sheet>
        <span className="truncate text-sm text-muted-foreground">{SORT_LABELS[query.sort]}</span>
      </div>

      <div
        className="hidden flex-wrap items-center justify-between gap-4 border-b border-border pb-5 sm:flex"
        aria-busy={pending}
      >
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="text-sm font-semibold text-foreground">Filter:</span>

          <FilterPopover
            label="Availability"
            activeCount={Number(query.inStock) + Number(query.outOfStock)}
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Availability
            </p>
            {availabilityFields}
          </FilterPopover>

          <FilterPopover
            label="Price"
            activeCount={Number(query.min !== undefined) + Number(query.max !== undefined)}
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Price
            </p>
            {priceFields}
          </FilterPopover>

          {types.length > 1 && (
            <FilterPopover label="Product type" activeCount={query.types.length}>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Product type
              </p>
              {typeFields}
            </FilterPopover>
          )}

          {activeCount > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="flex items-center gap-1 text-sm font-medium text-clay transition-colors hover:text-clay/80"
            >
              <X className="size-3.5" aria-hidden /> Clear all
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground">Sort by:</span>
          <Select
            value={query.sort}
            onValueChange={(value) => navigate({ sort: value as SortKey })}
          >
            <SelectTrigger
              aria-label="Sort products"
              className="w-[220px] rounded-md border-border bg-card hover:border-forest hover:text-forest"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border">
              {SORT_KEYS.map((key) => (
                <SelectItem key={key} value={key}>
                  {SORT_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </>
  );
}
