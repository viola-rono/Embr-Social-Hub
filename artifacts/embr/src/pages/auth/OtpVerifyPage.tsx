import { useState, useEffect, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";

export default function OtpVerifyPage() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const email = params.get("email") || "";
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(c => c - 1), 1000);
      return () => clearTimeout(t);
    } else {
      setCanResend(true);
    }
  }, [countdown]);

  const handleChange = (i: number, val: string) => {
    const d = val.replace(/\D/g, "").slice(0, 1);
    const next = [...otp];
    next[i] = d;
    setOtp(next);
    if (d && i < 5) inputRefs.current[i + 1]?.focus();
    if (!d && i > 0) inputRefs.current[i - 1]?.focus();
  };

  const handleKeyDown = (i: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otp[i] && i > 0) inputRefs.current[i - 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    const next = text.split("").concat(Array(6).fill("")).slice(0, 6);
    setOtp(next);
    inputRefs.current[Math.min(text.length, 5)]?.focus();
  };

  const handleVerify = async () => {
    const code = otp.join("");
    if (code.length < 6) return toast.error("Enter the full 6-digit code");
    setLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "signup" });
      if (error) throw error;
      toast.success("Email verified! Welcome to embr 🔥");
      navigate("/");
    } catch (err: any) {
      toast.error(err.message || "Invalid code");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!canResend) return;
    try {
      const { error } = await supabase.auth.resend({ type: "signup", email });
      if (error) throw error;
      toast.success("New code sent!");
      setCountdown(60);
      setCanResend(false);
    } catch (err: any) {
      toast.error(err.message || "Failed to resend");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="embr-gradient p-6 pt-12 pb-10">
        <button onClick={() => navigate("/register")} className="text-white mb-6">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-3xl font-bold text-white">Verify email</h1>
        <p className="text-white/70 mt-1">Enter the 6-digit code sent to</p>
        <p className="text-white font-semibold">{email}</p>
      </div>

      <div className="flex-1 p-6 max-w-sm mx-auto w-full">
        <div className="flex gap-3 justify-center mt-8 mb-8">
          {otp.map((digit, i) => (
            <motion.input
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              ref={el => { inputRefs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={e => handleChange(i, e.target.value)}
              onKeyDown={e => handleKeyDown(i, e)}
              onPaste={handlePaste}
              className="w-12 h-14 text-center text-2xl font-bold rounded-xl border-2 border-border bg-card focus:outline-none focus:border-primary text-foreground transition-colors"
            />
          ))}
        </div>

        <button
          onClick={handleVerify}
          disabled={loading || otp.join("").length < 6}
          className="w-full py-4 rounded-2xl embr-gradient text-white font-bold text-lg shadow-lg active:scale-95 transition-transform disabled:opacity-60 mb-4"
        >
          {loading ? "Verifying..." : "Verify"}
        </button>

        <div className="text-center">
          {canResend ? (
            <button onClick={handleResend} className="text-primary font-semibold text-sm">
              Resend code
            </button>
          ) : (
            <p className="text-muted-foreground text-sm">
              Resend in <span className="text-primary font-semibold">{countdown}s</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
