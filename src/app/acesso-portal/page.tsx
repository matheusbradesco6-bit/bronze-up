"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function PortalLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/acesso-portal", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }), signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível entrar no portal."); return; }
      router.replace("/portal-agendamentos");
      router.refresh();
    } catch (error) {
      console.error("Falha ao acessar o portal:", error);
      setError(controller.signal.aborted ? "A consulta demorou demais. Tente novamente mais tarde." : "Não foi possível conectar ao servidor. Tente novamente.");
    } finally { window.clearTimeout(timeout); setLoading(false); }
  }

  return <main className="min-h-screen bg-[linear-gradient(135deg,#f8f5f0_0%,#f2e8dc_100%)] px-4 py-16 text-[#2d2016]">
    <div className="mx-auto max-w-xl rounded-[2rem] border border-[#d8c09c] bg-white/80 p-6 shadow-[0_24px_80px_rgba(56,41,31,0.12)] sm:p-10">
      <p className="text-sm font-semibold uppercase tracking-[0.28em] text-[#b7802c]">Bronze Up</p>
      <h1 className="mt-4 text-3xl font-semibold">Acesso ao portal</h1>
      <p className="mt-3 text-[#6c5844]">Entre com seu usuário e senha para acessar os agendamentos.</p>
      <form onSubmit={submit} className="mt-6 grid gap-5">
        <label className="grid gap-2 text-sm font-semibold">Nome de usuário<input required maxLength={120} autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="rounded-xl border border-[#d9c5a2] bg-white px-4 py-3 text-base font-normal" /></label>
        <label className="grid gap-2 text-sm font-semibold">Senha<input required maxLength={256} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="rounded-xl border border-[#d9c5a2] bg-white px-4 py-3 text-base font-normal" /></label>
        <button disabled={loading} type="submit" className="rounded-full bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-3 font-semibold text-[#2a1a06] disabled:opacity-50">{loading ? "Entrando..." : "Entrar"}</button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
      <Link href="/" className="mt-6 inline-block text-sm font-semibold text-[#8c5915]">Voltar para a home</Link>
    </div>
  </main>;
}
