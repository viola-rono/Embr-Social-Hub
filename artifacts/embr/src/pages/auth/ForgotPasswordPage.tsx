import { useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function ForgotPasswordPage() {
  const [, navigate] = useLocation();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setSent(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to send reset link");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="embr-gradient p-6 pt-12 pb-10">
        <button onClick={() => navigate("/login")} className="text-white mb-6">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-3xl font-bold text-white">Reset password</h1>
        <p className="text-white/70 mt-1">We'll send you a reset link</p>
      </div>

      <div className="flex-1 p-6 max-w-sm mx-auto w-full">
        {sent ? (
          <div className="flex flex-col items-center gap-6 mt-12 text-center">
            <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle2 size={40} className="text-green-500" />
            </div>
            <div>
              <h2 className="text-xl font-bold mb-2">Check your email</h2>
              <p className="text-muted-foreground">We sent a password reset link to <strong>{email}</strong></p>
            </div>
            <button onClick={() => navigate("/login")} className="w-full py-4 rounded-2xl embr-gradient text-white font-bold text-lg shadow-lg">
              Back to Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-5 mt-8">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Email address</label>
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                className="w-full px-4 py-3.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/50 text-foreground placeholder:text-muted-foreground"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 rounded-2xl embr-gradient text-white font-bold text-lg shadow-lg active:scale-95 transition-transform disabled:opacity-60"
            >
              {loading ? "Sending..." : "Send Reset Link"}
            </button>
            <button type="button" onClick={() => navigate("/login")} className="text-center text-muted-foreground text-sm">
              Back to login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
