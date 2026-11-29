"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import SaveButton from "@/components/pulse/SaveButton";
import ShopThis from "@/components/pulse/ShopThis";
import { useReelRead } from "@/components/pulse/useReelRead";
import { useReelActions } from "@/components/pulse/useReelActions";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ApiError, apiFetch } from "@/lib/api-client";
import { FORMAT_LABEL } from "@/lib/community-names";
import { type AuthorProfileDto, REEL_LIMITS, type ReelCommentDto, type ReelDto } from "@/lib/reels";

type Comments = { comments: ReelCommentDto[]; nextCursor: string | null };

/** One post or reel, opened over the grid: picture or video, like, follow, comments and the linked shop products. */
export default function ReelDialog({ reel, onClose }: { reel: ReelDto; onClose: () => void }) {
  const { read, signedIn } = useReelRead();
  const pathname = usePathname();
  const { liked, likes, saved, toggleLike, toggleSave } = useReelActions(reel);
  const [comments, setComments] = useState<ReelCommentDto[]>([]);
  const [text, setText] = useState("");
  const [follow, setFollow] = useState<AuthorProfileDto["followStatus"]>("none");
  const [message, setMessage] = useState<string | null>(null);
  const signIn = `/login?next=${encodeURIComponent(pathname)}`;

  useEffect(() => {
    let live = true;
    read<Comments>(`/api/reels/${reel.id}/comments`)
      .then((page) => live && setComments(page.comments))
      .catch(() => undefined);
    if (reel.authorKey && !reel.mine) {
      read<{ profile: AuthorProfileDto }>(`/api/reels/authors/${reel.authorKey}`)
        .then((result) => live && setFollow(result.profile.followStatus))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [read, reel.id, reel.authorKey, reel.mine]);

  const fail = useCallback((error: unknown) => {
    setMessage(
      error instanceof ApiError ? error.message : "Something went wrong. Please try again.",
    );
  }, []);

  const toggleFollow = async () => {
    try {
      const result = await apiFetch<{ status: AuthorProfileDto["followStatus"] }>(
        `/api/follows/${reel.authorKey}`,
        {
          method: follow === "none" ? "POST" : "DELETE",
        },
      );
      setFollow(result.status);
    } catch (error) {
      fail(error);
    }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    try {
      const { comment } = await apiFetch<{ comment: ReelCommentDto }>(
        `/api/reels/${reel.id}/comments`,
        {
          method: "POST",
          json: { text: value },
        },
      );
      setComments((current) => [comment, ...current]);
      setText("");
      setMessage(null);
    } catch (error) {
      fail(error);
    }
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetTitle className="font-display text-2xl text-forest">
          {FORMAT_LABEL[reel.format]} by {reel.author}
        </SheetTitle>
        <SheetDescription className="sr-only">
          Picture or video, comments and linked products
        </SheetDescription>

        <div
          className="mx-auto mt-4 max-h-[60vh] overflow-hidden rounded-xl bg-muted"
          style={{ aspectRatio: reel.aspectRatio }}
        >
          {reel.kind === "video" ? (
            <video
              src={reel.mediaUrl}
              controls
              autoPlay
              muted
              loop
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- community pictures come from our storage, not the Shopify image loader
            <img
              src={reel.mediaUrl}
              alt={reel.caption || `Photo by ${reel.author}`}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            className="h-11"
            aria-pressed={liked}
            onClick={signedIn ? () => void toggleLike() : undefined}
            asChild={!signedIn}
          >
            {signedIn ? (
              <span className="inline-flex items-center gap-2">
                <Heart className={`h-4 w-4 ${liked ? "fill-clay text-clay" : ""}`} aria-hidden />
                {likes} {likes === 1 ? "like" : "likes"}
              </span>
            ) : (
              <Link href={signIn}>
                <Heart className="mr-2 h-4 w-4" aria-hidden />
                {likes} likes · sign in to like
              </Link>
            )}
          </Button>
          <SaveButton saved={saved} onToggle={() => void toggleSave()} />
          {signedIn && !reel.mine && reel.authorKey ? (
            <Button
              variant={follow === "none" ? "default" : "outline"}
              className="h-11"
              onClick={() => void toggleFollow()}
            >
              {follow === "following"
                ? "Following"
                : follow === "requested"
                  ? "Requested"
                  : "Follow"}
            </Button>
          ) : null}
          {reel.format !== "post" && reel.expiresAt ? (
            <span className="text-xs text-muted-foreground">
              Disappears {new Date(reel.expiresAt).toLocaleString()}
            </span>
          ) : null}
        </div>

        {reel.caption ? (
          <p className="mt-4 whitespace-pre-wrap break-words">{reel.caption}</p>
        ) : null}

        <div className="mt-6">
          <ShopThis products={reel.products} />
        </div>

        <section aria-label="Comments" className="mt-6">
          <h3 className="mb-2 font-display text-lg text-forest">Comments</h3>
          {signedIn ? (
            <form onSubmit={(event) => void send(event)} className="mb-4 flex gap-2">
              <input
                value={text}
                onChange={(event) => setText(event.target.value)}
                maxLength={REEL_LIMITS.commentChars}
                aria-label="Add a comment"
                placeholder="Add a comment"
                className="h-11 flex-1 rounded-md border border-input bg-background px-3 text-sm"
              />
              <Button type="submit" className="h-11" disabled={text.trim().length === 0}>
                Post
              </Button>
            </form>
          ) : (
            <p className="mb-4 text-sm text-muted-foreground">
              <Link href={signIn} className="underline">
                Sign in
              </Link>{" "}
              to like, follow and comment.
            </p>
          )}
          {message ? (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {message}
            </p>
          ) : null}
          {comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No comments yet.</p>
          ) : (
            <ul className="space-y-3">
              {comments.map((comment) => (
                <li key={comment.id} className="text-sm">
                  <span className="font-medium text-forest">{comment.author}</span>{" "}
                  <span className="break-words">{comment.text}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </SheetContent>
    </Sheet>
  );
}
