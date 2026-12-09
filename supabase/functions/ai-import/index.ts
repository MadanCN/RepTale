// ai-import: reads photos of a handwritten workout card or measurement sheet with Claude,
// matches every exercise line to the library, and saves a draft for one-tap confirmation.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding/base64";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const nstr = { type: ["string", "null"] };
const nnum = { type: ["number", "null"] };
const MEASURE_KEYS = [
  "height_cm", "weight_kg", "chest_expanded", "chest_normal", "shoulder", "neck", "arm_normal", "arm_flexed", "forearm", "wrist",
  "abdomen_upper", "abdomen_lower", "waist", "hip", "thigh", "calf", "ankle", "body_fat_pct", "visceral_fat", "resting_metabolism_kcal",
  "bmi", "body_age", "subcutaneous_fat_whole", "subcutaneous_fat_trunk", "subcutaneous_fat_arms", "subcutaneous_fat_legs",
  "muscle_whole", "muscle_trunk", "muscle_arms", "muscle_legs",
];

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "member_name", "plan", "measurement", "unclear"],
  properties: {
    kind: { type: "string", enum: ["plan", "measurement", "unknown"] },
    member_name: nstr,
    unclear: { type: "array", items: { type: "string" }, description: "Words or numbers you could not read with confidence" },
    plan: {
      type: ["object", "null"],
      additionalProperties: false,
      required: ["name", "goal", "period_from", "period_to", "warmup", "cooldown", "notes", "days"],
      properties: {
        name: nstr, goal: nstr, period_from: { ...nstr, description: "YYYY-MM-DD" }, period_to: { ...nstr, description: "YYYY-MM-DD" },
        warmup: nstr, cooldown: nstr, notes: nstr,
        days: {
          type: "array",
          items: {
            type: "object", additionalProperties: false, required: ["title", "exercises"],
            properties: {
              title: { type: "string" },
              exercises: {
                type: "array",
                items: {
                  type: "object", additionalProperties: false,
                  required: ["name", "sets", "reps", "duration_seconds", "section", "notes", "confidence"],
                  properties: {
                    name: { type: "string", description: "Exercise exactly as written, with obvious spelling fixed" },
                    sets: { type: ["integer", "null"] },
                    reps: { ...nstr, description: "e.g. '10', '8-12', '50 total'" },
                    duration_seconds: { type: ["integer", "null"] },
                    section: { type: "string", enum: ["warmup", "main", "abs", "cardio", "cooldown"] },
                    notes: nstr,
                    confidence: { type: "number", description: "0 to 1, how sure you are of this line" },
                  },
                },
              },
            },
          },
        },
      },
    },
    measurement: {
      type: ["object", "null"],
      additionalProperties: false,
      required: ["measured_on", "length_unit", "values"],
      properties: {
        measured_on: { ...nstr, description: "YYYY-MM-DD" },
        length_unit: { type: "string", enum: ["in", "cm"] },
        values: { type: "object", additionalProperties: false, required: MEASURE_KEYS, properties: Object.fromEntries(MEASURE_KEYS.map((k) => [k, nnum])) },
      },
    },
  },
};

