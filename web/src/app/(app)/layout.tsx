import { getContext } from "@/lib/gym";
import { Nav } from "@/components/Nav";
import { Logo } from "@/components/Logo";
import { signOut, switchGym } from "./actions";
import { LogOut } from "lucide-react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-paper p-4 md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r">
        <div className="flex items-center justify-between md:block">
          <Logo className="text-lg" />
          <form action={signOut} className="md:hidden">
            <button className="btn-ghost px-2" aria-label="Sign out"><LogOut className="h-4 w-4" /></button>
          </form>
        </div>
        {ctx.gyms.length > 1 ? (
          <form action={switchGym} className="mt-4">
            <label className="label" htmlFor="gym_id">Gym</label>
            <select id="gym_id" name="gym_id" defaultValue={ctx.gym?.id} className="input">
              {ctx.gyms.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
            <button className="btn-ghost mt-2 w-full">Switch</button>
          </form>
        ) : ctx.gym ? (
          <p className="mt-4 rounded-lg bg-white px-3 py-2 text-sm font-semibold">{ctx.gym.name}</p>
        ) : null}
        <div className="mt-4">
          <Nav isOwner={ctx.role === "owner"} isAdmin={ctx.isAdmin} />
        </div>
        <div className="mt-6 hidden border-t border-line pt-4 md:block">
          <p className="truncate text-sm font-semibold">{ctx.fullName || "Signed in"}</p>
          <p className="text-xs capitalize text-muted">{ctx.isAdmin && !ctx.role ? "Super Admin" : ctx.role}</p>
          <form action={signOut}>
            <button className="mt-3 inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><LogOut className="h-4 w-4" /> Sign out</button>
          </form>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl p-4 md:p-8">{children}</main>
    </div>
  );
}
