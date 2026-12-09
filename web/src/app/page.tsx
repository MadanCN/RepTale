import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Camera, LineChart, Dumbbell, CalendarCheck, Users, ShieldCheck } from "lucide-react";

const features = [
  { icon: Camera, title: "Snap the paper card", text: "Photograph a handwritten workout card. Reptale reads it, matches every exercise, and sets up the plan. One tap to confirm." },
  { icon: Dumbbell, title: "A coach in every pocket", text: "Members see today's workout, last week's weights, rest timers and form photos. No guessing on the gym floor." },
  { icon: LineChart, title: "Progress people can see", text: "Weight, inches, body fat and strength over time, on clear charts trainers can show in ten seconds." },
  { icon: CalendarCheck, title: "Attendance and renewals", text: "Know who's slipping before they quit, and who's due to renew this week." },
  { icon: Users, title: "Built for trainers", text: "Templates, assignments and a member list that fits a busy floor, not a desk." },
  { icon: ShieldCheck, title: "Every gym's data stays private", text: "Each gym's data is isolated at the database level." },
];

export default function Home() {
  return (
    <main>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo className="text-lg" />
        <Link href="/login" className="btn-ghost">Sign in</Link>
      </header>
      <section className="mx-auto max-w-6xl px-6 pb-16 pt-10 md:pt-20">
        <p className="chip bg-brand-soft text-brand">For gyms, trainers and members</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight md:text-6xl">
          Every rep tells a story. <span className="text-brand">Make yours count.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Reptale replaces paper workout cards with an app members actually use. Trainers keep writing plans the way they
          always have. We turn them into a coach in every member&apos;s pocket.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="mailto:hello@reptale.app?subject=Reptale%20pilot" className="btn-brand px-6 py-3 text-base">Join the pilot</a>
          <Link href="/login" className="btn-ghost px-6 py-3 text-base">I already have an account</Link>
        </div>
      </section>
      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-px bg-line md:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="bg-white p-8">
              <f.icon className="h-6 w-6 text-brand" aria-hidden />
              <h2 className="mt-4 font-bold">{f.title}</h2>
              <p className="mt-2 text-sm text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>
      <footer className="mx-auto max-w-6xl px-6 py-10 text-sm text-muted">© {new Date().getFullYear()} Reptale</footer>
    </main>
  );
}
