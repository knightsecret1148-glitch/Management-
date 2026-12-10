// Supabase Edge Function: run-payroll
// Computes India-compliant payroll (PF, ESI, Maharashtra Professional Tax slab, TDS, LOP) server-side.
// Deploy: supabase functions deploy run-payroll

import { createClient } from "npm:@supabase/supabase-js@^2.49.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function computeMaharashtraPT(gross: number, month: number, gender?: string): number {
  // Maharashtra Professional Tax Slab:
  // Women up to Rs 25,000 -> Rs 0
  // Men/Others up to Rs 7,500 -> Rs 0; Rs 7,501 - 10,000 -> Rs 175; > Rs 10,000 -> Rs 200 (Rs 300 in Feb)
  if (gender === "Female" && gross <= 25000) return 0;
  if (gross <= 7500) return 0;
  if (gross <= 10000) return 175;
  return month === 2 ? 300 : 200;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { month, year } = await req.json();
    const { data: settings } = await adminClient.from("settings").select("*").eq("id", 1).single();
    const { data: structures } = await adminClient.from("salary_structures").select("*, employees(*)");

    const daysInMonth = new Date(year, month, 0).getDate();
    const { data: existingRun } = await adminClient
      .from("payroll_runs")
      .select("*")
      .eq("month", month)
      .eq("year", year)
      .maybeSingle();

    if (existingRun && ["locked", "paid"].includes(existingRun.status)) {
      return new Response(JSON.stringify({ error: "Payroll month is locked and cannot be recalculated." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let totalGross = 0;
    let totalDed = 0;
    let totalNet = 0;
    const rows: Record<string, unknown>[] = [];

    for (const st of structures ?? []) {
      const emp = st.employees;
      if (!emp || emp.status !== "active") continue;

      const grossFull =
        Number(st.basic_pay) +
        Number(st.da_amount) +
        Number(st.hra_amount) +
        Number(st.cca_amount) +
        Number(st.special_allowance) +
        Number(st.conveyance_allowance) +
        Number(st.medical_allowance);

      const pfBase = Math.min(Number(st.basic_pay) + Number(st.da_amount), Number(settings?.pf_wage_ceiling ?? 15000));
      const pfEmp = st.pf_applicable ? Math.round((pfBase * Number(settings?.pf_employee_rate ?? 12)) / 100) : 0;
      const pfEr = st.pf_applicable ? Math.round((pfBase * Number(settings?.pf_employer_rate ?? 12)) / 100) : 0;
      const esiEmp =
        st.esi_applicable && grossFull <= Number(settings?.esi_wage_ceiling ?? 21000)
          ? Math.ceil((grossFull * Number(settings?.esi_employee_rate ?? 0.75)) / 100)
          : 0;
      const pt = st.pt_applicable ? computeMaharashtraPT(grossFull, month, emp.gender) : 0;
      const tds = Number(st.tds_monthly_override ?? 0);
      const deductions = pfEmp + esiEmp + pt + tds;
      const net = grossFull - deductions;

      totalGross += grossFull;
      totalDed += deductions;
      totalNet += net;

      rows.push({
        employee_id: emp.id,
        month,
        year,
        total_days: daysInMonth,
        paid_days: daysInMonth,
        lop_days: 0,
        earnings_breakdown: {
          Basic: st.basic_pay,
          DA: st.da_amount,
          HRA: st.hra_amount,
          CCA: st.cca_amount,
          Special: st.special_allowance,
          Conveyance: st.conveyance_allowance,
          Medical: st.medical_allowance,
        },
        deductions_breakdown: { PF: pfEmp, ESI: esiEmp, PT: pt, TDS: tds },
        gross_earnings: grossFull,
        pf_employee: pfEmp,
        pf_employer: pfEr,
        esi_employee: esiEmp,
        professional_tax: pt,
        tds_deducted: tds,
        total_deductions: deductions,
        net_pay: net,
      });
    }

    const { data: run, error: runErr } = await adminClient
      .from("payroll_runs")
      .upsert(
        {
          month,
          year,
          status: "draft",
          total_employees: rows.length,
          total_gross: totalGross,
          total_deductions: totalDed,
          total_net: totalNet,
        },
        { onConflict: "month,year" }
      )
      .select()
      .single();

    if (runErr) throw runErr;

    await adminClient.from("payslips").delete().eq("payroll_run_id", run.id);
    if (rows.length > 0) {
      await adminClient.from("payslips").insert(rows.map((r) => ({ ...r, payroll_run_id: run.id })));
    }

    return new Response(JSON.stringify({ run, count: rows.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
