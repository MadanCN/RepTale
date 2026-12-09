"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Copy, Plus, Trash2, Bookmark } from "lucide-react";

export function NewPlanButton({ gymId }: { gymId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn-brand" disabled={busy} onClick={async () => {
      setBusy(true);
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const { data } = await supabase.from("plans").insert({ gym_id: gymId, name: "New plan", created_by: auth.user?.id }).select("id").single();
      if (data) {
        await supabase.from("plan_days").insert({ gym_id: gymId, plan_id: data.id, position: 1, title: "Day 1" });
        router.push(`/plans/${data.id}`);
      } else setBusy(false);
    }}><Plus className="h-4 w-4" /> New plan</button>
  );
}

export function PlanRowActions({ id, name, isTemplate }: { id: string; name: string; isTemplate: boolean }) {
  const router = useRouter();
  const supabase = createClient();
  return (
    <div className="flex gap-1">
      <button className="btn-ghost px-2 py-1 text-xs" title="Duplicate" onClick={async () => { const { data } = await supabase.rpc("copy_plan", { p_plan: id, p_name: `${name} (copy)`, p_template: isTemplate }); if (data) router.push(`/plans/${data}`); }}><Copy className="h-3.5 w-3.5" /> Duplicate</button>
      {!isTemplate && <button className="btn-ghost px-2 py-1 text-xs" onClick={async () => { await supabase.rpc("copy_plan", { p_plan: id, p_name: `${name} (template)`, p_template: true }); router.refresh(); }}><Bookmark className="h-3.5 w-3.5" /> Save as template</button>}
      <button className="btn-ghost px-2 py-1 text-xs text-bad" onClick={async () => { if (confirm(`Delete "${name}"? Members assigned to it lose the plan.`)) { await supabase.from("plans").delete().eq("id", id); router.refresh(); } }} aria-label={`Delete ${name}`}><Trash2 className="h-3.5 w-3.5" /></button>
    </div>
  );
}
