import { useState, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { formatTimeAgo, formatCount, cn } from "@/lib/utils";
import {
  Heart, MessageCircle, Bookmark, MoreHorizontal,
  Globe, Music, Eye, Users, Lock, Pencil, Archive,
  Trash2, Flag, Ban, Download, Share2, ChevronRight,
  CheckCircle2, AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export interface Post {
  id: string;
  user_id: string;
  text_content: string | null;
  media_urls: string[];
  media_type: "image" | "video" | null;
  thumbnail_url: string | null;
  content_type: "text" | "image" | "video";
  feeling: string | null;
  feeling_emoji: string | null;
  location: string | null;
  song_title: string | null;
  song_artist: string | null;
  hashtags: string[];
  theme_color: string | null;
  privacy?: "public" | "friends" | "private";
  is_archived?: boolean;
  likes_count: number;
  comments_count: number;
  views_count: number;
  is_liked?: boolean;
  is_saved?: boolean;
  my_reaction?: string | null;
  created_at: string;
  profiles?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    is_verified: boolean;
  };
}

const REACTIONS = [
  { emoji: "👍", key: "like" },
  { emoji: "❤️", key: "love" },
  { emoji: "😂", key: "haha" },
  { emoji: "😮", key: "wow" },
  { emoji: "😢", key: "sad" },
  { emoji: "😡", key: "angry" },
];

const PRIVACY_OPTIONS: { value: Post["privacy"]; label: string; icon: React.ReactNode }[] = [
  { value: "public", label: "Public", icon: <Globe size={16} /> },
  { value: "friends", label: "Friends", icon: <Users size={16} /> },
  { value: "private", label: "Only me", icon: <Lock size={16} /> },
];

const REPORT_REASONS = [
  "Spam or misleading",
  "Nudity or sexual content",
  "Hate speech or symbols",
  "Violence or dangerous content",
  "Harassment or bullying",
  "Misinformation",
  "Intellectual property violation",
  "Suicide or self-harm",
  "Other",
];

export default function PostCard({
  post: initialPost,
  onUpdate,
  onDelete,
}: {
  post: Post;
  onUpdate?: (p: Post) => void;
  onDelete?: (id: string) => void;
}) {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const [post, setPost] = useState(initialPost);
  const [showReactions, setShowReactions] = useState(false);
  const [showAllMedia, setShowAllMedia] = useState(false);
  const [showAllText, setShowAllText] = useState(false);

  // Menu state
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<"main" | "privacy" | "report">("main");
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportNote, setReportNote] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  const isOwner = user?.id === post.user_id;
  const profile = post.profiles;
  const visibleMedia = showAllMedia ? post.media_urls : post.media_urls.slice(0, 3);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Like / Save ───────────────────────────────────────────────
  const handleLike = useCallback(async (reaction = "like") => {
    if (!user) return;
    setShowReactions(false);
    const wasLiked = post.is_liked;
    const sameReaction = post.my_reaction === reaction;
    setPost(p => ({
      ...p,
      is_liked: !(wasLiked && sameReaction),
      my_reaction: wasLiked && sameReaction ? null : reaction,
      likes_count: wasLiked && sameReaction ? p.likes_count - 1 : wasLiked ? p.likes_count : p.likes_count + 1,
    }));
    if (wasLiked && sameReaction) {
      await supabase.from("post_likes").delete().eq("post_id", post.id).eq("user_id", user.id);
    } else {
      await supabase.from("post_likes").upsert({ post_id: post.id, user_id: user.id, reaction }, { onConflict: "post_id,user_id" });
    }
  }, [user, post]);

  const handleSave = useCallback(async () => {
    if (!user) return;
    const wasSaved = post.is_saved;
    setPost(p => ({ ...p, is_saved: !wasSaved }));
    if (wasSaved) {
      await supabase.from("post_saves").delete().eq("post_id", post.id).eq("user_id", user.id);
      toast("Removed from saved");
    } else {
      await supabase.from("post_saves").insert({ post_id: post.id, user_id: user.id });
      toast("✅ Post saved!");
    }
  }, [user, post]);

  // ── Owner actions ─────────────────────────────────────────────
  const handlePrivacyChange = async (privacy: Post["privacy"]) => {
    setPost(p => ({ ...p, privacy }));
    setMenuOpen(false);
    await supabase.from("posts").update({ privacy }).eq("id", post.id);
    toast(`Privacy changed to ${PRIVACY_OPTIONS.find(o => o.value === privacy)?.label}`);
  };

  const handleArchive = async () => {
    setMenuOpen(false);
    setPost(p => ({ ...p, is_archived: true }));
    await supabase.from("posts").update({ is_archived: true }).eq("id", post.id);
    toast("📦 Post archived");
    onDelete?.(post.id);
  };

  const handleDelete = async () => {
    setDeleteDialog(false);
    setMenuOpen(false);
    await supabase.from("posts").delete().eq("id", post.id);
    toast("🗑️ Post deleted");
    onDelete?.(post.id);
  };

  // ── Other-user actions ────────────────────────────────────────
  const handleReport = async () => {
    if (!reportReason) return;
    setReportSubmitting(true);
    await supabase.from("reports").insert({
      reporter_id: user?.id,
      post_id: post.id,
      reason: reportReason,
      note: reportNote,
    });
    setReportSubmitting(false);
    setReportDone(true);
    setTimeout(() => {
      setReportDone(false);
      setReportReason("");
      setReportNote("");
      setMenuOpen(false);
    }, 2500);
  };

  const handleBlock = async () => {
    if (!user) return;
    setMenuOpen(false);
    await supabase.from("blocked_users").upsert({
      blocker_id: user.id,
      blocked_id: post.user_id,
    }, { onConflict: "blocker_id,blocked_id" });
    toast(`Posts from @${profile?.username || "this user"} hidden`);
    onDelete?.(post.id);
  };

  const handleDownload = async () => {
    setMenuOpen(false);
    const url = post.media_urls?.[0] || post.thumbnail_url;
    if (!url) { toast("Nothing to download"); return; }
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `embr-${post.id}.${blob.type.includes("video") ? "mp4" : "jpg"}`;
      a.click();
      toast("⬇️ Downloading…");
    } catch {
      window.open(url, "_blank");
    }
  };

  const handleShare = () => {
    const url = `${window.location.origin}/post/${post.id}`;
    navigator.clipboard.writeText(url).then(() => toast("🔗 Link copied!")).catch(() => window.open(url, "_blank"));
    setMenuOpen(false);
  };

  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuView("main");
    setMenuOpen(true);
  };

  // ── Text rendering ─────────────────────────────────────────────
  const textContent = post.text_content || "";
  const isLong = textContent.length > 180;
  const displayText = isLong && !showAllText ? textContent.slice(0, 180) + "…" : textContent;
  const themeStyle = post.theme_color ? { background: post.theme_color, color: "white" } : undefined;

  return (
    <>
      <motion.article
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card border border-border rounded-2xl overflow-hidden mb-3"
      >
        {/* ── Header ─────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 p-3 pb-2">
          <button onClick={() => navigate(`/profile/${profile?.id || post.user_id}`)}>
            <div className={cn(
              "w-11 h-11 rounded-full overflow-hidden bg-muted flex-shrink-0",
              !profile?.avatar_url && "embr-gradient flex items-center justify-center"
            )}>
              {profile?.avatar_url
                ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt={profile.display_name} />
                : <span className="text-white font-bold text-lg">{(profile?.display_name || "U")[0].toUpperCase()}</span>
              }
            </div>
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1">
              <button onClick={() => navigate(`/profile/${profile?.id || post.user_id}`)} className="font-semibold text-sm truncate">
                {profile?.display_name || "User"}
              </button>
              {profile?.is_verified && <span className="text-primary text-xs">✓</span>}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>{formatTimeAgo(post.created_at)}</span>
              {/* Privacy badge */}
              {post.privacy && post.privacy !== "public" && (
                <>
                  <span>·</span>
                  <span className="flex items-center gap-0.5">
                    {post.privacy === "friends" ? <Users size={10} /> : <Lock size={10} />}
                    {post.privacy === "friends" ? "Friends" : "Only me"}
                  </span>
                </>
              )}
              {(!post.privacy || post.privacy === "public") && <Globe size={10} />}
              {post.location && (
                <>
                  <span>·</span>
                  <span className="truncate max-w-[100px]">📍{post.location}</span>
                </>
              )}
            </div>
            {post.song_title && (
              <div className="flex items-center gap-1 text-xs text-primary mt-0.5">
                <Music size={10} />
                <span className="truncate">{post.song_title} – {post.song_artist}</span>
              </div>
            )}
          </div>

          {/* 3-dot menu button */}
          <button
            onClick={openMenu}
            className="text-muted-foreground p-1.5 rounded-full hover:bg-muted active:bg-muted/80 transition-colors"
          >
            <MoreHorizontal size={20} />
          </button>
        </div>

        {/* ── Text content (clickable body) ───────────────────────── */}
        {post.text_content && (
          <button
            className="w-full text-left px-3 pb-2"
            onClick={() => navigate(`/post/${post.id}`)}
          >
            {post.content_type === "text" && post.theme_color ? (
              <div
                className="rounded-xl p-6 text-center text-xl font-bold leading-snug min-h-[180px] flex items-center justify-center"
                style={themeStyle}
              >
                {post.text_content}
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-left">
                {displayText}
                {isLong && (
                  <span
                    role="button"
                    onClick={e => { e.stopPropagation(); setShowAllText(!showAllText); }}
                    className="text-primary font-semibold ml-1"
                  >
                    {showAllText ? "less" : "more"}
                  </span>
                )}
              </p>
            )}
            {/* Hashtags */}
            {post.hashtags?.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {post.hashtags.map(tag => (
                  <span
                    key={tag}
                    role="button"
                    onClick={e => { e.stopPropagation(); navigate(`/explore?tag=${tag}`); }}
                    className="text-primary text-sm font-medium"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
            {/* Feeling */}
            {post.feeling && (
              <p className="text-sm text-muted-foreground mt-1">{post.feeling_emoji} feeling {post.feeling}</p>
            )}
          </button>
        )}

        {/* ── Media (clickable) ────────────────────────────────────── */}
        {post.media_urls?.length > 0 && post.content_type !== "text" && (
          <div className="relative">
            <button onClick={() => navigate(`/post/${post.id}`)} className="w-full block">
              {post.content_type === "video" ? (
                <div className="relative w-full aspect-[4/3] bg-black">
                  <img
                    src={post.thumbnail_url || post.media_urls[0]}
                    className="w-full h-full object-cover"
                    alt="Video"
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center">
                      <div className="w-0 h-0 border-t-[12px] border-t-transparent border-l-[20px] border-l-white border-b-[12px] border-b-transparent ml-1.5" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className={cn(
                  "grid gap-0.5",
                  visibleMedia.length === 1 ? "grid-cols-1" :
                  visibleMedia.length === 2 ? "grid-cols-2" : "grid-cols-3"
                )}>
                  {visibleMedia.map((url, i) => (
                    <div key={i} className={cn(
                      "relative overflow-hidden bg-muted",
                      visibleMedia.length === 1 ? "aspect-[4/3]" : "aspect-square"
                    )}>
                      <img src={url} className="w-full h-full object-cover" alt="" />
                      {i === 2 && post.media_urls.length > 3 && !showAllMedia && (
                        <button
                          onClick={e => { e.stopPropagation(); setShowAllMedia(true); }}
                          className="absolute inset-0 bg-black/55 flex items-center justify-center"
                        >
                          <span className="text-white text-2xl font-bold">+{post.media_urls.length - 3}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </button>
            {/* Views overlay */}
            <div className="absolute bottom-2 right-2 bg-black/50 rounded-full px-2 py-0.5 flex items-center gap-1">
              <Eye size={11} className="text-white" />
              <span className="text-white text-xs">{formatCount(post.views_count)}</span>
            </div>
          </div>
        )}

        {/* ── Stats ────────────────────────────────────────────────── */}
        <button
          className="flex items-center justify-between w-full px-3 py-2 text-xs text-muted-foreground"
          onClick={() => navigate(`/post/${post.id}`)}
        >
          <div className="flex items-center gap-1">
            <span className="text-base leading-none">👍❤️😂</span>
            <span>{formatCount(post.likes_count)} Likes</span>
          </div>
          <div className="flex items-center gap-3">
            <span><Eye size={12} className="inline mr-0.5" />{formatCount(post.views_count)}</span>
            <span>{post.comments_count} Comments</span>
          </div>
        </button>

        {/* ── Action bar ────────────────────────────────────────────── */}
        <div className="flex items-center border-t border-border px-1">
          {/* Like + reactions */}
          <div className="relative flex-1">
            <button
              className={cn(
                "flex items-center justify-center gap-1.5 w-full py-2.5 text-sm font-medium transition-colors",
                post.is_liked ? "text-primary" : "text-muted-foreground"
              )}
              onClick={() => handleLike(post.my_reaction || "like")}
              onContextMenu={e => { e.preventDefault(); setShowReactions(true); }}
            >
              <Heart size={18} className={post.is_liked ? "fill-current" : ""} />
              {post.my_reaction ? REACTIONS.find(r => r.key === post.my_reaction)?.emoji : "Like"}
            </button>
            <AnimatePresence>
              {showReactions && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowReactions(false)} />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8, y: 10 }}
                    className="absolute bottom-12 left-0 bg-card border border-border rounded-2xl shadow-xl p-2 flex gap-1 z-20"
                  >
                    {REACTIONS.map(r => (
                      <button
                        key={r.key}
                        onClick={() => handleLike(r.key)}
                        className="text-2xl p-1 hover:scale-125 transition-transform active:scale-150"
                      >
                        {r.emoji}
                      </button>
                    ))}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Comment */}
          <button
            className="flex items-center justify-center gap-1.5 flex-1 py-2.5 text-sm font-medium text-muted-foreground"
            onClick={() => navigate(`/post/${post.id}`)}
          >
            <MessageCircle size={18} />
            Comment
          </button>

          {/* Save */}
          <button
            className={cn(
              "flex items-center justify-center gap-1.5 flex-1 py-2.5 text-sm font-medium",
              post.is_saved ? "text-primary" : "text-muted-foreground"
            )}
            onClick={handleSave}
          >
            <Bookmark size={18} className={post.is_saved ? "fill-current" : ""} />
            Save
          </button>

          {/* Share */}
          <button
            className="flex items-center justify-center gap-1.5 flex-1 py-2.5 text-sm font-medium text-muted-foreground"
            onClick={handleShare}
          >
            <Share2 size={18} />
            Share
          </button>
        </div>
      </motion.article>

      {/* ── Post Menu Drawer ─────────────────────────────────────────── */}
      <Drawer open={menuOpen} onOpenChange={open => { setMenuOpen(open); if (!open) { setMenuView("main"); setReportDone(false); setReportReason(""); setReportNote(""); } }}>
        <DrawerContent className="max-h-[85vh]">
          <DrawerHeader className="pb-2">
            <div className="flex items-center gap-3">
              {/* Actor info in sheet header */}
              <div className={cn(
                "w-9 h-9 rounded-full overflow-hidden bg-muted flex-shrink-0",
                !profile?.avatar_url && "embr-gradient flex items-center justify-center"
              )}>
                {profile?.avatar_url
                  ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt="" />
                  : <span className="text-white font-semibold">{(profile?.display_name || "U")[0].toUpperCase()}</span>
                }
              </div>
              <div>
                <DrawerTitle className="text-sm font-semibold leading-tight">{profile?.display_name || "Post"}</DrawerTitle>
                <p className="text-xs text-muted-foreground">{formatTimeAgo(post.created_at)}</p>
              </div>
            </div>
          </DrawerHeader>

          <div className="px-4 pb-8 overflow-y-auto">
            {/* ─── MAIN view ────────────────────────── */}
            {menuView === "main" && (
              <div className="space-y-1">
                {isOwner ? (
                  <>
                    <MenuRow
                      icon={<Globe size={20} className="text-blue-500" />}
                      label="Change Privacy"
                      sublabel={PRIVACY_OPTIONS.find(o => o.value === (post.privacy || "public"))?.label}
                      trailing={<ChevronRight size={16} className="text-muted-foreground" />}
                      onClick={() => setMenuView("privacy")}
                    />
                    <MenuRow
                      icon={<Pencil size={20} className="text-amber-500" />}
                      label="Edit Post"
                      onClick={() => { setMenuOpen(false); navigate(`/create?edit=${post.id}`); }}
                    />
                    <MenuRow
                      icon={<Archive size={20} className="text-purple-500" />}
                      label="Archive Post"
                      sublabel="Only you can see archived posts"
                      onClick={handleArchive}
                    />
                    <div className="my-2 border-t border-border" />
                    <MenuRow
                      icon={<Share2 size={20} className="text-green-500" />}
                      label="Share Post"
                      sublabel="Copy link to clipboard"
                      onClick={handleShare}
                    />
                    <div className="my-2 border-t border-border" />
                    <MenuRow
                      icon={<Trash2 size={20} className="text-destructive" />}
                      label="Delete Post"
                      labelClass="text-destructive font-semibold"
                      sublabel="This cannot be undone"
                      onClick={() => { setMenuOpen(false); setDeleteDialog(true); }}
                    />
                  </>
                ) : (
                  <>
                    <MenuRow
                      icon={<Share2 size={20} className="text-green-500" />}
                      label="Share Post"
                      sublabel="Copy link to clipboard"
                      onClick={handleShare}
                    />
                    {(post.media_urls?.length > 0 || post.thumbnail_url) && (
                      <MenuRow
                        icon={<Download size={20} className="text-blue-500" />}
                        label="Download"
                        sublabel="Save media to your device"
                        onClick={handleDownload}
                      />
                    )}
                    <div className="my-2 border-t border-border" />
                    <MenuRow
                      icon={<Flag size={20} className="text-amber-500" />}
                      label="Report Post"
                      sublabel="Help keep embr safe"
                      trailing={<ChevronRight size={16} className="text-muted-foreground" />}
                      onClick={() => setMenuView("report")}
                    />
                    <MenuRow
                      icon={<Ban size={20} className="text-destructive" />}
                      label={`Hide posts from @${profile?.username || "this user"}`}
                      labelClass="text-destructive"
                      sublabel="Block all posts from this account"
                      onClick={handleBlock}
                    />
                  </>
                )}
              </div>
            )}

            {/* ─── PRIVACY picker ───────────────────── */}
            {menuView === "privacy" && (
              <div>
                <button
                  onClick={() => setMenuView("main")}
                  className="flex items-center gap-2 text-sm text-primary font-semibold mb-4"
                >
                  ← Back
                </button>
                <h3 className="font-semibold mb-3">Who can see this post?</h3>
                <div className="space-y-2">
                  {PRIVACY_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => handlePrivacyChange(opt.value)}
                      className={cn(
                        "flex items-center gap-3 w-full p-3.5 rounded-xl border transition-all text-left",
                        (post.privacy || "public") === opt.value
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted"
                      )}
                    >
                      <span className={cn(
                        "p-2 rounded-full",
                        (post.privacy || "public") === opt.value ? "bg-primary text-white" : "bg-muted text-foreground"
                      )}>
                        {opt.icon}
                      </span>
                      <div className="flex-1">
                        <p className="font-medium text-sm">{opt.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {opt.value === "public" && "Everyone can see this post"}
                          {opt.value === "friends" && "Only your friends can see this"}
                          {opt.value === "private" && "Only you can see this"}
                        </p>
                      </div>
                      {(post.privacy || "public") === opt.value && (
                        <CheckCircle2 size={18} className="text-primary flex-shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ─── REPORT form ─────────────────────── */}
            {menuView === "report" && (
              <div>
                <button
                  onClick={() => setMenuView("main")}
                  className="flex items-center gap-2 text-sm text-primary font-semibold mb-4"
                >
                  ← Back
                </button>

                {reportDone ? (
                  <div className="flex flex-col items-center gap-3 py-10 text-center">
                    <CheckCircle2 size={48} className="text-green-500" />
                    <p className="font-bold text-lg">Report submitted</p>
                    <p className="text-sm text-muted-foreground">Thanks for helping keep embr safe. We'll review this post.</p>
                  </div>
                ) : (
                  <>
                    <h3 className="font-semibold mb-1">Report this post</h3>
                    <p className="text-sm text-muted-foreground mb-4">Why are you reporting this post?</p>

                    <div className="space-y-1.5 mb-4">
                      {REPORT_REASONS.map(reason => (
                        <button
                          key={reason}
                          onClick={() => setReportReason(reason)}
                          className={cn(
                            "flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl border text-sm text-left transition-all",
                            reportReason === reason
                              ? "border-primary bg-primary/5 font-medium"
                              : "border-border hover:bg-muted"
                          )}
                        >
                          {reason}
                          {reportReason === reason && <CheckCircle2 size={16} className="text-primary flex-shrink-0" />}
                        </button>
                      ))}
                    </div>

                    <Textarea
                      placeholder="Add more details (optional)…"
                      value={reportNote}
                      onChange={e => setReportNote(e.target.value)}
                      className="mb-4 resize-none h-24"
                      maxLength={500}
                    />

                    <button
                      onClick={handleReport}
                      disabled={!reportReason || reportSubmitting}
                      className={cn(
                        "w-full py-3 rounded-xl font-semibold text-white transition-all",
                        reportReason ? "embr-gradient active:opacity-90" : "bg-muted text-muted-foreground cursor-not-allowed"
                      )}
                    >
                      {reportSubmitting ? "Submitting…" : "Submit Report"}
                    </button>

                    <div className="flex items-start gap-2 mt-3 text-xs text-muted-foreground">
                      <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" />
                      <p>False reports may result in your account being reviewed. Reports are anonymous.</p>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </DrawerContent>
      </Drawer>

      {/* ── Delete Confirm Dialog ─────────────────────────────────────── */}
      <Dialog open={deleteDialog} onOpenChange={setDeleteDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this post?</DialogTitle>
            <DialogDescription>
              This will permanently remove the post and all its likes, comments and saves. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setDeleteDialog(false)} className="flex-1">
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} className="flex-1">
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MenuRow({
  icon,
  label,
  sublabel,
  trailing,
  onClick,
  labelClass,
}: {
  icon: React.ReactNode;
  label: string;
  sublabel?: string;
  trailing?: React.ReactNode;
  onClick: () => void;
  labelClass?: string;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3.5 w-full p-3 rounded-xl hover:bg-muted active:bg-muted/80 transition-colors text-left"
    >
      <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm font-medium", labelClass)}>{label}</p>
        {sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}
      </div>
      {trailing}
    </button>
  );
}
