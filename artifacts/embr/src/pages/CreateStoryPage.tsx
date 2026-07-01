import { useState, useRef, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import {
  X, Type, Palette, Smile, Music, Image as ImageIcon, Video,
  ChevronRight, Check, CheckCircle2, Globe, Users, Lock, UserCheck,
  Search, Trash2, Play, Pause, ChevronsLeft, ChevronsRight,
} from "lucide-react";
import { toast } from "sonner";
import { cn, compressImage, generateVideoThumbnail, dataURLtoBlob } from "@/lib/utils";

// ── Types ────────────────────────────────────────────────────────────
interface TextLayer {
  id: string;
  text: string;
  font: string;
  color: string;
  bgColor: string;
  x: number; // % of canvas width
  y: number; // % of canvas height
  scale: number;
}

type Privacy = "public" | "friends" | "specific";

// ── Constants ────────────────────────────────────────────────────────
const FONTS = [
  "Arial", "Georgia", "Impact", "Verdana", "Trebuchet MS",
  "Courier New", "Palatino", "Tahoma", "Comic Sans MS", "Times New Roman",
];

const TEXT_COLORS = [
  "#FFFFFF", "#000000", "#FF4566", "#FF8C42", "#FFD700",
  "#00E676", "#00BCD4", "#2196F3", "#E91E63", "#9C27B0",
];

const BG_PALETTE = [
  "transparent",
  "linear-gradient(135deg,#FF4566,#FF8C42)",
  "linear-gradient(135deg,#1877F2,#0D47A1)",
  "linear-gradient(135deg,#8B008B,#E91E63)",
  "linear-gradient(135deg,#FF8C00,#FFD700)",
  "linear-gradient(135deg,#228B22,#00E676)",
  "linear-gradient(135deg,#FF6347,#FF4040)",
  "linear-gradient(135deg,#191970,#3F51B5)",
  "linear-gradient(135deg,#000000,#434343)",
  "linear-gradient(135deg,#F8BBD0,#E91E63)",
  "#FFFFFF", "#F44336", "#E91E63", "#9C27B0",
  "#3F51B5", "#2196F3", "#00BCD4", "#4CAF50",
  "#FFEB3B", "#FF9800", "#795548", "#607D8B",
];

const STICKERS = ["😂","❤️","🔥","👑","✨","🎉","💯","🙌","😍","🥳","💪","🤩","😎","🌈","🦋","🌸","⚡","🎵","🍀","🌟"];

const MAX_VIDEO_SECONDS = 120;

// ── Component ────────────────────────────────────────────────────────
export default function CreateStoryPage() {
  const [, navigate] = useLocation();
  const { user, profile } = useAuth();

  // Canvas background
  const [bgPaint, setBgPaint] = useState("linear-gradient(135deg,#FF4566,#FF8C42)");

  // Media
  const [media, setMedia] = useState<{ url: string; type: "image" | "video"; thumb?: string; duration?: number } | null>(null);
  const [mediaFit, setMediaFit] = useState<"contain" | "cover">("contain");

  // Text layers
  const [layers, setLayers] = useState<TextLayer[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Text editing mode
  const [addingText, setAddingText] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [draftFont, setDraftFont] = useState("Arial");
  const [draftColor, setDraftColor] = useState("#FFFFFF");
  const [draftBgColor, setDraftBgColor] = useState("transparent");

  // Video trim
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(MAX_VIDEO_SECONDS);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Song
  const [song, setSong] = useState<{ title: string; artist: string; previewUrl: string | null } | null>(null);
  const [songQuery, setSongQuery] = useState("");
  const [songResults, setSongResults] = useState<any[]>([]);

  // Privacy
  const [privacy, setPrivacy] = useState<Privacy>("public");
  const [visibleToUser, setVisibleToUser] = useState<any | null>(null);
  const [hideFromIds, setHideFromIds] = useState<string[]>([]);
  const [followers, setFollowers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState<any[]>([]);

  // Active sheet
  const [sheet, setSheet] = useState<string | null>(null);

  // Drag state
  const dragRef = useRef<{ id: string; startX: number; startY: number; initLayerX: number; initLayerY: number } | null>(null);
  const pinchRef = useRef<{ id: string; initDist: number; initScale: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // File inputs
  const imgRef = useRef<HTMLInputElement>(null);
  const vidRef = useRef<HTMLInputElement>(null);

  const [posting, setPosting] = useState(false);

  // ── Video controls ─────────────────────────────────────────────
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !media || media.type !== "video") return;
    vid.currentTime = trimStart;
    const onTimeUpdate = () => {
      if (vid.currentTime >= trimEnd) {
        vid.pause();
        vid.currentTime = trimStart;
        setVideoPlaying(false);
      }
    };
    vid.addEventListener("timeupdate", onTimeUpdate);
    return () => vid.removeEventListener("timeupdate", onTimeUpdate);
  }, [media, trimStart, trimEnd]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (videoPlaying) {
      vid.pause();
      setVideoPlaying(false);
    } else {
      if (vid.currentTime >= trimEnd) vid.currentTime = trimStart;
      vid.play();
      setVideoPlaying(true);
    }
  };

  // ── Media pick ─────────────────────────────────────────────────
  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImage(file, 1080, 0.85);
    const thumb = await generateVideoThumbnail(new File([dataURLtoBlob(compressed)], "img.jpg")).catch(() => compressed);
    setMedia({ url: compressed, type: "image", thumb });
    e.target.value = "";
  };

  const handleVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 100 * 1024 * 1024) { toast.error("Video max 100MB"); return; }
    const url = URL.createObjectURL(file);
    const thumb = await generateVideoThumbnail(file).catch(() => "");
    // Get duration
    const vid = document.createElement("video");
    vid.src = url;
    vid.onloadedmetadata = () => {
      const dur = Math.min(vid.duration, MAX_VIDEO_SECONDS + 60); // allow some extra
      setMedia({ url, type: "video", thumb, duration: dur });
      setTrimStart(0);
      setTrimEnd(Math.min(dur, MAX_VIDEO_SECONDS));
    };
    e.target.value = "";
  };

  // ── Text layer interactions ────────────────────────────────────
  const addLayer = () => {
    if (!draftText.trim()) return;
    const newLayer: TextLayer = {
      id: Date.now().toString(),
      text: draftText,
      font: draftFont,
      color: draftColor,
      bgColor: draftBgColor,
      x: 50, y: 50,
      scale: 1,
    };
    setLayers(prev => [...prev, newLayer]);
    setActiveId(newLayer.id);
    setDraftText("");
    setAddingText(false);
  };

  const deleteActiveLayer = () => {
    if (!activeId) return;
    setLayers(prev => prev.filter(l => l.id !== activeId));
    setActiveId(null);
  };

  const updateLayer = (id: string, patch: Partial<TextLayer>) => {
    setLayers(prev => prev.map(l => l.id === id ? { ...l, ...patch } : l));
  };

  // Touch drag for text layers
  const onLayerTouchStart = (e: React.TouchEvent, id: string) => {
    e.stopPropagation();
    setActiveId(id);
    if (e.touches.length === 2) {
      // Pinch start
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const layer = layers.find(l => l.id === id)!;
      pinchRef.current = { id, initDist: d, initScale: layer.scale };
      dragRef.current = null;
      return;
    }
    const layer = layers.find(l => l.id === id)!;
    dragRef.current = {
      id,
      startX: e.touches[0].clientX,
      startY: e.touches[0].clientY,
      initLayerX: layer.x,
      initLayerY: layer.y,
    };
    pinchRef.current = null;
  };

  const onCanvasTouchMove = (e: React.TouchEvent) => {
    // Pinch
    if (e.touches.length === 2 && pinchRef.current) {
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const newScale = Math.max(0.5, Math.min(4, pinchRef.current.initScale * (d / pinchRef.current.initDist)));
      updateLayer(pinchRef.current.id, { scale: newScale });
      return;
    }
    // Drag
    if (!dragRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = ((e.touches[0].clientX - dragRef.current.startX) / rect.width) * 100;
    const dy = ((e.touches[0].clientY - dragRef.current.startY) / rect.height) * 100;
    updateLayer(dragRef.current.id, {
      x: Math.max(5, Math.min(95, dragRef.current.initLayerX + dx)),
      y: Math.max(5, Math.min(95, dragRef.current.initLayerY + dy)),
    });
  };

  const onCanvasTouchEnd = () => {
    dragRef.current = null;
    pinchRef.current = null;
  };

  // ── Song search ────────────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(async () => {
      if (!songQuery.trim()) { setSongResults([]); return; }
      try {
        const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(songQuery)}&media=music&limit=15`);
        const d = await r.json();
        setSongResults(d.results || []);
      } catch { setSongResults([]); }
    }, 400);
    return () => clearTimeout(t);
  }, [songQuery]);

  // ── User search for "share with" ──────────────────────────────
  useEffect(() => {
    const t = setTimeout(async () => {
      if (!userSearch.trim()) { setUserResults([]); return; }
      const { data } = await supabase.from("profiles")
        .select("id, username, display_name, avatar_url")
        .or(`username.ilike.%${userSearch}%,display_name.ilike.%${userSearch}%`)
        .neq("id", user?.id || "")
        .limit(20);
      setUserResults(data || []);
    }, 400);
    return () => clearTimeout(t);
  }, [userSearch, user?.id]);

  // Load followers for "hide from"
  useEffect(() => {
    if (!user) return;
    supabase.from("follows")
      .select("follower_id, profiles!follower_id(id, username, display_name, avatar_url)")
      .eq("following_id", user.id)
      .then(({ data }) => {
        setFollowers(data?.map(f => (f.profiles as any)) || []);
      });
  }, [user]);

  // ── Upload + publish ───────────────────────────────────────────
  const handleShare = async () => {
    if (!user) return;
    if (!media && layers.length === 0) { toast.error("Add a photo, video, or text"); return; }
    setPosting(true);
    toast("Sharing story…");

    try {
      let mediaUrl = "";
      let thumbUrl = "";

      if (media) {
        const ext = media.type === "video" ? "mp4" : "jpg";
        const path = `stories/${user.id}/${Date.now()}.${ext}`;

        if (media.type === "image") {
          const blob = dataURLtoBlob(media.url);
          await supabase.storage.from("media").upload(path, blob, { contentType: "image/jpeg" });
        } else {
          const res = await fetch(media.url);
          const blob = await res.blob();
          await supabase.storage.from("media").upload(path, blob, { contentType: "video/mp4" });
          if (media.thumb) {
            const tp = `stories/${user.id}/${Date.now()}_thumb.jpg`;
            const tb = dataURLtoBlob(media.thumb);
            const { error: te } = await supabase.storage.from("media").upload(tp, tb, { contentType: "image/jpeg" });
            if (!te) thumbUrl = supabase.storage.from("media").getPublicUrl(tp).data.publicUrl;
          }
        }
        mediaUrl = supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
      }

      const { error } = await supabase.from("stories").insert({
        user_id: user.id,
        media_url: mediaUrl || "text-only",
        media_type: media?.type || "image",
        thumbnail_url: thumbUrl || null,
        bg_color: bgPaint,
        text_layers: JSON.stringify(layers),
        song_title: song?.title || null,
        song_artist: song?.artist || null,
        song_preview_url: song?.previewUrl || null,
        visibility: privacy,
        visible_to_user_id: privacy === "specific" ? visibleToUser?.id || null : null,
        hide_from_ids: hideFromIds,
        trim_start: media?.type === "video" ? trimStart : null,
        trim_end: media?.type === "video" ? trimEnd : null,
        duration: media?.duration || null,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });

      if (error) throw error;
      toast.success("Story shared! 🔥");
      navigate("/");
    } catch (err: any) {
      toast.error(err.message || "Failed to share");
    } finally {
      setPosting(false);
    }
  };

  const activeLayer = layers.find(l => l.id === activeId);
  const privacyLabel = privacy === "public" ? "Everyone" : privacy === "friends" ? "Friends" : visibleToUser ? `@${visibleToUser.username}` : "Specific";

  const trimDuration = Math.max(0, trimEnd - trimStart);
  const videoDuration = media?.duration || MAX_VIDEO_SECONDS;

  return (
    <div className="min-h-screen bg-black flex flex-col select-none">
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 pt-12 pb-3 z-30 absolute top-0 left-0 right-0">
        <button onClick={() => navigate(-1 as any)} className="w-9 h-9 rounded-full bg-black/40 flex items-center justify-center text-white">
          <X size={20} />
        </button>
        <p className="text-white font-bold text-base">Create Story</p>
        <button
          onClick={() => setSheet("privacy")}
          className="flex items-center gap-1.5 bg-black/40 text-white text-xs font-semibold px-3 py-1.5 rounded-full"
        >
          <Globe size={12} />
          {privacyLabel}
        </button>
      </div>

      {/* ── Canvas ──────────────────────────────────────────────── */}
      <div
        ref={canvasRef}
        className="relative flex-1 overflow-hidden"
        style={{
          background: bgPaint,
          minHeight: "calc(100vh - 180px)",
          touchAction: "none",
        }}
        onTouchMove={onCanvasTouchMove}
        onTouchEnd={onCanvasTouchEnd}
        onClick={() => !addingText && setActiveId(null)}
      >
        {/* Media */}
        {media && (
          <>
            {media.type === "image" ? (
              <img
                src={media.url}
                alt=""
                className="absolute inset-0 w-full h-full"
                style={{ objectFit: mediaFit }}
              />
            ) : (
              <video
                ref={videoRef}
                src={media.url}
                className="absolute inset-0 w-full h-full"
                style={{ objectFit: mediaFit }}
                loop={false}
                muted
                playsInline
              />
            )}
            {/* Fit toggle */}
            <button
              onClick={() => setMediaFit(f => f === "contain" ? "cover" : "contain")}
              className="absolute top-16 left-3 text-white text-[10px] font-bold bg-black/50 rounded-full px-2 py-1"
            >
              {mediaFit === "contain" ? "Fill" : "Fit"}
            </button>
          </>
        )}

        {/* Text layers */}
        {layers.map(layer => (
          <div
            key={layer.id}
            className={cn("absolute cursor-move select-none", activeId === layer.id && "ring-2 ring-white ring-offset-1")}
            style={{
              left: `${layer.x}%`,
              top: `${layer.y}%`,
              transform: `translate(-50%, -50%) scale(${layer.scale})`,
              fontFamily: layer.font,
              color: layer.color,
              background: layer.bgColor !== "transparent" ? layer.bgColor : undefined,
              padding: layer.bgColor !== "transparent" ? "4px 14px" : undefined,
              borderRadius: layer.bgColor !== "transparent" ? "8px" : undefined,
              fontSize: "28px",
              fontWeight: "bold",
              textShadow: layer.bgColor === "transparent" ? "1px 1px 4px rgba(0,0,0,0.9)" : undefined,
              touchAction: "none",
              whiteSpace: "nowrap",
              maxWidth: "90vw",
              lineHeight: 1.3,
            }}
            onTouchStart={e => onLayerTouchStart(e, layer.id)}
            onClick={e => { e.stopPropagation(); setActiveId(layer.id); }}
          >
            {layer.text}
          </div>
        ))}

        {/* Sticker layers rendered the same way */}

        {/* Video play/pause overlay */}
        {media?.type === "video" && (
          <button
            onClick={e => { e.stopPropagation(); togglePlay(); }}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-black/50 flex items-center justify-center text-white z-10"
          >
            {videoPlaying ? <Pause size={22} /> : <Play size={22} />}
          </button>
        )}

        {/* Right sidebar tools */}
        <div className="absolute right-3 top-1/3 flex flex-col gap-3 z-20">
          {[
            { icon: Type, label: "Text", action: () => { setAddingText(true); setActiveId(null); } },
            { icon: Palette, label: "BG", action: () => setSheet("bg") },
            { icon: Smile, label: "Sticker", action: () => setSheet("sticker") },
            { icon: Music, label: "Song", action: () => setSheet("song") },
          ].map(({ icon: Icon, label, action }) => (
            <button
              key={label}
              onClick={e => { e.stopPropagation(); action(); }}
              className="w-10 h-10 rounded-full bg-black/50 flex items-center justify-center text-white"
            >
              <Icon size={18} />
            </button>
          ))}
        </div>

        {/* Active layer controls */}
        {activeLayer && (
          <div className="absolute top-16 right-3 flex flex-col gap-2 z-20">
            <button
              onClick={deleteActiveLayer}
              className="w-9 h-9 rounded-full bg-red-500/80 flex items-center justify-center text-white"
            >
              <Trash2 size={16} />
            </button>
          </div>
        )}
      </div>

      {/* ── Bottom panel ────────────────────────────────────────── */}
      <div className="bg-black/80 backdrop-blur-md z-30">
        {/* Active layer color edit */}
        {activeLayer && !addingText && (
          <div className="px-4 pt-3 pb-1">
            <p className="text-white/60 text-xs mb-1.5">Text style</p>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {TEXT_COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => updateLayer(activeLayer.id, { color: c })}
                  className={cn("w-8 h-8 rounded-full flex-shrink-0 border-2 transition-transform",
                    activeLayer.color === c ? "border-white scale-110" : "border-transparent"
                  )}
                  style={{ background: c }}
                />
              ))}
              {/* Custom color */}
              <label className="w-8 h-8 rounded-full flex-shrink-0 border-2 border-white/40 overflow-hidden cursor-pointer">
                <input type="color" value={activeLayer.color} onChange={e => updateLayer(activeLayer.id, { color: e.target.value })} className="opacity-0 w-full h-full" />
              </label>
            </div>
            <div className="flex gap-2 mt-2 flex-wrap">
              {FONTS.slice(0, 5).map(f => (
                <button
                  key={f}
                  onClick={() => updateLayer(activeLayer.id, { font: f })}
                  className={cn("px-3 py-1 rounded-full text-xs border flex-shrink-0",
                    activeLayer.font === f ? "border-white text-white bg-white/20" : "border-white/30 text-white/60"
                  )}
                  style={{ fontFamily: f }}
                >
                  {f.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Text input panel */}
        {addingText && (
          <div className="px-4 pt-3">
            <div className="flex gap-2 mb-2">
              <input
                value={draftText}
                onChange={e => setDraftText(e.target.value)}
                placeholder="Type something…"
                autoFocus
                className="flex-1 bg-white/10 rounded-xl px-4 py-2.5 text-white placeholder:text-white/40 focus:outline-none text-sm"
                onKeyDown={e => { if (e.key === "Enter") addLayer(); }}
              />
              <button
                onClick={addLayer}
                disabled={!draftText.trim()}
                className="px-4 py-2.5 rounded-xl embr-gradient text-white text-sm font-semibold disabled:opacity-40"
              >
                Add
              </button>
            </div>
            {/* Font selector */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
              {FONTS.map(f => (
                <button
                  key={f}
                  onClick={() => setDraftFont(f)}
                  className={cn("px-3 py-1 rounded-full text-xs border flex-shrink-0",
                    draftFont === f ? "border-white text-white bg-white/20" : "border-white/30 text-white/60"
                  )}
                  style={{ fontFamily: f }}
                >
                  {f.split(" ")[0]}
                </button>
              ))}
            </div>
            {/* Text color */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
              {TEXT_COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => setDraftColor(c)}
                  className={cn("w-8 h-8 rounded-full flex-shrink-0 border-2",
                    draftColor === c ? "border-white scale-110" : "border-transparent"
                  )}
                  style={{ background: c }}
                />
              ))}
              <label className="w-8 h-8 rounded-full flex-shrink-0 border-2 border-white/40 overflow-hidden cursor-pointer">
                <input type="color" value={draftColor} onChange={e => setDraftColor(e.target.value)} className="opacity-0 w-full h-full" />
              </label>
            </div>
            {/* BG color */}
            <p className="text-white/50 text-[10px] mb-1">Background</p>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
              {["transparent", "#FF4566", "#1877F2", "#8B008B", "#FF8C00", "#228B22", "#000000", "#FFFFFF"].map(c => (
                <button
                  key={c}
                  onClick={() => setDraftBgColor(c)}
                  className={cn("w-8 h-8 rounded-full flex-shrink-0 border-2",
                    draftBgColor === c ? "border-white" : "border-transparent",
                    c === "transparent" ? "border-white/40" : ""
                  )}
                  style={{ background: c === "transparent" ? "repeating-conic-gradient(#555 0% 25%, #333 0% 50%) 0 0 / 12px 12px" : c }}
                />
              ))}
              <label className="w-8 h-8 rounded-full flex-shrink-0 border-2 border-white/40 overflow-hidden cursor-pointer">
                <input type="color" value={draftBgColor === "transparent" ? "#ffffff" : draftBgColor} onChange={e => setDraftBgColor(e.target.value)} className="opacity-0 w-full h-full" />
              </label>
            </div>
          </div>
        )}

        {/* Video trim */}
        {media?.type === "video" && !addingText && (
          <div className="px-4 pt-2 pb-1">
            <div className="flex items-center justify-between mb-1">
              <span className="text-white/60 text-xs">Trim (max 2 min)</span>
              <span className="text-white/80 text-xs font-mono">{trimDuration.toFixed(1)}s</span>
            </div>
            <div className="flex items-center gap-2">
              <ChevronsLeft size={16} className="text-white/60 flex-shrink-0" />
              <div className="flex-1 flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-white/50 text-[10px] w-8">Start</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, Math.min(videoDuration - 1, trimEnd - 1))}
                    step={0.1}
                    value={trimStart}
                    onChange={e => setTrimStart(Math.min(Number(e.target.value), trimEnd - 1))}
                    className="flex-1 h-1.5 accent-orange-500"
                  />
                  <span className="text-white/70 text-[10px] w-8 text-right">{trimStart.toFixed(1)}s</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-white/50 text-[10px] w-8">End</span>
                  <input
                    type="range"
                    min={Math.max(1, trimStart + 1)}
                    max={Math.min(videoDuration, trimStart + MAX_VIDEO_SECONDS)}
                    step={0.1}
                    value={trimEnd}
                    onChange={e => setTrimEnd(Number(e.target.value))}
                    className="flex-1 h-1.5 accent-orange-500"
                  />
                  <span className="text-white/70 text-[10px] w-8 text-right">{trimEnd.toFixed(1)}s</span>
                </div>
              </div>
              <ChevronsRight size={16} className="text-white/60 flex-shrink-0" />
            </div>
            {trimDuration > MAX_VIDEO_SECONDS && (
              <p className="text-red-400 text-xs mt-1 text-center">Maximum 2 minutes ({MAX_VIDEO_SECONDS}s)</p>
            )}
          </div>
        )}

        {/* Song badge */}
        {song && !addingText && (
          <div className="flex items-center gap-2 px-4 pt-1">
            <span className="flex items-center gap-1.5 bg-white/10 rounded-full px-3 py-1 text-white text-xs">
              🎵 {song.title} – {song.artist}
              <button onClick={() => setSong(null)}><X size={10} /></button>
            </span>
          </div>
        )}

        {/* Bottom action buttons */}
        <div className="flex items-center gap-3 px-4 py-3 pt-2">
          <button onClick={() => imgRef.current?.click()} className="flex items-center gap-2 bg-white/10 rounded-xl px-4 py-2.5 text-white text-sm font-medium flex-1 justify-center">
            <ImageIcon size={16} /> Photo
          </button>
          <button onClick={() => vidRef.current?.click()} className="flex items-center gap-2 bg-white/10 rounded-xl px-4 py-2.5 text-white text-sm font-medium flex-1 justify-center">
            <Video size={16} /> Video
          </button>
          <button
            onClick={handleShare}
            disabled={posting || (trimDuration > MAX_VIDEO_SECONDS)}
            className="flex items-center gap-2 embr-gradient rounded-xl px-4 py-2.5 text-white text-sm font-bold flex-1 justify-center disabled:opacity-40"
          >
            {posting ? "…" : "Share to Story"}
          </button>
        </div>
      </div>

      {/* Hidden inputs */}
      <input ref={imgRef} type="file" accept="image/*" className="hidden" onChange={handleImage} />
      <input ref={vidRef} type="file" accept="video/*" className="hidden" onChange={handleVideo} />

      {/* ══ Sheets ══════════════════════════════════════════════════ */}

      {/* Background color sheet */}
      {sheet === "bg" && (
        <BottomSheet title="Background" onClose={() => setSheet(null)}>
          <div className="grid grid-cols-6 gap-3">
            {BG_PALETTE.map((c, i) => (
              <button
                key={i}
                onClick={() => { setBgPaint(c); setSheet(null); }}
                className={cn("aspect-square rounded-xl border-2 overflow-hidden",
                  bgPaint === c ? "border-white" : "border-transparent"
                )}
                style={{ background: c === "transparent" ? "repeating-conic-gradient(#444 0% 25%, #222 0% 50%) 0 0 / 16px 16px" : c }}
              />
            ))}
          </div>
          <label className="mt-4 flex items-center gap-3 p-3 rounded-xl bg-white/5 cursor-pointer">
            <div className="w-8 h-8 rounded-full overflow-hidden border border-white/30">
              <input type="color" onChange={e => { setBgPaint(e.target.value); setSheet(null); }} className="opacity-0 w-full h-full" />
            </div>
            <span className="text-white text-sm">Custom color…</span>
          </label>
        </BottomSheet>
      )}

      {/* Sticker sheet */}
      {sheet === "sticker" && (
        <BottomSheet title="Stickers" onClose={() => setSheet(null)}>
          <div className="grid grid-cols-5 gap-3">
            {STICKERS.map(s => (
              <button
                key={s}
                onClick={() => {
                  setLayers(prev => [...prev, {
                    id: Date.now().toString(),
                    text: s, font: "Arial", color: "transparent",
                    bgColor: "transparent", x: 50, y: 45, scale: 2,
                  }]);
                  setSheet(null);
                }}
                className="text-4xl flex items-center justify-center py-2 hover:scale-125 transition-transform"
              >
                {s}
              </button>
            ))}
          </div>
        </BottomSheet>
      )}

      {/* Song sheet */}
      {sheet === "song" && (
        <BottomSheet title="Add Song" onClose={() => setSheet(null)}>
          <div className="flex items-center gap-2 bg-white/10 rounded-xl px-3 py-2.5 mb-4">
            <Search size={16} className="text-white/50" />
            <input
              type="text"
              placeholder="Search songs…"
              value={songQuery}
              onChange={e => setSongQuery(e.target.value)}
              className="flex-1 bg-transparent text-white placeholder:text-white/40 focus:outline-none text-sm"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
            {songResults.map(s => (
              <button
                key={s.trackId}
                onClick={() => { setSong({ title: s.trackName, artist: s.artistName, previewUrl: s.previewUrl }); setSheet(null); }}
                className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 text-left"
              >
                <img src={s.artworkUrl60} className="w-11 h-11 rounded-lg" alt="" />
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-semibold truncate">{s.trackName}</p>
                  <p className="text-white/60 text-xs truncate">{s.artistName}</p>
                </div>
                {s.previewUrl && (
                  <button onClick={ev => { ev.stopPropagation(); new Audio(s.previewUrl).play(); }}
                    className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70">
                    <Play size={14} />
                  </button>
                )}
              </button>
            ))}
          </div>
        </BottomSheet>
      )}

      {/* Privacy sheet */}
      {sheet === "privacy" && (
        <BottomSheet title="Who can see this story?" onClose={() => setSheet(null)}>
          <div className="space-y-2 mb-4">
            {[
              { key: "public" as Privacy, icon: Globe, label: "Everyone", sub: "All embr users can see your story", color: "bg-green-500" },
              { key: "friends" as Privacy, icon: Users, label: "Friends only", sub: "Only mutual followers", color: "bg-blue-500" },
              { key: "specific" as Privacy, icon: Lock, label: "Share with…", sub: "Only one specific person", color: "bg-purple-500" },
            ].map(opt => (
              <button
                key={opt.key}
                onClick={() => { setPrivacy(opt.key); if (opt.key !== "specific") { /* keep */ } }}
                className={cn("flex items-center gap-3 w-full p-3.5 rounded-xl border-2 text-left transition-all",
                  privacy === opt.key ? "border-primary bg-primary/10" : "border-border hover:bg-muted/50"
                )}
              >
                <div className={cn("w-10 h-10 rounded-full flex items-center justify-center", opt.color)}>
                  <opt.icon size={18} className="text-white" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm">{opt.label}</p>
                  <p className="text-xs text-muted-foreground">{opt.sub}</p>
                </div>
                {privacy === opt.key && <CheckCircle2 size={18} className="text-primary" />}
              </button>
            ))}
          </div>

          {privacy === "specific" && (
            <>
              <p className="text-sm font-semibold mb-2">Search person</p>
              <div className="flex items-center gap-2 bg-muted rounded-xl px-3 py-2.5 mb-2">
                <Search size={14} className="text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search by name or username…"
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  className="flex-1 bg-transparent focus:outline-none text-sm"
                  autoFocus
                />
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1">
                {userResults.map(u => (
                  <button
                    key={u.id}
                    onClick={() => { setVisibleToUser(u); setUserSearch(""); setUserResults([]); }}
                    className={cn("flex items-center gap-3 w-full p-2.5 rounded-xl text-left",
                      visibleToUser?.id === u.id ? "bg-primary/10" : "hover:bg-muted"
                    )}
                  >
                    <div className="w-9 h-9 rounded-full overflow-hidden bg-muted">
                      {u.avatar_url ? <img src={u.avatar_url} className="w-full h-full object-cover" alt="" />
                        : <div className="w-full h-full embr-gradient flex items-center justify-center"><span className="text-white font-bold">{u.display_name[0]}</span></div>}
                    </div>
                    <div className="flex-1"><p className="text-sm font-semibold">{u.display_name}</p><p className="text-xs text-muted-foreground">@{u.username}</p></div>
                    {visibleToUser?.id === u.id && <Check size={16} className="text-primary" />}
                  </button>
                ))}
              </div>
              {visibleToUser && (
                <div className="mt-2 p-3 rounded-xl bg-primary/10 flex items-center gap-2">
                  <Check size={14} className="text-primary" />
                  <span className="text-sm font-medium">Only @{visibleToUser.username} can see this</span>
                </div>
              )}
            </>
          )}

          {/* Hide from */}
          {privacy !== "specific" && followers.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-semibold mb-2">Hide from</p>
              <div className="max-h-48 overflow-y-auto space-y-1">
                {followers.map(f => (
                  <button
                    key={f.id}
                    onClick={() => setHideFromIds(prev => prev.includes(f.id) ? prev.filter(id => id !== f.id) : [...prev, f.id])}
                    className={cn("flex items-center gap-3 w-full p-2.5 rounded-xl text-left",
                      hideFromIds.includes(f.id) ? "bg-red-50 dark:bg-red-900/20" : "hover:bg-muted"
                    )}
                  >
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-muted">
                      {f.avatar_url ? <img src={f.avatar_url} className="w-full h-full object-cover" alt="" />
                        : <div className="w-full h-full embr-gradient flex items-center justify-center"><span className="text-white text-xs font-bold">{f.display_name[0]}</span></div>}
                    </div>
                    <div className="flex-1"><p className="text-sm font-medium">{f.display_name}</p><p className="text-xs text-muted-foreground">@{f.username}</p></div>
                    <div className={cn("w-5 h-5 rounded border-2 flex items-center justify-center",
                      hideFromIds.includes(f.id) ? "bg-red-500 border-red-500" : "border-border"
                    )}>
                      {hideFromIds.includes(f.id) && <X size={12} className="text-white" />}
                    </div>
                  </button>
                ))}
              </div>
              {hideFromIds.length > 0 && (
                <p className="text-xs text-muted-foreground mt-2">Hidden from {hideFromIds.length} follower{hideFromIds.length > 1 ? "s" : ""}</p>
              )}
            </div>
          )}

          <button
            onClick={() => setSheet(null)}
            className="w-full mt-4 py-3 rounded-xl embr-gradient text-white font-semibold text-sm"
          >
            Done
          </button>
        </BottomSheet>
      )}
    </div>
  );
}

function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full bg-card rounded-t-3xl p-5 max-h-[80vh] overflow-y-auto shadow-2xl">
        <div className="w-10 h-1 bg-muted rounded-full mx-auto mb-4" />
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-lg">{title}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
