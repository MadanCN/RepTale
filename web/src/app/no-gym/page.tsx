import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NoGym() {
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="max-w-sm">
        <Logo className="text-xl" />
        <h1 className="mt-6 text-xl font-bold">This website is for gym staff</h1>
        <p className="mt-2 text-muted">Members use the Reptale app on their phone to see workouts and progress. Ask your trainer for the app link.</p>
        <Link href="/login" className="btn-ghost mt-6">Back to sign in</Link>
      </div>
    </main>
  );
}
