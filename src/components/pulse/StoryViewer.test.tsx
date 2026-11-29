import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ apiFetch: vi.fn(), publicJson: vi.fn() }));
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch: api.apiFetch,
  publicJson: api.publicJson,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/pulse",
  useRouter: () => ({ push: vi.fn() }),
}));

import { sessionStarted } from "@/features/auth/authSlice";
import type { ReelDto, StoryGroupDto } from "@/lib/reels";
import { makeStore } from "@/store";

import StoryViewer from "./StoryViewer";

const item = (
  id: string,
  viewed = false,
  over: Partial<ReelDto> = {},
): StoryGroupDto["items"][number] => ({
  id,
  kind: "image",
  format: "story",
  authorKey: "k",
  followStatus: "none",
  mediaUrl: `https://cdn.test/${id}.jpg`,
  durationMs: null,
  aspectRatio: 0.8,
  caption: `caption ${id}`,
  topic: "gardening",
  author: "Ada L.",
  mine: false,
  likes: 0,
  comments: 0,
  liked: false,
  saved: false,
  products: [],
  status: "approved",
  createdAt: "2026-01-01T00:00:00.000Z",
  expiresAt: "2026-01-02T00:00:00.000Z",
  viewed,
  ...over,
});
const group = (key: string, author: string, ids: string[], viewed = false): StoryGroupDto => ({
  authorKey: key,
  author,
  mine: false,
  followStatus: "none",
  allViewed: viewed,
  items: ids.map((id) => item(id, viewed)),
});

const user = {
  id: "u1",
  email: "a@example.com",
  firstName: "A",
  lastName: "B",
  role: "customer" as const,
  acceptsMarketing: false,
  emailVerified: true,
};

function setup(groups: StoryGroupDto[], start = 0, signedIn = false) {
  const store = makeStore();
  if (signedIn) store.dispatch(sessionStarted({ user, accessToken: "t", expiresIn: 900 }));
  const onClose = vi.fn();
  const onViewed = vi.fn();
  render(
    <Provider store={store}>
      <StoryViewer groups={groups} start={start} onClose={onClose} onViewed={onViewed} />
    </Provider>,
  );
  return { onClose, onViewed };
}

/** A quick press and release on a side of the screen. */
const tap = (name: string) => {
  const button = screen.getByRole("button", { name });
  fireEvent.pointerDown(button);
  fireEvent.pointerUp(button);
};
const shown = () => screen.getByRole("dialog").querySelector("img")?.getAttribute("src");

beforeEach(() => {
  api.apiFetch.mockReset().mockResolvedValue(undefined);
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
});
afterEach(() => vi.useRealTimers());

describe("StoryViewer", () => {
  const groups = [group("a", "Ada L.", ["a1", "a2"]), group("b", "Bob K.", ["b1"])];

  it("goes through one author's stories, then the next author, then closes", () => {
    const { onClose } = setup(groups);
    expect(shown()).toContain("a1");
    expect(screen.getByRole("dialog")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Ada L."),
    );
    tap("Next Drop");
    expect(shown()).toContain("a2");
    tap("Next Drop");
    expect(screen.getByRole("dialog")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Bob K."),
    );
    expect(shown()).toContain("b1");
    expect(onClose).not.toHaveBeenCalled();
    tap("Next Drop");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("goes back a story, and back to the previous author", () => {
    setup(groups, 1);
    expect(shown()).toContain("b1");
    tap("Previous Drop");
    expect(screen.getByRole("dialog")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Ada L."),
    );
    expect(shown()).toContain("a1");
  });

  it("starts at the first story that has not been watched", () => {
    setup([
      {
        ...group("a", "Ada L.", ["a1", "a2", "a3"]),
        items: [item("a1", true), item("a2", true), item("a3", false)],
      },
    ]);
    expect(shown()).toContain("a3");
  });

  it("moves on by itself after five seconds, but not while held", () => {
    setup(groups);
    const advance = (ms: number) => {
      for (let t = 0; t < ms; t += 50) act(() => vi.advanceTimersByTime(50));
    };
    const next = screen.getByRole("button", { name: "Next Drop" });
    fireEvent.pointerDown(next);
    advance(6000);
    expect(shown()).toContain("a1");
    fireEvent.pointerLeave(next);
    advance(5200);
    expect(shown()).toContain("a2");
  });

  it("reports each story as watched, and tells the server only for signed-in members", () => {
    const guest = setup(groups);
    expect(guest.onViewed).toHaveBeenCalledWith("a1");
    expect(api.apiFetch).not.toHaveBeenCalled();
  });

  it("records the view for a signed-in member", () => {
    setup(groups, 0, true);
    expect(api.apiFetch).toHaveBeenCalledWith("/api/reels/a1/view", { method: "POST" });
  });

  it("closes with Escape and is a modal dialog", () => {
    const { onClose } = setup(groups);
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the tagged plants with an add-to-cart button", () => {
    const withProducts = [
      {
        ...group("a", "Ada L.", ["a1"]),
        items: [
          item("a1", false, {
            products: [
              {
                handle: "monstera",
                name: "Monstera",
                price: 49,
                image: "",
                inStock: true,
                variantId: "gid://v/1",
              },
            ],
          }),
        ],
      },
    ];
    setup(withProducts);
    expect(screen.getByRole("button", { name: "Add to cart: Monstera" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Monstera/ })).toHaveAttribute(
      "href",
      "/products/monstera",
    );
  });
});
