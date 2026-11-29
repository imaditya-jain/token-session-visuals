/**
 * The names people see in the community section. Content is stored and sent under neutral keys
 * (`story`, `post`, `reel`); changing a name here changes it everywhere on the website.
 */
export const COMMUNITY = {
  section: "Pulse",
  sectionPath: "/pulse",
  tagline: "Real gardens, balconies and plants from the Fernwood community.",
  story: { one: "Drop", many: "Drops" },
  post: { one: "Frame", many: "Frames" },
  reel: { one: "Flick", many: "Flicks" },
  saved: "Vault",
} as const;

export const FORMAT_LABEL = {
  story: COMMUNITY.story.one,
  post: COMMUNITY.post.one,
  reel: COMMUNITY.reel.one,
} as const;