const PROMPT = `You are reading photos of a paper card from an Indian gym. It is either a TRAINING SCHEDULE (a workout plan split by day, with sets and reps) or a BODY MEASUREMENT / BODY COMPOSITION sheet.

Plan rules:
- Keep each day's title as written (e.g. "Chest", "Back", "Biceps + Triceps", "Saturday Yoga").
- One entry per exercise line. Write the exercise name as written, fixing only obvious spelling ("Gobblet" -> "Goblet", "Zattman" -> "Zottman"). Keep gym shorthand like D/B, B/B, Pec Dec.
- "4 x 10" or columns Sets=4, Rep=10 -> sets 4, reps "10". "Plank - 1 minute" -> duration_seconds 60, sets 1. "30 sec" -> duration_seconds 30. "Cardio - 20 mins" -> name "Cardio", duration_seconds 1200, section "cardio".
- Abs lines (crunches, leg raises, planks, side plank) go in section "abs". Warm-up and stretching lines go in "warmup" or "cooldown".
- Plan-level warm-up, cool-down, goals and special instructions go in the matching fields, not as exercises. Dates are DD/MM/YY on Indian cards.
- Ignore attendance grids and signatures.

Measurement rules: weights in kg, height in cm; tape measures are usually inches unless "cm" is written. When a cell has two values like "12.5/13.5" for "Arm (N/F)", the first is normal and the second flexed; "11/6" for Forearm/Wrist is forearm 11, wrist 6; "13.5/8" for Calf/Ankle is calf 13.5, ankle 8. When a value is crossed out, use the corrected one. WBF = subcutaneous fat whole body, WBM = muscle whole body, Trunk/Arms/Leg Fat and M likewise. Leave anything not on the sheet as null.

Set kind to "unknown" if it is neither. List anything you could not read in "unclear". Never invent values.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let importId = "";
  try {
    const body = await req.json();
    const { import_id } = body;
    importId = import_id;
    // Read the import as the caller, so row-level security decides access.
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false },
    });
    const { data: imp } = await asUser.from("imports").select("*").eq("id", import_id).maybeSingle();
    if (!imp) return json({ error: "Import not found" }, 404);
    if (body.action === "confirm") return await confirm(admin, asUser, imp, body.extracted);

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      await admin.from("imports").update({ status: "failed", error: "AI reading is not switched on yet (missing ANTHROPIC_API_KEY)." }).eq("id", import_id);
      return json({ error: "AI reading is not switched on yet. Ask the Reptale admin to add the API key." }, 503);
    }

    const images: Anthropic.ImageBlockParam[] = [];
    for (const path of imp.image_paths as string[]) {
      const { data: blob, error } = await admin.storage.from("imports").download(path);
      if (error || !blob) throw new Error(`Could not read photo ${path}`);
      const type = (blob.type || "image/jpeg") as "image/jpeg" | "image/png" | "image/webp";
      images.push({ type: "image", source: { type: "base64", media_type: type, data: encodeBase64(new Uint8Array(await blob.arrayBuffer())) } });
    }

    const client = new Anthropic({ apiKey });
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: [...images, { type: "text", text: PROMPT }] }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);

    if (response.stop_reason === "refusal") throw new Error("The photo could not be processed. Try a clearer photo.");
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") throw new Error("No reading returned");
    const extracted = JSON.parse(text.text);

    // Match each line to the library (gym shorthand aliases + fuzzy match).
    if (extracted.kind === "plan" && extracted.plan) {
      for (const day of extracted.plan.days) {
        for (const ex of day.exercises) {
          const { data: hits } = await admin.rpc("match_exercises", { q: ex.name, p_gym: imp.gym_id, max_results: 3 });
          ex.matches = hits ?? [];
          ex.match = hits?.[0] && hits[0].score >= 0.45 ? hits[0] : null;
        }
      }
    }
    extracted.usage = { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens };
    await admin.from("imports").update({ status: "draft", extracted, error: null }).eq("id", import_id);
    return json({ ok: true, extracted });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (importId && !msg.startsWith("CONFIRM:")) await admin.from("imports").update({ status: "failed", error: msg }).eq("id", importId);
    return json({ error: msg }, 500);
  }
});

// Confirm a draft. Members cannot write plans under row-level security, so this runs with the
// service role after checking that the caller uploaded the import (or is staff of the gym).
// deno-lint-ignore no-explicit-any
async function confirm(admin: any, asUser: any, imp: any, edited?: any) {
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json({ error: "Please sign in again" }, 401);
  const { data: staff } = await asUser.rpc("is_gym_staff", { p_gym: imp.gym_id });
  if (imp.uploaded_by !== user.id && !staff) return json({ error: "Not allowed" }, 403);
  if (imp.status === "confirmed") return json({ ok: true, result_id: imp.result_id });
  const x = edited ?? imp.extracted;
  if (!x) return json({ error: "Nothing to confirm yet" }, 400);
  const memberId = imp.for_member_id ?? user.id;
  const gym = imp.gym_id;
  let resultId: string;

  if (x.kind === "plan" && x.plan) {
    const p = x.plan;
    const { data: plan, error } = await admin.from("plans").insert({
      gym_id: gym, name: p.name || "My plan", goal: p.goal, warmup: p.warmup, cooldown: p.cooldown, notes: p.notes, created_by: user.id,
    }).select("id").single();
    if (error) throw new Error("CONFIRM: " + error.message);
    resultId = plan.id;
    let dpos = 0;
    for (const d of p.days ?? []) {
      const { data: day, error: de } = await admin.from("plan_days").insert({ gym_id: gym, plan_id: plan.id, position: dpos++, title: d.title || `Day ${dpos}` }).select("id").single();
      if (de) throw new Error("CONFIRM: " + de.message);
      const rows = [];
      let epos = 0;
      for (const e of d.exercises ?? []) {
        let exId = e.exercise_id ?? e.match?.id;
        if (!exId) {
          // Keep unknown lines: add them to this gym's own library so nothing on the card is lost.
          const { data: found } = await admin.from("exercises").select("id").eq("gym_id", gym).ilike("name", e.name).maybeSingle();
          exId = found?.id;
          if (!exId) {
            const { data: created, error: ce } = await admin.from("exercises").insert({ gym_id: gym, name: e.name, is_timed: !!e.duration_seconds && !e.reps }).select("id").single();
            if (ce) throw new Error("CONFIRM: " + ce.message);
            exId = created.id;
          }
        }
        rows.push({ gym_id: gym, plan_day_id: day.id, exercise_id: exId, position: epos++, sets: e.sets, reps: e.reps, duration_seconds: e.duration_seconds, section: e.section ?? "main", notes: e.notes });
      }
      if (rows.length) {
        const { error: re } = await admin.from("plan_exercises").insert(rows);
        if (re) throw new Error("CONFIRM: " + re.message);
      }
    }
    await admin.from("plan_assignments").update({ active: false }).eq("member_id", memberId).eq("gym_id", gym).eq("active", true);
    const { error: ae } = await admin.from("plan_assignments").insert({
      gym_id: gym, plan_id: plan.id, member_id: memberId, assigned_by: user.id,
      starts_on: p.period_from ?? new Date().toISOString().slice(0, 10), ends_on: p.period_to,
    });
    if (ae) throw new Error("CONFIRM: " + ae.message);
  } else if (x.kind === "measurement" && x.measurement) {
    const m = x.measurement;
    const { data: row, error } = await admin.from("measurements").insert({
      gym_id: gym, member_id: memberId, recorded_by: user.id, measured_on: m.measured_on ?? new Date().toISOString().slice(0, 10),
      length_unit: m.length_unit ?? "in", ...m.values,
    }).select("id").single();
    if (error) throw new Error("CONFIRM: " + error.message);
    resultId = row.id;
  } else {
    return json({ error: "This photo was not a plan or a measurement sheet" }, 400);
  }
  await admin.from("imports").update({ status: "confirmed", result_id: resultId, extracted: x }).eq("id", imp.id);
  return json({ ok: true, result_id: resultId });
}
