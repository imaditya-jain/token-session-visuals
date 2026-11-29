"use client";

import { Fragment, useCallback, useEffect, useState } from "react";

import FlickPager from "@/components/pulse/FlickPager";
import FrameCard from "@/components/pulse/FrameCard";
import PromoCard from "@/components/pulse/PromoCard";
import PulseVault from "@/components/pulse/PulseVault";
import ReelDialog from "@/components/pulse/ReelDialog";
import StoryTray from "@/components/pulse/StoryTray";
import StoryViewer from "@/components/pulse/StoryViewer";
import { usePagedReels } from "@/components/pulse/usePagedReels";
import { useReelRead } from "@/components/pulse/useReelRead";
import { Button } from "@/components/ui/button";
import Loader from "@/components/ui/Loader";
import { ApiError } from "@/lib/api-client";
import { COMMUNITY } from "@/lib/community-names";
import {
  REEL_TOPIC_LABELS,
  REEL_TOPICS,
  type ReelDto,
  type ReelTopic,
  type StoryGroupDto,
} from "@/lib/reels";
import { useQueryParam } from "@/lib/use-query-param";

const TABS = [
  { id: "frames", label: COMMUNITY.post.many },
  { id: "flicks", label: COMMUNITY.reel.many },
  { id: "vault", label: COMMUNITY.saved },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** A promo card follows every eighth post, alternating between the two services that bring repeat customers. */
const PROMO_EVERY = 8;

function Topics({
  value,
  onChange,
}: {
  value: ReelTopic | null;
  onChange: (t: ReelTopic | null) => void;
}) {
  return (
    <div role="group" aria-label="Topic" className="flex flex-wrap justify-center gap-2">
      {([null, ...REEL_TOPICS] as (ReelTopic | null)[]).map((id) => (
        <button
          key={id ?? "all"}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`min-h-11 rounded-full px-5 text-sm transition-colors ${value === id ? "bg-forest text-cream" : "bg-card ring-1 ring-border hover:bg-muted"}`}
        >
          {id ? REEL_TOPIC_LABELS[id] : "All"}
        </button>
      ))}
    </div>
  );
}

