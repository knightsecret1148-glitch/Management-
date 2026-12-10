// Supabase Edge Function: invite-staff
// Creates or invites an auth.users login account for newly added staff and links public.employees.
// Caller must be an authenticated super_admin or hr_admin.
// Deploy: supabase functions deploy invite-staff

import { createClient } from "npm:@supabase/supabase-js@^2.49.0";

const ALLOWED_ROLES = new Set([
  "super_admin",
  "hr_admin",
  "hod",
  "teaching_staff",
  "non_teaching_staff",
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toUuidOrNull(value: unknown): string | null {
  return typeof value === "string" && UUID_RE.test(value.trim()) ? value.trim() : null;
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = Deno.env.get("APP_URL")?.replace(/\/$/, "");
  const requestOrigin = req.headers.get("Origin") ?? "";
  const isAllowedOrigin =
    (configuredOrigin && requestOrigin === configuredOrigin) ||
    requestOrigin.startsWith("https://") ||
    requestOrigin.startsWith("http://localhost");

  return {
    "Access-Control-Allow-Origin": isAllowedOrigin ? requestOrigin : (configuredOrigin ?? ""),
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-region, x-supabase-client-platform",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Missing authorization token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const token = authHeader.replace("Bearer ", "").trim();
    const {
      data: { user: caller },
      error: authErr,
    } = await adminClient.auth.getUser(token);

    if (authErr || !caller) {
      return new Response(JSON.stringify({ error: "Invalid or expired session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: callerProfile } = await adminClient
      .from("profiles")
      .select("role, full_name")
      .eq("id", caller.id)
      .single();

    if (!callerProfile || !["super_admin", "hr_admin"].includes(callerProfile.role)) {
      return new Response(
        JSON.stringify({ error: "Only Principal or HR Admin can provision staff login accounts" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const rawPhone = typeof body.phone === "string" ? body.phone.replace(/\D/g, "") : "";
    const role = typeof body.role === "string" && ALLOWED_ROLES.has(body.role)
      ? body.role
      : "teaching_staff";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !email.includes("@") || !fullName) {
      return new Response(JSON.stringify({ error: "Valid email and full name are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (password && password.length < 6) {
      return new Response(
        JSON.stringify({ error: "Temporary password must be at least 6 characters" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const e164Phone = rawPhone.length === 10 ? `+91${rawPhone}` : rawPhone ? `+${rawPhone}` : undefined;

    let authUserId: string | null = null;
    let mode: "created" | "invited" = "invited";

    if (password) {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        phone: e164Phone,
        password,
        email_confirm: true,
        phone_confirm: Boolean(e164Phone),
        user_metadata: { full_name: fullName, role },
      });
      if (createErr) {
        return new Response(JSON.stringify({ error: createErr.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      authUserId = created.user?.id ?? null;
      mode = "created";
    } else {
      const { data: invited, error: inviteErr } = await adminClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName, role },
      });
      if (inviteErr) {
        return new Response(JSON.stringify({ error: inviteErr.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      authUserId = invited.user?.id ?? null;
      mode = "invited";
    }

    if (authUserId) {
      // Ensure profile row carries exact role and phone
      await adminClient
        .from("profiles")
        .upsert(
          {
            id: authUserId,
            email,
            phone: e164Phone ?? null,
            full_name: fullName,
            role,
          },
          { onConflict: "id" }
        );

      // Insert or link employee record if employeeCode was supplied
      if (typeof body.employeeCode === "string" && body.employeeCode.trim()) {
        await adminClient.from("employees").upsert(
          {
            profile_id: authUserId,
            employee_code: body.employeeCode.trim(),
            full_name: fullName,
            email,
            phone: rawPhone || e164Phone || "",
            gender: body.gender ?? "Female",
            dob: body.dob ?? "1990-01-01",
            address: body.address ?? "Pune, Maharashtra",
            aadhaar_masked: body.aadhaarMasked ?? "XXXX-XXXX-0000",
            pan_number: body.panNumber ?? null,
            bank_account_number: body.bankAccountNumber ?? null,
            bank_ifsc: body.bankIfsc ?? null,
            bank_name: body.bankName ?? null,
            uan_number: body.uanNumber ?? null,
            qualification: body.qualification ?? null,
            department_id: toUuidOrNull(body.departmentId),
            designation_id: toUuidOrNull(body.designationId),
            shift_id: toUuidOrNull(body.shiftId),
            category: body.category ?? "teaching",
            joining_date: body.joiningDate ?? new Date().toISOString().slice(0, 10),
            ugc_pay_scale: body.ugcPayScale ?? null,
            status: "active",
          },
          { onConflict: "email" }
        );
      }

      await adminClient.from("audit_logs").insert({
        actor_profile_id: caller.id,
        actor_name: callerProfile.full_name,
        action: "EMPLOYEE_AUTH_PROVISIONED",
        entity_type: "profiles",
        entity_id: authUserId,
        details: { email, role, mode },
      });
    }

    return new Response(
      JSON.stringify({ ok: true, userId: authUserId, mode }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
