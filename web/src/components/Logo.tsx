export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight ${className}`}>
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand text-white text-sm">R</span>
      Reptale
    </span>
  );
}
