import { useState, useRef, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Image as ImageIcon, Video, Smile, MapPin, Users, Music, Hash, Palette, X, Globe, Lock, UserCheck, Search, Play } from "lucide-react";
import { toast } from "sonner";
import { cn, compressImage, generateVideoThumbnail, dataURLtoBlob } from "@/lib/utils";

const FEELINGS = [
  { emoji: "😊", label: "happy" }, { emoji: "😔", label: "sad" }, { emoji: "😍", label: "in love" },
  { emoji: "🎉", label: "celebrating" }, { emoji: "😴", label: "tired" }, { emoji: "🤔", label: "thoughtful" },
  { emoji: "😤", label: "frustrated" }, { emoji: "🥳", label: "excited" }, { emoji: "😌", label: "calm" },
  { emoji: "🙏", label: "grateful" }, { emoji: "💪", label: "motivated" }, { emoji: "🤗", label: "blessed" },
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

const VISIBILITIES = [
  { key: "public", icon: Globe, label: "Public" },
  { key: "followers", icon: UserCheck, label: "Friends" },
  { key: "private", icon: Lock, label: "Only me" },
];

export default function CreatePostPage() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const initType = new URLSearchParams(search).get("type");
  const { user, profile } = useAuth();

  const [text, setText] = useState("");
  const [mediaFiles, setMediaFiles] = useState<{ url: string; type: "image" | "video"; thumbUrl?: string }[]>([]);
  const [visibility, setVisibility] = useState<"public" | "followers" | "private">("public");
  const [feeling, setFeeling] = useState<{ emoji: string; label: string } | null>(null);
  const [location, setLocation] = useState("");
  const [locationSuggestions, setLocationSuggestions] = useState<string[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<any[]>([]);
  const [song, setSong] = useState<{ title: string; artist: string; previewUrl: string | null; artworkUrl: string | null } | null>(null);
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [theme, setTheme] = useState(THEMES[0]);
  const [activeSheet, setActiveSheet] = useState<string | null>(initType === "feeling" ? "feeling" : null);
  const [songQuery, setSongQuery] = useState("");
  const [songResults, setSongResults] = useState<any[]>([]);
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState<any[]>([]);
  const [locationQuery, setLocationQuery] = useState("");
  const [posting, setPosting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  const handleAddMedia = async (e: React.ChangeEvent<HTMLInputElement>, type: "image" | "video") => {
    const files = Array.from(e.target.files || []);
    if (mediaFiles.length + files.length > 10) { toast.error("Max 10 media files"); return; }

    for (const file of files) {
      if (type === "image") {
        const compressed = await compressImage(file);
        setMediaFiles(prev => [...prev, { url: compressed, type: "image" }]);
      } else {
        if (file.size > 50 * 1024 * 1024) { toast.error("Video max 50MB"); continue; }
        const url = URL.createObjectURL(file);
        const thumb = await generateVideoThumbnail(file);
        setMediaFiles(prev => [...prev, { url, type: "video", thumbUrl: thumb }]);
      }
    }
  };

  const searchSongs = async (q: string) => {
    if (!q.trim()) { setSongResults([]); return; }
    try {
      const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=15`);
      const data = await res.json();
      setSongResults(data.results || []);
    } catch { setSongResults([]); }
  };

  useEffect(() => {
    const t = setTimeout(() => { if (songQuery) searchSongs(songQuery); }, 400);
    return () => clearTimeout(t);
  }, [songQuery]);

  const searchUsers = async (q: string) => {
    if (!q.trim()) { setUserResults([]); return; }
    const { data } = await supabase.from("profiles").select("id, username, display_name, avatar_url").or(`username.ilike.%${q}%,display_name.ilike.%${q}%`).neq("id", user?.id || "").limit(20);
    setUserResults(data || []);
  };

  useEffect(() => {
    const t = setTimeout(() => { if (userQuery) searchUsers(userQuery); }, 400);
    return () => clearTimeout(t);
  }, [userQuery]);

  const suggestLocations = (q: string) => {
    const common = ["New York, USA", "London, UK", "Paris, France", "Tokyo, Japan", "Sydney, Australia", "Dubai, UAE", "Berlin, Germany", "Toronto, Canada", "Barcelona, Spain", "Bali, Indonesia"];
    if (!q.trim()) { setLocationSuggestions([]); return; }
    setLocationSuggestions(common.filter(l => l.toLowerCase().includes(q.toLowerCase())).slice(0, 5));
  };

  useEffect(() => { suggestLocations(locationQuery); }, [locationQuery]);

  // Extract hashtags from text
  useEffect(() => {
    const tags = (text.match(/#(\w+)/g) || []).map(t => t.slice(1));
    setHashtags([...new Set(tags)]);
  }, [text]);

  const uploadMedia = async (item: typeof mediaFiles[0]): Promise<{ url: string; thumbUrl?: string }> => {
    const ext = item.type === "image" ? "jpg" : "mp4";
    const path = `posts/${user!.id}/${Date.now()}.${ext}`;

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

      // Upload thumbnail
      let thumbUrl: string | undefined;
      if (item.thumbUrl) {
        const thumbPath = `posts/${user!.id}/${Date.now()}_thumb.jpg`;
        const thumbBlob = dataURLtoBlob(item.thumbUrl);
        const { error: te } = await supabase.storage.from("media").upload(thumbPath, thumbBlob, { contentType: "image/jpeg" });
        if (!te) thumbUrl = supabase.storage.from("media").getPublicUrl(thumbPath).data.publicUrl;
      }
      return { url: publicUrl, thumbUrl };
    }
  };

  const handleShare = async () => {
    if (!user) return;
    if (!text.trim() && mediaFiles.length === 0) { toast.error("Add some content first!"); return; }
    setPosting(true);
    toast("Uploading...");

    try {
      // Upload all media
      const uploadedMedia = await Promise.all(mediaFiles.map(uploadMedia));
      const mediaUrls = uploadedMedia.map(m => m.url);
      const thumbnailUrl = uploadedMedia.find(m => m.thumbUrl)?.thumbUrl || null;
      const contentType = mediaFiles.length > 0 ? (mediaFiles[0].type === "video" ? "video" : "image") : "text";

      const { error } = await supabase.from("posts").insert({
        user_id: user.id,
        text_content: text || null,
        media_urls: mediaUrls,
        media_type: mediaFiles.length > 0 ? mediaFiles[0].type : null,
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
        views_count: 0,
      });

      if (error) throw error;
      toast.success("Post shared! 🔥");
      navigate("/");
    } catch (err: any) {
      toast.error(err.message || "Failed to post");
    } finally {
      setPosting(false);
    }
  };

  const OPTIONS = [
    { key: "media", icon: ImageIcon, label: "Photo/Video", sub: "Add from gallery or camera", action: () => fileRef.current?.click() },
    { key: "feeling", icon: Smile, label: "Feeling/Activity", sub: "How are you feeling?", action: () => setActiveSheet("feeling") },
    { key: "location", icon: MapPin, label: "Add Location", sub: "Tag your location", action: () => setActiveSheet("location") },
    { key: "people", icon: Users, label: "Tag People", sub: "Who are you with?", action: () => setActiveSheet("people") },
    { key: "song", icon: Music, label: "Add Song", sub: "Add music to your post", action: () => setActiveSheet("song") },
    { key: "hashtags", icon: Hash, label: "Add Hashtags", sub: "Reach more people", action: () => {} },
    { key: "theme", icon: Palette, label: "Post Theme", sub: theme.label === "None" ? "None" : theme.label, action: () => setActiveSheet("theme") },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="embr-gradient px-4 pt-12 pb-4 flex items-center justify-between flex-shrink-0">
        <button onClick={() => navigate(-1 as any)} className="text-white"><ArrowLeft size={22} /></button>
        <h1 className="text-white font-bold text-lg">Create Post</h1>
        <button
          onClick={handleShare}
          disabled={posting || (!text.trim() && mediaFiles.length === 0)}
          className="px-5 py-1.5 rounded-full bg-white/20 text-white font-semibold text-sm disabled:opacity-40"
        >
          {posting ? "..." : "Share"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Author + visibility */}
        <div className="flex items-center gap-3 px-4 py-3 bg-card border-b border-border">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-muted flex-shrink-0">
            {profile?.avatar_url
              ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt="" />
              : <div className="w-full h-full embr-gradient flex items-center justify-center"><span className="text-white font-bold">{(profile?.display_name || "U")[0]}</span></div>
            }
          </div>
          <div>
            <p className="font-semibold text-sm">{profile?.display_name}</p>
            <div className="flex">
              <select
                value={visibility}
                onChange={e => setVisibility(e.target.value as any)}
                className="text-xs bg-muted rounded-full px-2 py-0.5 border-none focus:outline-none text-muted-foreground"
              >
                <option value="public">🌍 Public</option>
                <option value="followers">👥 Friends</option>
                <option value="private">🔒 Only me</option>
              </select>
            </div>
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
                className="bg-transparent text-white placeholder:text-white/60 text-xl font-bold text-center w-full focus:outline-none resize-none text-shadow"
                rows={4}
              />
            </div>
          ) : (
            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="What's on your mind?"
              className="w-full bg-transparent focus:outline-none text-foreground placeholder:text-muted-foreground resize-none text-sm leading-relaxed"
              rows={4}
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

        {/* Media preview */}
        {mediaFiles.length > 0 && (
          <div className="px-4 py-3 bg-card border-b border-border">
            <div className={cn("grid gap-2", mediaFiles.length === 1 ? "grid-cols-1" : mediaFiles.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
              {mediaFiles.map((m, i) => (
                <div key={i} className="relative aspect-square rounded-xl overflow-hidden bg-muted">
                  <img src={m.thumbUrl || m.url} className="w-full h-full object-cover" alt="" />
                  {m.type === "video" && <div className="absolute inset-0 flex items-center justify-center"><Play size={24} className="text-white drop-shadow" /></div>}
                  <button onClick={() => setMediaFiles(prev => prev.filter((_, j) => j !== i))} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center">
                    <X size={12} className="text-white" />
                  </button>
                </div>
              ))}
              {mediaFiles.length < 10 && (
                <button onClick={() => fileRef.current?.click()} className="aspect-square rounded-xl border-2 border-dashed border-border flex items-center justify-center text-muted-foreground">
                  <ImageIcon size={24} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Hidden file inputs */}
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={e => {
          const files = Array.from(e.target.files || []);
          files.forEach(f => handleAddMedia({ target: { files: [f] as any } } as any, f.type.startsWith("video") ? "video" : "image"));
        }} />

        {/* Options list */}
        <div className="mx-4 my-3 bg-card border border-border rounded-2xl overflow-hidden divide-y divide-border">
          {OPTIONS.map(opt => (
            <button key={opt.key} onClick={opt.action} className="flex items-center gap-4 px-4 py-4 w-full text-left hover:bg-muted/50 transition-colors">
              <div className="w-9 h-9 rounded-full embr-gradient flex items-center justify-center flex-shrink-0">
                <opt.icon size={16} className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm">{opt.label}</p>
                <p className="text-xs text-muted-foreground truncate">{opt.sub}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Feeling Sheet */}
      {activeSheet === "feeling" && (
        <Sheet title="Feeling / Activity" onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-3 gap-3">
            {FEELINGS.map(f => (
              <button key={f.label} onClick={() => { setFeeling(f); setActiveSheet(null); }}
                className={cn("flex flex-col items-center gap-1 p-3 rounded-xl border", feeling?.label === f.label ? "border-primary bg-primary/10" : "border-border bg-muted/50")}>
                <span className="text-2xl">{f.emoji}</span>
                <span className="text-xs font-medium capitalize">{f.label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {/* Location Sheet */}
      {activeSheet === "location" && (
        <Sheet title="Add Location" onClose={() => setActiveSheet(null)}>
          <input
            type="text"
            placeholder="Search location..."
            value={locationQuery}
            onChange={e => setLocationQuery(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-border bg-muted focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm mb-3"
            autoFocus
          />
          {locationSuggestions.map(loc => (
            <button key={loc} onClick={() => { setLocation(loc); setLocationQuery(""); setActiveSheet(null); }}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl hover:bg-muted text-left">
              <MapPin size={16} className="text-primary" />
              <span className="text-sm">{loc}</span>
            </button>
          ))}
        </Sheet>
      )}

      {/* Tag People Sheet */}
      {activeSheet === "people" && (
        <Sheet title="Tag People" onClose={() => setActiveSheet(null)}>
          <input
            type="text"
            placeholder="Search people..."
            value={userQuery}
            onChange={e => setUserQuery(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-border bg-muted focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm mb-3"
            autoFocus
          />
          {userResults.map(u => {
            const isTagged = taggedUsers.some(t => t.id === u.id);
            return (
              <button key={u.id} onClick={() => {
                if (isTagged) setTaggedUsers(prev => prev.filter(t => t.id !== u.id));
                else setTaggedUsers(prev => [...prev, u]);
              }} className={cn("flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-left mb-1", isTagged ? "bg-primary/10" : "hover:bg-muted")}>
                <div className="w-9 h-9 rounded-full overflow-hidden bg-muted">
                  {u.avatar_url ? <img src={u.avatar_url} className="w-full h-full object-cover" alt="" /> : <div className="w-full h-full embr-gradient flex items-center justify-center"><span className="text-white text-sm font-bold">{u.display_name[0]}</span></div>}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold">{u.display_name}</p>
                  <p className="text-xs text-muted-foreground">@{u.username}</p>
                </div>
                {isTagged && <span className="text-primary text-sm">✓</span>}
              </button>
            );
          })}
          {taggedUsers.length > 0 && (
            <button onClick={() => setActiveSheet(null)} className="w-full mt-3 py-3 rounded-xl embr-gradient text-white font-semibold text-sm">
              Done ({taggedUsers.length} tagged)
            </button>
          )}
        </Sheet>
      )}

      {/* Song Sheet */}
      {activeSheet === "song" && (
        <Sheet title="Add Song" onClose={() => setActiveSheet(null)}>
          <div className="flex items-center gap-2 bg-muted rounded-xl px-3 py-2 mb-4">
            <Search size={16} className="text-muted-foreground" />
            <input
              type="text"
              placeholder="Search songs..."
              value={songQuery}
              onChange={e => setSongQuery(e.target.value)}
              className="flex-1 bg-transparent focus:outline-none text-sm placeholder:text-muted-foreground"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
            {songResults.map(s => (
              <button key={s.trackId} onClick={() => { setSong({ title: s.trackName, artist: s.artistName, previewUrl: s.previewUrl || null, artworkUrl: s.artworkUrl100 || null }); setActiveSheet(null); }}
                className={cn("flex items-center gap-3 p-2 rounded-xl text-left", song?.title === s.trackName ? "bg-primary/10" : "hover:bg-muted")}>
                <img src={s.artworkUrl60} className="w-12 h-12 rounded-lg object-cover" alt="" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{s.trackName}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.artistName}</p>
                </div>
                {s.previewUrl && <button onClick={e => { e.stopPropagation(); new Audio(s.previewUrl).play(); }} className="text-muted-foreground"><Play size={16} /></button>}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {/* Theme Sheet */}
      {activeSheet === "theme" && (
        <Sheet title="Post Theme" onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-3 gap-3">
            {THEMES.map(t => (
              <button key={t.label} onClick={() => { setTheme(t); setActiveSheet(null); }}
                className={cn("aspect-square rounded-xl border-2 overflow-hidden flex items-center justify-center", theme.label === t.label ? "border-primary" : "border-border")}>
                {t.color
                  ? <div className="w-full h-full" style={{ background: t.color }} />
                  : <span className="text-xs text-muted-foreground">None</span>
                }
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full bg-card rounded-t-3xl shadow-2xl p-5 max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-lg">{title}</h3>
          <button onClick={onClose} className="text-muted-foreground w-8 h-8 rounded-full bg-muted flex items-center justify-center">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
