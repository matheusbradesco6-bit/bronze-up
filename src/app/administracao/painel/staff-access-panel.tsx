import { KeyRound, UserRoundPlus, UsersRound } from "lucide-react";

export default function StaffAccessPanel() {
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Equipe</p>
        <h2 className="mt-1 text-3xl font-semibold text-[#38291f]">Acesso da colaboradora</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#806b56]">
          Prévia da tela para organizar o acesso da pessoa responsável pela agenda.
        </p>
      </header>

      <div role="note" className="rounded-2xl border border-[#ead4a6] bg-[#fff9eb] p-4 text-sm leading-6 text-[#72571f]">
        Este formulário é somente visual nesta etapa. Nenhum usuário ou senha será criado ou armazenado. A criação real de acessos precisa de autenticação e armazenamento seguro no servidor.
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
        <form className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.08)]">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-[#fbf2df] text-[#a87324]"><UserRoundPlus className="size-5" /></span>
            <div>
              <h3 className="font-semibold text-[#38291f]">Novo acesso</h3>
              <p className="text-xs text-[#8e7358]">Perfil: colaboradora da agenda</p>
            </div>
          </div>

          <label htmlFor="staff-name" className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-[#6f5b42]">Nome da colaboradora</label>
          <input id="staff-name" placeholder="Ex.: Ana" disabled className="mb-4 w-full rounded-xl border border-[#e1d3bd] bg-[#fcfaf6] px-4 py-3 text-sm text-[#594a39] disabled:cursor-not-allowed" />

          <label htmlFor="staff-username" className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-[#6f5b42]">Nome de usuário</label>
          <input id="staff-username" autoComplete="off" placeholder="Escolha um usuário" disabled className="mb-4 w-full rounded-xl border border-[#e1d3bd] bg-[#fcfaf6] px-4 py-3 text-sm text-[#594a39] disabled:cursor-not-allowed" />

          <label htmlFor="staff-password" className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-[#6f5b42]">Senha inicial</label>
          <input id="staff-password" type="password" autoComplete="new-password" placeholder="Crie uma senha forte" disabled className="w-full rounded-xl border border-[#e1d3bd] bg-[#fcfaf6] px-4 py-3 text-sm text-[#594a39] disabled:cursor-not-allowed" />

          <button type="submit" disabled className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#c9a15b] px-5 py-3 text-sm font-semibold text-white opacity-70">
            <KeyRound className="size-4" /> Cadastro será ativado na próxima etapa
          </button>
        </form>

        <div className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.08)]">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-[#eef4eb] text-[#55774d]"><UsersRound className="size-5" /></span>
            <div>
              <h3 className="font-semibold text-[#38291f]">Acessos da equipe</h3>
              <p className="text-xs text-[#8e7358]">Contas autorizadas para o portal</p>
            </div>
          </div>
          <div className="rounded-xl border border-dashed border-[#dfd1bd] bg-[#fcfaf6] p-5 text-center">
            <p className="text-sm font-medium text-[#735f48]">Nenhum acesso cadastrado</p>
            <p className="mt-1 text-xs leading-5 text-[#9a8770]">Os usuários serão listados aqui quando o cadastro seguro for ativado.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