function Frames({ onOpen }: { onOpen: (reel: ReelDto) => void }) {
  const [topic, setTopic] = useState<ReelTopic | null>(null);
  const { items, state, hasMore, more } = usePagedReels(
    `/api/reels?format=post${topic ? `&topic=${topic}` : ""}`,
  );
  return (
    <div className="space-y-6">
      <Topics value={topic} onChange={setTopic} />
      {state === "off" ? (
        <p role="status" className="text-center text-muted-foreground">
          {COMMUNITY.section} is almost here. Check back soon.
        </p>
      ) : state === "error" ? (
        <p role="alert" className="text-center text-muted-foreground">
          We couldn&apos;t load {COMMUNITY.post.many}. Please try again.
        </p>
      ) : state === "loading" ? (
        <Loader
          size={140}
          label={`Loading ${COMMUNITY.post.many}`}
          showLabel
          className="min-h-80 py-10"
        />
      ) : items.length === 0 ? (
        <p className="text-center text-muted-foreground">
          Nothing here yet. Be the first from the Fernwood app.
        </p>
      ) : (
        <div className="mx-auto max-w-xl space-y-6">
          <h2 className="sr-only">Latest {COMMUNITY.post.many}</h2>
          {items.map((reel, index) => (
            <Fragment key={reel.id}>
              <FrameCard reel={reel} onOpen={onOpen} />
              {(index + 1) % PROMO_EVERY === 0 ? (
                <PromoCard
                  kind={Math.floor(index / PROMO_EVERY) % 2 === 0 ? "gardener" : "wholesale"}
                />
              ) : null}
            </Fragment>
          ))}
          {hasMore ? (
            <div className="text-center">
              <Button variant="outline" className="h-11" onClick={more}>
                Load more
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Flicks({ onOpen }: { onOpen: (reel: ReelDto) => void }) {
  const [topic, setTopic] = useState<ReelTopic | null>(null);
  const { items, state, more } = usePagedReels(
    `/api/reels?format=reel${topic ? `&topic=${topic}` : ""}`,
  );
  return (
    <div className="space-y-6">
      <Topics value={topic} onChange={setTopic} />
      {state === "off" ? (
        <p role="status" className="text-center text-muted-foreground">
          {COMMUNITY.section} is almost here. Check back soon.
        </p>
      ) : state === "error" ? (
        <p role="alert" className="text-center text-muted-foreground">
          We couldn&apos;t load {COMMUNITY.reel.many}. Please try again.
        </p>
      ) : state === "loading" ? (
        <div
          aria-hidden
          className="mx-auto h-[28rem] max-w-[420px] animate-pulse rounded-3xl bg-muted"
        />
      ) : items.length === 0 ? (
        <p className="text-center text-muted-foreground">
          No {COMMUNITY.reel.many} right now. They last 24 hours, so check back soon.
        </p>
      ) : (
        <FlickPager reels={items} onOpen={onOpen} onNearEnd={more} />
      )}
    </div>
  );
}

/** Pulse: the Drops tray, then Frames, Flicks and the member's Vault. Commerce is always one tap away. */
export default function PulseApp() {
  const { read, ready } = useReelRead();
  const param = useQueryParam("tab");
  const tab: Tab = TABS.some((t) => t.id === param) ? (param as Tab) : "frames";
  const [groups, setGroups] = useState<StoryGroupDto[]>([]);
  const [storiesReady, setStoriesReady] = useState(false);
  const [storiesOff, setStoriesOff] = useState(false);
  const [story, setStory] = useState<number | null>(null);
  const [open, setOpen] = useState<ReelDto | null>(null);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    read<{ groups: StoryGroupDto[] }>("/api/reels/stories")
      .then((result) => {
        if (!live) return;
        setGroups(result.groups);
        setStoriesReady(true);
      })
      .catch((error: unknown) => {
        if (!live) return;
        // Switched off (storage not set up): there is no tray to show at all.
        setStoriesOff(error instanceof ApiError && error.code === "reels_not_configured");
        setStoriesReady(true);
      });
    return () => {
      live = false;
    };
  }, [read, ready]);

  // Like Instagram: when you close the viewer, the Drops you have now watched slide to the far end of the tray.
  // (Not while it is open: the viewer steps through the tray by position.)
  const closeStory = useCallback(() => {
    setStory(null);
    setGroups((current) => {
      const rank = (group: StoryGroupDto) => (group.mine ? 0 : group.allViewed ? 2 : 1);
      return [...current].sort((a, b) => rank(a) - rank(b));
    });
  }, []);

  const markViewed = useCallback((reelId: string) => {
    setGroups((current) =>
      current.map((group) => {
        const items = group.items.map((item) =>
          item.id === reelId ? { ...item, viewed: true } : item,
        );
        return { ...group, items, allViewed: items.every((item) => item.viewed) };
      }),
    );
  }, []);

  const choose = (id: Tab) => {
    const url = new URL(window.location.href);
    if (id === "frames") url.searchParams.delete("tab");
    else url.searchParams.set("tab", id);
    window.history.pushState(null, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  return (
    <div className="space-y-8">
      {storiesOff ? null : storiesReady ? (
        <StoryTray groups={groups} onOpen={setStory} />
      ) : (
        <div aria-hidden className="flex gap-4">
          {[0, 1, 2, 3, 4].map((n) => (
            <div key={n} className="size-[68px] animate-pulse rounded-full bg-muted" />
          ))}
        </div>
      )}

      <div
        role="group"
        aria-label={`${COMMUNITY.section} sections`}
        className="mx-auto flex w-full max-w-md gap-1 rounded-full bg-sage-light/60 p-1 ring-1 ring-border/60"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => choose(t.id)}
            className={`min-h-11 flex-1 rounded-full px-4 text-sm font-semibold transition-colors ${
              tab === t.id ? "bg-forest text-cream shadow-sm" : "text-forest hover:bg-sage-light"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "frames" ? <Frames onOpen={setOpen} /> : null}
      {tab === "flicks" ? <Flicks onOpen={setOpen} /> : null}
      {tab === "vault" ? <PulseVault /> : null}

      {story !== null ? (
        <StoryViewer groups={groups} start={story} onClose={closeStory} onViewed={markViewed} />
      ) : null}
      {open ? <ReelDialog reel={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
