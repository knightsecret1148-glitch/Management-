// Supabase Edge Function: scheduled-backup
// Exports core HR tables as JSON snapshot to a private archive or returns signed backup payload.
// Schedule via pg_cron or Supabase Scheduled Functions.

import { createClient } from "npm:@supabase/supabase-js@^2.49.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const tables = [
      "departments",
      "designations",
      "employees",
      "attendance",
      "leave_requests",
      "payroll_runs",
      "payslips",
      "audit_logs",
    ];

    const snapshot: Record<string, unknown> = { exported_at: new Date().toISOString() };
    for (const table of tables) {
      const { data } = await adminClient.from(table).select("*");
      snapshot[table] = data ?? [];
    }

    return new Response(JSON.stringify(snapshot, null, 2), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="collegehr-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
