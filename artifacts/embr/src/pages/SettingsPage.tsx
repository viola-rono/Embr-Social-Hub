import { useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, ChevronRight, Camera, Lock, Bell, Shield, Globe, Trash2, LogOut, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { compressImage } from "@/lib/utils";

export default function SettingsPage() {
  const [, navigate] = useLocation();
  const { user, profile, signOut, refreshProfile } = useAuth();
  const [form, setForm] = useState({
    display_name: profile?.display_name || "",
    bio: profile?.bio || "",
    location: profile?.location || "",
    website: profile?.website || "",
    is_private: profile?.is_private || false,
  });
  const [saving, setSaving] = useState(false);
  const [section, setSection] = useState<"main" | "edit" | "password" | "notifications">("main");
  const [passwords, setPasswords] = useState({ current: "", newPass: "", confirm: "" });

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    toast("Uploading...");
    try {
      const dataUrl = await compressImage(file, 400);
      const blob = await (await fetch(dataUrl)).blob();
      const filePath = `avatars/${user.id}.jpg`;
      const { error: uploadErr } = await supabase.storage.from("media").upload(filePath, blob, { upsert: true, contentType: "image/jpeg" });
      if (uploadErr) throw uploadErr;
      const { data: { publicUrl } } = supabase.storage.from("media").getPublicUrl(filePath);
      await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id);
      await refreshProfile();
      toast.success("Avatar updated!");
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update(form).eq("id", user.id);
    if (error) toast.error(error.message);
    else { toast.success("Profile updated!"); await refreshProfile(); setSection("main"); }
    setSaving(false);
  };

  const handleChangePassword = async () => {
    if (passwords.newPass !== passwords.confirm) { toast.error("Passwords don't match"); return; }
    if (passwords.newPass.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    const { error } = await supabase.auth.updateUser({ password: passwords.newPass });
    if (error) toast.error(error.message);
    else { toast.success("Password changed!"); setSection("main"); setPasswords({ current: "", newPass: "", confirm: "" }); }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/welcome");
  };

  if (section === "edit") {
    return (
      <div className="min-h-screen bg-background">
        <div className="embr-gradient px-4 pt-12 pb-4 flex items-center gap-3">
          <button onClick={() => setSection("main")} className="text-white"><ArrowLeft size={22} /></button>
          <h1 className="text-white font-bold text-xl">Edit Profile</h1>
        </div>
        <div className="p-4 flex flex-col gap-4 max-w-lg mx-auto">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-2 mb-2">
            <div className="relative">
              <div className="w-24 h-24 rounded-full overflow-hidden bg-muted">
                {profile?.avatar_url
                  ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt="" />
                  : <div className="w-full h-full embr-gradient flex items-center justify-center"><span className="text-white text-3xl font-bold">{(profile?.display_name || "U")[0]}</span></div>
                }
              </div>
              <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full embr-gradient flex items-center justify-center cursor-pointer border-2 border-card">
                <Camera size={14} className="text-white" />
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
              </label>
            </div>
            <p className="text-sm text-muted-foreground">Tap to change photo</p>
          </div>
          {[
            { label: "Display Name", key: "display_name", type: "text", placeholder: "Your name" },
            { label: "Bio", key: "bio", type: "textarea", placeholder: "Tell people about you" },
            { label: "Location", key: "location", type: "text", placeholder: "Where are you?" },
            { label: "Website", key: "website", type: "url", placeholder: "https://yoursite.com" },
          ].map(f => (
            <div key={f.key}>
              <label className="text-sm font-medium mb-1.5 block">{f.label}</label>
              {f.type === "textarea"
                ? <textarea
                    value={(form as any)[f.key]}
                    onChange={e => setForm({ ...form, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    rows={3}
                    className="w-full px-4 py-3 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm resize-none"
                  />
                : <input
                    type={f.type}
                    value={(form as any)[f.key]}
                    onChange={e => setForm({ ...form, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    className="w-full px-4 py-3 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  />
              }
            </div>
          ))}
          <div className="flex items-center justify-between bg-card border border-border rounded-xl px-4 py-3">
            <div>
              <p className="font-medium text-sm">Private Account</p>
              <p className="text-xs text-muted-foreground">Only approved followers can see your posts</p>
            </div>
            <button
              onClick={() => setForm({ ...form, is_private: !form.is_private })}
              className={cn("w-12 h-6 rounded-full transition-colors relative", form.is_private ? "bg-primary" : "bg-muted")}
            >
              <div className={cn("absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform", form.is_private ? "right-1" : "left-1")} />
            </button>
          </div>
          <button onClick={handleSaveProfile} disabled={saving} className="w-full py-4 rounded-2xl embr-gradient text-white font-bold text-lg shadow-lg disabled:opacity-60">
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    );
  }

  if (section === "password") {
    return (
      <div className="min-h-screen bg-background">
        <div className="embr-gradient px-4 pt-12 pb-4 flex items-center gap-3">
          <button onClick={() => setSection("main")} className="text-white"><ArrowLeft size={22} /></button>
          <h1 className="text-white font-bold text-xl">Change Password</h1>
        </div>
        <div className="p-4 flex flex-col gap-4 max-w-lg mx-auto">
          {[
            { label: "New Password", key: "newPass" },
            { label: "Confirm Password", key: "confirm" },
          ].map(f => (
            <div key={f.key}>
              <label className="text-sm font-medium mb-1.5 block">{f.label}</label>
              <input type="password" value={(passwords as any)[f.key]} onChange={e => setPasswords({ ...passwords, [f.key]: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
            </div>
          ))}
          <button onClick={handleChangePassword} className="w-full py-4 rounded-2xl embr-gradient text-white font-bold">Change Password</button>
        </div>
      </div>
    );
  }

  const sections = [
    {
      title: "Account",
      items: [
        { icon: Camera, label: "Edit Profile", action: () => setSection("edit") },
        { icon: Lock, label: "Change Password", action: () => setSection("password") },
        { icon: Globe, label: "Privacy", sub: form.is_private ? "Private" : "Public", action: () => setSection("edit") },
      ],
    },
    {
      title: "Preferences",
      items: [
        { icon: Bell, label: "Notifications", action: () => toast("Notification settings coming soon") },
        { icon: Moon, label: "Dark Mode", action: () => toast("Theme toggle coming soon") },
      ],
    },
    {
      title: "Danger Zone",
      items: [
        { icon: LogOut, label: "Sign Out", action: handleSignOut, danger: true },
        { icon: Trash2, label: "Delete Account", action: () => toast.error("Contact support to delete your account"), danger: true },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background pb-8">
      <div className="embr-gradient px-4 pt-12 pb-4 flex items-center gap-3">
        <button onClick={() => navigate(-1 as any)} className="text-white"><ArrowLeft size={22} /></button>
        <h1 className="text-white font-bold text-xl">Settings</h1>
      </div>

      {/* Profile card */}
      <div className="p-4">
        <button onClick={() => setSection("edit")} className="w-full flex items-center gap-3 bg-card border border-border rounded-2xl p-4">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-muted">
            {profile?.avatar_url
              ? <img src={profile.avatar_url} className="w-full h-full object-cover" alt="" />
              : <div className="w-full h-full embr-gradient flex items-center justify-center"><span className="text-white text-2xl font-bold">{(profile?.display_name || "U")[0]}</span></div>
            }
          </div>
          <div className="flex-1 text-left">
            <p className="font-bold">{profile?.display_name}</p>
            <p className="text-sm text-muted-foreground">@{profile?.username}</p>
            <p className="text-xs text-primary mt-0.5">Edit profile</p>
          </div>
          <ChevronRight size={18} className="text-muted-foreground" />
        </button>
      </div>

      {sections.map(sec => (
        <div key={sec.title} className="mb-6">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-4 mb-2">{sec.title}</p>
          <div className="mx-4 bg-card border border-border rounded-2xl overflow-hidden divide-y divide-border">
            {sec.items.map(item => (
              <button key={item.label} onClick={item.action} className={cn("flex items-center gap-3 px-4 py-4 w-full text-left transition-colors hover:bg-muted/50", item.danger ? "text-destructive" : "text-foreground")}>
                <item.icon size={18} />
                <span className="flex-1 text-sm font-medium">{item.label}</span>
                {(item as any).sub && <span className="text-xs text-muted-foreground">{(item as any).sub}</span>}
                {!item.danger && <ChevronRight size={16} className="text-muted-foreground" />}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
