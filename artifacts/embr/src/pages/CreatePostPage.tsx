import { useState, useRef, useEffect, useCallback } from "react";
import { useLocation, useSearch } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import {
  ArrowLeft, Image as ImageIcon, Smile, MapPin, Users, Music,
  Hash, Palette, X, Globe, Lock, UserCheck, Search, Play,
  Eye, CheckCircle2, Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { cn, compressImage, generateVideoThumbnail, dataURLtoBlob } from "@/lib/utils";

// ── Constants ─────────────────────────────────────────────────────────────
const FEELINGS = [
  { emoji: "😊", label: "happy" }, { emoji: "😔", label: "sad" },
  { emoji: "😍", label: "in love" }, { emoji: "🎉", label: "celebrating" },
  { emoji: "😴", label: "tired" }, { emoji: "🤔", label: "thoughtful" },
  { emoji: "😤", label: "frustrated" }, { emoji: "🥳", label: "excited" },
  { emoji: "😌", label: "calm" }, { emoji: "🙏", label: "grateful" },
  { emoji: "💪", label: "motivated" }, { emoji: "🤗", label: "blessed" },
];

const THEMES = [
  { label: "None", color: null },
  { label: "Sunset", color: "linear-gradient(135deg, #FF6B35, #FF4566)" },
  { label: "Ocean", color: "linear-gradient(135deg, #667EEA, #764BA2)" },
  { label: "Forest", color: "linear-gradient(135deg, #11998e, #38ef7d)" },
  { label: "Night", color: "linear-gradient(135deg, #232526, #414345)" },
  { label: "Rose", color: "linear-gradient(135deg, #f953c6, #b91d73)" },
  { label: "Gold", color: "linear-gradient(135deg, #f7971e, #ffd200)" },
  { label: "Sky", color: "linear-gradient(135deg, #56CCF2, #2F80ED)" },
  { label: "Candy", color: "linear-gradient(135deg, #fd79a8, #6c5ce7)" },
];

const AUDIENCE_OPTIONS = [
  {
    key: "public",
    icon: Globe,
    label: "Public",
    sub: "Everyone on embr can see this post",
    color: "text-green-500",
    bg: "bg-green-500",
  },
  {
    key: "followers",
    icon: UserCheck,
    label: "Friends",
    sub: "Only people you follow and follow you back",
    color: "text-blue-500",
    bg: "bg-blue-500",
  },
  {
    key: "private",
    icon: Lock,
    label: "Only me",
    sub: "Nobody else can see this — just you",
    color: "text-gray-500",
    bg: "bg-gray-500",
  },
] as const;

type Visibility = "public" | "followers" | "private";

// Each media item is either a new local file or an already-uploaded URL
interface MediaItem {
  url: string;          // local blob/dataURL or remote URL
  type: "image" | "video";
  thumbUrl?: string;
  existingUrl?: string; // set when it came from a pre-existing post
}

// ── Component ─────────────────────────────────────────────────────────────
export default function CreatePostPage() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const editId = params.get("edit");       // truthy = edit mode
  const initType = params.get("type");
  const isEditMode = Boolean(editId);

  const { user, profile } = useAuth();

  // Form state
  const [text, setText] = useState("");
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [feeling, setFeeling] = useState<{ emoji: string; label: string } | null>(null);
  const [location, setLocation] = useState("");
  const [locationSuggestions, setLocationSuggestions] = useState<string[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<any[]>([]);
  const [song, setSong] = useState<{ title: string; artist: string; previewUrl: string | null; artworkUrl: string | null } | null>(null);
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [theme, setTheme] = useState(THEMES[0]);
  const [activeSheet, setActiveSheet] = useState<string | null>(
    initType === "feeling" ? "feeling" : null
  );

  // Search state
  const [songQuery, setSongQuery] = useState("");
  const [songResults, setSongResults] = useState<any[]>([]);
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState<any[]>([]);
  const [locationQuery, setLocationQuery] = useState("");

  // Submit state
  const [posting, setPosting] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(isEditMode);

  const fileRef = useRef<HTMLInputElement>(null);

  // ── Load existing post when editing ──────────────────────────────────
  useEffect(() => {
    if (!editId || !user) return;
    const load = async () => {
      const { data, error } = await supabase
        .from("posts")
        .select("*")
        .eq("id", editId)
        .eq("user_id", user.id)  // security: only owner can edit
        .single();

      if (error || !data) {
        toast.error("Post not found or you don't own it");
        navigate("/");
        return;
      }

      // Pre-fill all fields
      setText(data.text_content || "");
      setVisibility((data.visibility as Visibility) || "public");
      setLocation(data.location || "");

      if (data.feeling && data.feeling_emoji) {
        setFeeling({ emoji: data.feeling_emoji, label: data.feeling });
      }

      if (data.song_title) {
        setSong({
          title: data.song_title,
          artist: data.song_artist || "",
          previewUrl: data.song_preview_url || null,
          artworkUrl: null,
        });
      }

      if (data.theme_color) {
        setTheme(THEMES.find(t => t.color === data.theme_color) || { label: "Custom", color: data.theme_color });
      }

      if (data.hashtags?.length) {
        setHashtags(data.hashtags);
      }

      // Pre-fill existing media as "already uploaded" items
      if (data.media_urls?.length) {
        const items: MediaItem[] = data.media_urls.map((url: string) => ({
          url,
          type: (data.content_type === "video" ? "video" : "image") as "image" | "video",
          thumbUrl: data.thumbnail_url || undefined,
          existingUrl: url,
        }));
        setMediaItems(items);
      }

      setLoadingEdit(false);
    };
    load();
  }, [editId, user, navigate]);

  // ── Media ─────────────────────────────────────────────────────────────
  const handleAddMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (mediaItems.length + files.length > 10) { toast.error("Max 10 media files"); return; }

    for (const file of files) {
      if (file.type.startsWith("video")) {
        if (file.size > 50 * 1024 * 1024) { toast.error("Video max 50MB"); continue; }
        const url = URL.createObjectURL(file);
        const thumb = await generateVideoThumbnail(file);
        setMediaItems(prev => [...prev, { url, type: "video", thumbUrl: thumb }]);
      } else {
        const compressed = await compressImage(file);
        setMediaItems(prev => [...prev, { url: compressed, type: "image" }]);
      }
    }
    // Reset input so same file can be re-added
    e.target.value = "";
  };

  const removeMedia = (i: number) => {
    setMediaItems(prev => prev.filter((_, j) => j !== i));
  };

  // ── Song search ───────────────────────────────────────────────────────
  const searchSongs = useCallback(async (q: string) => {
    if (!q.trim()) { setSongResults([]); return; }
    try {
      const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=15`);
      const data = await res.json();
      setSongResults(data.results || []);
    } catch { setSongResults([]); }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { if (songQuery) searchSongs(songQuery); }, 400);
    return () => clearTimeout(t);
  }, [songQuery, searchSongs]);

  // ── User search ───────────────────────────────────────────────────────
  const searchUsers = useCallback(async (q: string) => {
    if (!q.trim()) { setUserResults([]); return; }
    const { data } = await supabase.from("profiles")
      .select("id, username, display_name, avatar_url")
      .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
      .neq("id", user?.id || "")
      .limit(20);
    setUserResults(data || []);
  }, [user?.id]);

  useEffect(() => {
    const t = setTimeout(() => { if (userQuery) searchUsers(userQuery); }, 400);
    return () => clearTimeout(t);
  }, [userQuery, searchUsers]);

  // ── Location suggestions ──────────────────────────────────────────────
  const COMMON_LOCATIONS = [
    "New York, USA", "London, UK", "Paris, France", "Tokyo, Japan",
    "Sydney, Australia", "Dubai, UAE", "Berlin, Germany", "Toronto, Canada",
    "Barcelona, Spain", "Bali, Indonesia", "Los Angeles, USA", "Singapore",
    "Amsterdam, Netherlands", "Seoul, South Korea", "Mumbai, India",
  ];

  useEffect(() => {
    if (!locationQuery.trim()) { setLocationSuggestions([]); return; }
    setLocationSuggestions(
      COMMON_LOCATIONS.filter(l => l.toLowerCase().includes(locationQuery.toLowerCase())).slice(0, 6)
    );
  }, [locationQuery]);

  // ── Hashtag extraction ────────────────────────────────────────────────
  useEffect(() => {
    const tags = (text.match(/#(\w+)/g) || []).map(t => t.slice(1));
    setHashtags([...new Set(tags)]);
  }, [text]);

  // ── Upload helper ─────────────────────────────────────────────────────
  const uploadItem = async (item: MediaItem): Promise<{ url: string; thumbUrl?: string }> => {
    // Already an uploaded URL — no re-upload needed
    if (item.existingUrl) {
      return { url: item.existingUrl, thumbUrl: item.thumbUrl };
    }

    const ext = item.type === "image" ? "jpg" : "mp4";
    const path = `posts/${user!.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

    if (item.type === "image") {
      const blob = dataURLtoBlob(item.url);
      const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from("media").getPublicUrl(path);
      return { url: publicUrl };
    } else {
      const res = await fetch(item.url);
      const blob = await res.blob();
      const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: "video/mp4" });
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from("media").getPublicUrl(path);

      let thumbUrl: string | undefined;
      if (item.thumbUrl && !item.thumbUrl.startsWith("http")) {
        const thumbPath = `posts/${user!.id}/${Date.now()}_thumb.jpg`;
        const thumbBlob = dataURLtoBlob(item.thumbUrl);
        const { error: te } = await supabase.storage.from("media").upload(thumbPath, thumbBlob, { contentType: "image/jpeg" });
        if (!te) thumbUrl = supabase.storage.from("media").getPublicUrl(thumbPath).data.publicUrl;
      } else if (item.thumbUrl?.startsWith("http")) {
        thumbUrl = item.thumbUrl;
      }
      return { url: publicUrl, thumbUrl };
    }
  };

  // ── Submit (create or update) ─────────────────────────────────────────
  const handleSubmit = async () => {
    if (!user) return;
    if (!text.trim() && mediaItems.length === 0) { toast.error("Add some content first!"); return; }
    setPosting(true);
    toast(isEditMode ? "Saving changes..." : "Uploading...");

    try {
      const uploaded = await Promise.all(mediaItems.map(uploadItem));
      const mediaUrls = uploaded.map(m => m.url);
      const thumbnailUrl = uploaded.find(m => m.thumbUrl)?.thumbUrl || null;
      const contentType =
        mediaItems.length > 0
          ? mediaItems[0].type === "video" ? "video" : "image"
          : "text";

      const payload = {
        text_content: text || null,
        media_urls: mediaUrls,
        media_type: mediaItems.length > 0 ? mediaItems[0].type : null,
        thumbnail_url: thumbnailUrl,
        content_type: contentType,
        feeling: feeling?.label || null,
        feeling_emoji: feeling?.emoji || null,
        location: location || null,
        song_title: song?.title || null,
        song_artist: song?.artist || null,
        song_preview_url: song?.previewUrl || null,
        hashtags,
        tagged_user_ids: taggedUsers.map(u => u.id),
        theme: theme.label !== "None" ? theme.label : null,
        theme_color: theme.color || null,
        visibility,
        privacy: visibility === "public" ? "public" : visibility === "followers" ? "friends" : "private",
      };

      if (isEditMode) {
        const { error } = await supabase.from("posts").update(payload).eq("id", editId!).eq("user_id", user.id);
        if (error) throw error;
        toast.success("Post updated! ✨");
        navigate(`/post/${editId}`);
      } else {
        const { error } = await supabase.from("posts").insert({ ...payload, user_id: user.id, views_count: 0 });
        if (error) throw error;
        toast.success("Post shared! 🔥");
        navigate("/");
      }
    } catch (err: any) {
      toast.error(err.message || (isEditMode ? "Failed to update" : "Failed to post"));
    } finally {
      setPosting(false);
    }
  };

  const currentAudience = AUDIENCE_OPTIONS.find(a => a.key === visibility)!;

  // ── Options list ──────────────────────────────────────────────────────
  const OPTIONS = [
    {
      key: "media",
      icon: ImageIcon,
      label: "Photo / Video",
      sub: mediaItems.length > 0 ? `${mediaItems.length} file${mediaItems.length > 1 ? "s" : ""} added` : "Add from gallery",
      action: () => fileRef.current?.click(),
      badge: mediaItems.length > 0 ? String(mediaItems.length) : null,
    },
    {
      key: "feeling",
      icon: Smile,
      label: "Feeling / Activity",
      sub: feeling ? `${feeling.emoji} ${feeling.label}` : "How are you feeling?",
      action: () => setActiveSheet("feeling"),
      active: !!feeling,
    },
    {
      key: "location",
      icon: MapPin,
      label: "Check In",
      sub: location || "Tag your location",
      action: () => setActiveSheet("location"),
      active: !!location,
    },
    {
      key: "people",
      icon: Users,
      label: "Tag People",
      sub: taggedUsers.length > 0 ? `${taggedUsers.length} tagged` : "Who are you with?",
      action: () => setActiveSheet("people"),
      active: taggedUsers.length > 0,
    },
    {
      key: "song",
      icon: Music,
      label: "Add Song",
      sub: song ? `${song.title} – ${song.artist}` : "Add music to your post",
      action: () => setActiveSheet("song"),
      active: !!song,
    },
    {
      key: "audience",
      icon: currentAudience.icon,
      label: "Audience",
      sub: `${currentAudience.label} — ${currentAudience.sub.split("—")[0].trim()}`,
      action: () => setActiveSheet("audience"),
      active: false,
      audienceColor: currentAudience.color,
    },
    {
      key: "theme",
      icon: Palette,
      label: "Post Theme",
      sub: theme.label === "None" ? "Add a background" : theme.label,
      action: () => setActiveSheet("theme"),
      active: theme.label !== "None",
    },
  ];

  // ── Loading state ─────────────────────────────────────────────────────
  if (loadingEdit) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-full embr-gradient animate-pulse" />
        <p className="text-sm text-muted-foreground">Loading post…</p>
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="embr-gradient px-4 pt-12 pb-4 flex items-center justify-between flex-shrink-0">
        <button onClick={() => navigate(-1 as any)} className="text-white">
          <ArrowLeft size={22} />
        </button>
        <div className="flex items-center gap-2">
          {isEditMode && <Pencil size={16} className="text-white/80" />}
          <h1 className="text-white font-bold text-lg">{isEditMode ? "Edit Post" : "Create Post"}</h1>
        </div>
        <button
          onClick={handleSubmit}
          disabled={posting || (!text.trim() && mediaItems.length === 0)}
          className="px-5 py-1.5 rounded-full bg-white/20 text-white font-semibold text-sm disabled:opacity-40 active:bg-white/30 transition-colors"
        >
          {posting ? "..." : isEditMode ? "Save" : "Share"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Author + audience pill */}
        <div className="flex items-center gap-3 px-4 py-3 bg-card border-b border-border">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-muted flex-shrink-0">
            {profile?.avatar_url
              ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt="" />
              : <div className="w-full h-full embr-gradient flex items-center justify-center">
                  <span className="text-white font-bold">{(profile?.display_name || "U")[0]}</span>
                </div>
            }
          </div>
          <div>
            <p className="font-semibold text-sm">{profile?.display_name}</p>
            {/* Audience pill — opens full audience sheet */}
            <button
              onClick={() => setActiveSheet("audience")}
              className={cn(
                "flex items-center gap-1.5 mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border transition-colors",
                visibility === "public"
                  ? "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800"
                  : visibility === "followers"
                  ? "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800"
                  : "bg-muted text-muted-foreground border-border"
              )}
            >
              <currentAudience.icon size={11} />
              {currentAudience.label}
              <span className="opacity-60">▾</span>
            </button>
          </div>
        </div>

        {/* Text area */}
        <div className="px-4 py-3 bg-card border-b border-border">
          {theme.color ? (
            <div className="rounded-xl min-h-[160px] p-4 flex items-center justify-center" style={{ background: theme.color }}>
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="What's on your mind?"
                className="bg-transparent text-white placeholder:text-white/60 text-xl font-bold text-center w-full focus:outline-none resize-none"
                rows={4}
                autoFocus={!isEditMode}
              />
            </div>
          ) : (
            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="What's on your mind?"
              className="w-full bg-transparent focus:outline-none text-foreground placeholder:text-muted-foreground resize-none text-sm leading-relaxed"
              rows={4}
              autoFocus={!isEditMode}
            />
          )}

          {/* Badges */}
          <div className="flex flex-wrap gap-2 mt-2">
            {feeling && (
              <span className="flex items-center gap-1 bg-primary/10 text-primary rounded-full px-3 py-1 text-xs font-semibold">
                {feeling.emoji} {feeling.label}
                <button onClick={() => setFeeling(null)}><X size={12} /></button>
              </span>
            )}
            {location && (
              <span className="flex items-center gap-1 bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 rounded-full px-3 py-1 text-xs font-semibold">
                <MapPin size={10} /> {location}
                <button onClick={() => setLocation("")}><X size={12} /></button>
              </span>
            )}
            {song && (
              <span className="flex items-center gap-1 bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400 rounded-full px-3 py-1 text-xs font-semibold">
                🎵 {song.title}
                <button onClick={() => setSong(null)}><X size={12} /></button>
              </span>
            )}
            {taggedUsers.map(u => (
              <span key={u.id} className="flex items-center gap-1 bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400 rounded-full px-3 py-1 text-xs font-semibold">
                @{u.username}
                <button onClick={() => setTaggedUsers(prev => prev.filter(t => t.id !== u.id))}><X size={12} /></button>
              </span>
            ))}
          </div>
        </div>

        {/* Media grid preview */}
        {mediaItems.length > 0 && (
          <div className="px-4 py-3 bg-card border-b border-border">
            <div className={cn(
              "grid gap-2",
              mediaItems.length === 1 ? "grid-cols-1" :
              mediaItems.length === 2 ? "grid-cols-2" : "grid-cols-3"
            )}>
              {mediaItems.map((m, i) => (
                <div key={i} className="relative aspect-square rounded-xl overflow-hidden bg-muted group">
                  <img
                    src={m.thumbUrl || m.url}
                    className="w-full h-full object-cover"
                    alt=""
                    onError={e => {
                      // Fallback for existing URLs that fail to load as img
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                  {m.type === "video" && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <Play size={24} className="text-white drop-shadow-lg" />
                    </div>
                  )}
                  {m.existingUrl && (
                    <div className="absolute top-1 left-1 bg-black/60 rounded-full px-1.5 py-0.5 text-[10px] text-white font-medium">
                      saved
                    </div>
                  )}
                  <button
                    onClick={() => removeMedia(i)}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 active:opacity-100 transition-opacity"
                  >
                    <X size={12} className="text-white" />
                  </button>
                </div>
              ))}
              {mediaItems.length < 10 && (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="aspect-square rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-1 text-muted-foreground hover:bg-muted/50 transition-colors"
                >
                  <ImageIcon size={22} />
                  <span className="text-xs">Add more</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Hidden file input */}
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={handleAddMedia}
        />

        {/* Options list */}
        <div className="mx-4 my-3 bg-card border border-border rounded-2xl overflow-hidden divide-y divide-border">
          {OPTIONS.map(opt => (
            <button
              key={opt.key}
              onClick={opt.action}
              className="flex items-center gap-4 px-4 py-3.5 w-full text-left hover:bg-muted/50 active:bg-muted/80 transition-colors"
            >
              <div className={cn(
                "w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0",
                opt.key === "audience"
                  ? `${(opt as any).audienceColor === "text-green-500" ? "bg-green-500" : (opt as any).audienceColor === "text-blue-500" ? "bg-blue-500" : "bg-gray-500"}`
                  : "embr-gradient"
              )}>
                <opt.icon size={16} className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm">{opt.label}</p>
                <p className={cn(
                  "text-xs truncate",
                  (opt as any).active ? "text-primary font-medium" : "text-muted-foreground"
                )}>
                  {opt.sub}
                </p>
              </div>
              {(opt as any).badge && (
                <span className="w-5 h-5 rounded-full embr-gradient text-white text-[10px] font-bold flex items-center justify-center">
                  {(opt as any).badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Edit mode notice */}
        {isEditMode && (
          <div className="mx-4 mb-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 flex items-start gap-2">
            <Pencil size={14} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-amber-700 dark:text-amber-400">
              You're editing an existing post. Existing media is preserved unless you remove it. Likes and comments are kept.
            </p>
          </div>
        )}
      </div>

      {/* ── Audience Sheet ─────────────────────────────────────────── */}
      {activeSheet === "audience" && (
        <Sheet title="Who can see this?" onClose={() => setActiveSheet(null)}>
          <p className="text-sm text-muted-foreground mb-4">
            Choose who you want to share this post with.
          </p>
          <div className="space-y-3">
            {AUDIENCE_OPTIONS.map(opt => {
              const isSelected = visibility === opt.key;
              return (
                <button
                  key={opt.key}
                  onClick={() => { setVisibility(opt.key); setActiveSheet(null); }}
                  className={cn(
                    "flex items-center gap-4 w-full p-4 rounded-2xl border-2 text-left transition-all",
                    isSelected
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border hover:bg-muted/50"
                  )}
                >
                  {/* Icon circle */}
                  <div className={cn(
                    "w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0",
                    opt.key === "public" ? "bg-green-500" :
                    opt.key === "followers" ? "bg-blue-500" : "bg-gray-400"
                  )}>
                    <opt.icon size={22} className="text-white" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-base">{opt.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{opt.sub}</p>
                  </div>

                  {isSelected ? (
                    <CheckCircle2 size={22} className="text-primary flex-shrink-0" />
                  ) : (
                    <div className="w-5 h-5 rounded-full border-2 border-border flex-shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Visual summary */}
          <div className="mt-4 p-3 rounded-xl bg-muted/60 flex items-center gap-2">
            <Eye size={15} className="text-muted-foreground flex-shrink-0" />
            <p className="text-xs text-muted-foreground">
              {visibility === "public" && "🌍 This post will be visible to everyone on embr"}
              {visibility === "followers" && "👥 Only mutual followers will see this post"}
              {visibility === "private" && "🔒 Only you can see this post — it's fully private"}
            </p>
          </div>
        </Sheet>
      )}

      {/* ── Feeling Sheet ──────────────────────────────────────────── */}
      {activeSheet === "feeling" && (
        <Sheet title="Feeling / Activity" onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-3 gap-3">
            {FEELINGS.map(f => (
              <button
                key={f.label}
                onClick={() => { setFeeling(f); setActiveSheet(null); }}
                className={cn(
                  "flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all",
                  feeling?.label === f.label
                    ? "border-primary bg-primary/10"
                    : "border-border bg-muted/40 hover:bg-muted"
                )}
              >
                <span className="text-2xl">{f.emoji}</span>
                <span className="text-xs font-medium capitalize">{f.label}</span>
                {feeling?.label === f.label && <CheckCircle2 size={12} className="text-primary" />}
              </button>
            ))}
          </div>
          {feeling && (
            <button
              onClick={() => { setFeeling(null); setActiveSheet(null); }}
              className="w-full mt-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground"
            >
              Remove feeling
            </button>
          )}
        </Sheet>
      )}

      {/* ── Location Sheet ─────────────────────────────────────────── */}
      {activeSheet === "location" && (
        <Sheet title="Check In" onClose={() => setActiveSheet(null)}>
          <div className="flex items-center gap-2 bg-muted rounded-xl px-3 py-2 mb-3">
            <Search size={16} className="text-muted-foreground" />
            <input
              type="text"
              placeholder="Search location…"
              value={locationQuery}
              onChange={e => setLocationQuery(e.target.value)}
              className="flex-1 bg-transparent focus:outline-none text-sm placeholder:text-muted-foreground"
              autoFocus
            />
          </div>
          {locationSuggestions.map(loc => (
            <button
              key={loc}
              onClick={() => { setLocation(loc); setLocationQuery(""); setActiveSheet(null); }}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl hover:bg-muted text-left"
            >
              <MapPin size={16} className="text-primary" />
              <span className="text-sm">{loc}</span>
            </button>
          ))}
          {locationQuery && !locationSuggestions.length && (
            <button
              onClick={() => { setLocation(locationQuery); setLocationQuery(""); setActiveSheet(null); }}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl bg-primary/10 text-left mt-1"
            >
              <MapPin size={16} className="text-primary" />
              <span className="text-sm font-medium text-primary">Use "{locationQuery}"</span>
            </button>
          )}
          {location && (
            <button
              onClick={() => { setLocation(""); setActiveSheet(null); }}
              className="w-full mt-3 py-2.5 rounded-xl border border-border text-sm text-muted-foreground"
            >
              Remove location
            </button>
          )}
        </Sheet>
      )}

      {/* ── Tag People Sheet ───────────────────────────────────────── */}
      {activeSheet === "people" && (
        <Sheet title="Tag People" onClose={() => setActiveSheet(null)}>
          <div className="flex items-center gap-2 bg-muted rounded-xl px-3 py-2 mb-3">
            <Search size={16} className="text-muted-foreground" />
            <input
              type="text"
              placeholder="Search people…"
              value={userQuery}
              onChange={e => setUserQuery(e.target.value)}
              className="flex-1 bg-transparent focus:outline-none text-sm placeholder:text-muted-foreground"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
            {userResults.map(u => {
              const isTagged = taggedUsers.some(t => t.id === u.id);
              return (
                <button
                  key={u.id}
                  onClick={() => {
                    if (isTagged) setTaggedUsers(prev => prev.filter(t => t.id !== u.id));
                    else setTaggedUsers(prev => [...prev, u]);
                  }}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors",
                    isTagged ? "bg-primary/10" : "hover:bg-muted"
                  )}
                >
                  <div className="w-9 h-9 rounded-full overflow-hidden bg-muted flex-shrink-0">
                    {u.avatar_url
                      ? <img src={u.avatar_url} className="w-full h-full object-cover" alt="" />
                      : <div className="w-full h-full embr-gradient flex items-center justify-center">
                          <span className="text-white text-sm font-bold">{u.display_name[0]}</span>
                        </div>
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">{u.display_name}</p>
                    <p className="text-xs text-muted-foreground">@{u.username}</p>
                  </div>
                  {isTagged && <CheckCircle2 size={18} className="text-primary flex-shrink-0" />}
                </button>
              );
            })}
          </div>
          {taggedUsers.length > 0 && (
            <button
              onClick={() => setActiveSheet(null)}
              className="w-full mt-3 py-3 rounded-xl embr-gradient text-white font-semibold text-sm"
            >
              Done — {taggedUsers.length} tagged
            </button>
          )}
        </Sheet>
      )}

      {/* ── Song Sheet ─────────────────────────────────────────────── */}
      {activeSheet === "song" && (
        <Sheet title="Add Song" onClose={() => setActiveSheet(null)}>
          <div className="flex items-center gap-2 bg-muted rounded-xl px-3 py-2 mb-4">
            <Search size={16} className="text-muted-foreground" />
            <input
              type="text"
              placeholder="Search songs…"
              value={songQuery}
              onChange={e => setSongQuery(e.target.value)}
              className="flex-1 bg-transparent focus:outline-none text-sm placeholder:text-muted-foreground"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
            {songResults.map(s => (
              <button
                key={s.trackId}
                onClick={() => {
                  setSong({ title: s.trackName, artist: s.artistName, previewUrl: s.previewUrl || null, artworkUrl: s.artworkUrl100 || null });
                  setActiveSheet(null);
                }}
                className={cn(
                  "flex items-center gap-3 p-2 rounded-xl text-left transition-colors",
                  song?.title === s.trackName ? "bg-primary/10" : "hover:bg-muted"
                )}
              >
                <img src={s.artworkUrl60} className="w-12 h-12 rounded-lg object-cover flex-shrink-0" alt="" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{s.trackName}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.artistName}</p>
                </div>
                {s.previewUrl && (
                  <button
                    onClick={e => { e.stopPropagation(); new Audio(s.previewUrl).play(); }}
                    className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0"
                  >
                    <Play size={14} className="text-muted-foreground" />
                  </button>
                )}
              </button>
            ))}
          </div>
          {song && (
            <button
              onClick={() => { setSong(null); setActiveSheet(null); }}
              className="w-full mt-3 py-2.5 rounded-xl border border-border text-sm text-muted-foreground"
            >
              Remove song
            </button>
          )}
        </Sheet>
      )}

      {/* ── Theme Sheet ────────────────────────────────────────────── */}
      {activeSheet === "theme" && (
        <Sheet title="Post Theme" onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-3 gap-3">
            {THEMES.map(t => (
              <button
                key={t.label}
                onClick={() => { setTheme(t); setActiveSheet(null); }}
                className={cn(
                  "aspect-square rounded-xl border-2 overflow-hidden flex items-center justify-center transition-all",
                  theme.label === t.label ? "border-primary ring-2 ring-primary/30" : "border-border"
                )}
              >
                {t.color
                  ? <div className="w-full h-full" style={{ background: t.color }} />
                  : <span className="text-xs text-muted-foreground">None</span>
                }
              </button>
            ))}
          </div>
          {theme.label !== "None" && (
            <button
              onClick={() => { setTheme(THEMES[0]); setActiveSheet(null); }}
              className="w-full mt-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground"
            >
              Remove theme
            </button>
          )}
        </Sheet>
      )}
    </div>
  );
}

// ── Sheet overlay ──────────────────────────────────────────────────────────
function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full bg-card rounded-t-3xl shadow-2xl p-5 max-h-[85vh] overflow-y-auto">
        <div className="w-10 h-1 rounded-full bg-muted mx-auto mb-4" />
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-lg">{title}</h3>
          <button
            onClick={onClose}
            className="text-muted-foreground w-8 h-8 rounded-full bg-muted flex items-center justify-center"
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
