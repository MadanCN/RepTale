"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, ClipboardList, Camera, CalendarCheck, UserCog, Shield, Library } from "lucide-react";

const items = [
  { href: "/dashboard", label: "Today", icon: LayoutDashboard },
  { href: "/members", label: "Members", icon: Users },
  { href: "/plans", label: "Plans", icon: ClipboardList },
  { href: "/import", label: "Photo import", icon: Camera },
  { href: "/attendance", label: "Attendance", icon: CalendarCheck },
  { href: "/exercises", label: "Exercises", icon: Library },
  { href: "/team", label: "Trainers", icon: UserCog, ownerOnly: true },
  { href: "/admin", label: "Super Admin", icon: Shield, adminOnly: true },
];

export function Nav({ isOwner, isAdmin }: { isOwner: boolean; isAdmin: boolean }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Main">
      {items
        .filter((i) => (!i.ownerOnly || isOwner) && (!i.adminOnly || isAdmin))
        .map((i) => {
          const active = path === i.href || path.startsWith(i.href + "/");
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                active ? "bg-ink text-white" : "text-ink-2 hover:bg-white"
              }`}
            >
              <i.icon className="h-4 w-4" aria-hidden />
              {i.label}
            </Link>
          );
        })}
    </nav>
  );
}
