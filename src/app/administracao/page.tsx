"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Container } from "@/components/ui/container";

export default function AdministracaoPage() {
  const router = useRouter();
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [status, setStatus] = useState<"idle" | "error" | "success">("idle");
  const [mensagem, setMensagem] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!usuario.trim()) {
      setStatus("error");
      setMensagem("Informe o nome de usuário.");
      return;
    }

    if (!senha) {
      setStatus("error");
      setMensagem("Informe sua senha.");
      return;
    }

    setStatus("idle");
    setMensagem("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: usuario.trim(), password: senha }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setStatus("error");
        setMensagem(result.error ?? "Não foi possível autenticar.");
        return;
      }

      setStatus("success");
      setMensagem("Acesso liberado.");
      router.push("/administracao/painel");
    } catch {
      setStatus("error");
      setMensagem("Não foi possível conectar ao servidor. Tente novamente.");
    }
  }

  return (
    <main className="min-h-screen bg-[linear-gradient(135deg,#f8f5f0_0%,#f2e8dc_100%)] px-4 py-16 text-[#2d2016] sm:px-6 lg:px-8">
      <Container className="mx-auto flex max-w-5xl flex-col gap-10">
        <div className="rounded-[2rem] border border-[#d8c09c] bg-white/80 p-8 shadow-[0_24px_80px_rgba(56,41,31,0.12)] backdrop-blur sm:p-10 lg:p-14">
          <div className="mb-8 flex flex-col gap-4">
            <p className="text-sm font-semibold uppercase tracking-[0.28em] text-[#b7802c]">Área administrativa</p>
            <h1 className="text-3xl font-semibold text-[#38291f] sm:text-4xl">Administração</h1>
            <p className="max-w-2xl text-base leading-7 text-[#6c5844]">
              Entre com seu usuário e senha para acessar o painel administrativo da Bronze Up.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="grid gap-6 rounded-[1.5rem] border border-[#efe0cb] bg-[#fcf8f2] p-6 sm:p-8">
            <div className="grid gap-2">
              <label htmlFor="usuario" className="text-sm font-semibold uppercase tracking-[0.24em] text-[#6f5b42]">
                Nome de usuário
              </label>
              <input
                id="usuario"
                name="usuario"
                type="text"
                autoComplete="username"
                required
                value={usuario}
                onChange={(event) => setUsuario(event.target.value)}
                placeholder="Digite seu usuário"
                className="rounded-2xl border border-[#d9c5a2] bg-white px-4 py-3 text-base text-[#2d2016] outline-none ring-0 transition focus:border-[#b7802c]"
              />
            </div>

            <div className="grid gap-2">
              <label htmlFor="senha" className="text-sm font-semibold uppercase tracking-[0.24em] text-[#6f5b42]">
                Senha
              </label>
              <input
                id="senha"
                name="senha"
                type="password"
                autoComplete="current-password"
                required
                value={senha}
                onChange={(event) => setSenha(event.target.value)}
                placeholder="Digite sua senha"
                className="rounded-2xl border border-[#d9c5a2] bg-white px-4 py-3 text-base text-[#2d2016] outline-none transition focus:border-[#b7802c]"
              />
              <p className="text-sm text-[#8d7558]">O acesso é protegido pelo servidor.</p>
            </div>

            <button
              type="submit"
              className="rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow-[0_10px_30px_rgba(183,126,47,0.28)] transition hover:brightness-105"
            >
              Entrar
            </button>

            {mensagem ? (
              <div
                className={`rounded-2xl border px-4 py-3 text-sm ${
                  status === "success"
                    ? "border-[#cfe7c8] bg-[#f3fbf1] text-[#356a31]"
                    : "border-[#f2d1cb] bg-[#fff5f3] text-[#a14b3d]"
                }`}
              >
                {mensagem}
              </div>
            ) : null}
          </form>
        </div>

        <div className="text-center">
          <Link href="/" className="text-sm font-semibold uppercase tracking-[0.24em] text-[#b7802c] transition hover:text-[#8c5915]">
            Voltar para a home
          </Link>
        </div>
      </Container>
    </main>
  );
}
