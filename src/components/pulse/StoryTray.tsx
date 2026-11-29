"use client";

import { COMMUNITY } from "@/lib/community-names";
import type { StoryGroupDto } from "@/lib/reels";

/** The row of rings at the top of Pulse. A coloured ring means something unwatched; grey means all seen. */
export default function StoryTray({
  groups,
  onOpen,
}: {
  groups: StoryGroupDto[];
  onOpen: (index: number) => void;
}) {
  if (groups.length === 0) {
    return (
      <p className="rounded-2xl bg-sage-light/50 px-4 py-3 text-sm text-muted-foreground">
        No {COMMUNITY.story.many} right now. They appear here for 24 hours when someone shares one
        from the Fernwood app.
      </p>
    );
  }
  return (
    <section aria-label={COMMUNITY.story.many}>
      <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {groups.map((group, index) => {
          const first = group.items[0];
          return (
            <li key={group.authorKey} className="shrink-0">
              <button
                type="button"
                onClick={() => onOpen(index)}
                aria-label={`${group.mine ? "Your" : `${group.author}'s`} ${COMMUNITY.story.many}${group.allViewed ? ", watched" : ", new"}`}
                className="flex w-[72px] flex-col items-center gap-1.5"
              >
                <span
                  className={`flex size-[68px] items-center justify-center rounded-full p-[3px] transition-transform active:scale-95 ${
                    group.allViewed ? "bg-border" : "bg-gradient-to-tr from-clay via-sage to-forest"
                  }`}
                >
                  <span className="relative flex size-full items-center justify-center overflow-hidden rounded-full bg-card ring-2 ring-background">
                    {first && first.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element -- community pictures come from our storage, not the Shopify image loader
                      <img
                        src={first.mediaUrl}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-xl text-forest">
                        {group.author.charAt(0)}
                      </span>
                    )}
                  </span>
                </span>
                <span className="w-full truncate text-center text-xs text-foreground">
                  {group.mine ? "You" : group.author}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
