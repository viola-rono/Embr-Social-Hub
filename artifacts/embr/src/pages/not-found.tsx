import { useLocation } from "wouter";

export default function NotFound() {
  const [, navigate] = useLocation();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background text-foreground p-8">
      <div className="text-6xl">🔥</div>
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-muted-foreground text-center">This page doesn&apos;t exist or was moved.</p>
      <button onClick={() => navigate("/")} className="px-8 py-3 rounded-2xl embr-gradient text-white font-bold">
        Go Home
      </button>
    </div>
  );
}
