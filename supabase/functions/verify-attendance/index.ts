// Supabase Edge Function: verify-attendance
// Server-side authoritative timestamp, geo-fence validation, anti-spoofing & rate limiting.
// Deploy: supabase functions deploy verify-attendance

import { createClient } from "npm:@supabase/supabase-js@^2.49.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization" }), { status: 401, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authErr } = await adminClient.auth.getUser(token);
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401, headers: corsHeaders });
    }

    const body = await req.json();
    const { action, latitude, longitude, accuracy, selfiePath, outsideReason, deviceInfo, faceMatchScore } = body;

    if (typeof accuracy !== "number" || Number.isNaN(accuracy) || accuracy < 0) {
      return new Response(JSON.stringify({ error: "Invalid GPS accuracy reading." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: appSettings } = await adminClient
      .from("settings")
      .select("max_gps_accuracy_m")
      .eq("id", 1)
      .maybeSingle();
    const maxAccuracyAllowed = Number(appSettings?.max_gps_accuracy_m ?? 100);

    const { data: employee } = await adminClient
      .from("employees")
      .select("*, shifts(*)")
      .eq("profile_id", user.id)
      .single();

    if (!employee) {
      return new Response(JSON.stringify({ error: "Employee record not linked" }), { status: 404, headers: corsHeaders });
    }

    // Server-side rate limit: prevent duplicate punch within 60 seconds
    const now = new Date();
    const istDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);

    const { data: existing } = await adminClient
      .from("attendance")
      .select("*")
      .eq("employee_id", employee.id)
      .eq("attendance_date", istDate)
      .maybeSingle();

    if (existing && now.getTime() - new Date(existing.updated_at).getTime() < 60_000) {
      return new Response(JSON.stringify({ error: "Rate limit: Please wait 60 seconds between attendance punches." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Geo-fence check against active campuses
    const { data: campuses } = await adminClient.from("campus_locations").select("*").eq("is_active", true);
    let nearestCampus: Record<string, unknown> | null = null;
    let minDistance = Infinity;

    for (const c of campuses ?? []) {
      const dist = haversineMeters(latitude, longitude, c.latitude, c.longitude);
      if (dist < minDistance) {
        minDistance = dist;
        nearestCampus = c;
      }
    }

    const withinFence = nearestCampus ? minDistance <= (nearestCampus.radius_meters as number) : false;
    const allowOutside = nearestCampus ? Boolean(nearestCampus.allow_outside_request) : false;

    if (!withinFence && !allowOutside) {
      return new Response(
        JSON.stringify({ error: `You are outside campus (${Math.round(minDistance)}m away).` }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!withinFence && allowOutside && !outsideReason) {
      return new Response(
        JSON.stringify({ error: "Outside campus detected. Please provide a reason for the approval queue." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Anti-spoof checks (flag low GPS accuracy rather than blocking indoor/Wi-Fi fixes)
    const antiSpoofFlags: string[] = [];
    if (accuracy > maxAccuracyAllowed) {
      antiSpoofFlags.push("LOW_GPS_ACCURACY");
    }
    const { data: recentLogs } = await adminClient
      .from("attendance")
      .select("check_in_lat, check_in_lng")
      .eq("employee_id", employee.id)
      .order("attendance_date", { ascending: false })
      .limit(3);

    const repeatedCoords = (recentLogs ?? []).some(
      (r) => r.check_in_lat === latitude && r.check_in_lng === longitude
    );
    if (repeatedCoords) antiSpoofFlags.push("REPEATED_IDENTICAL_COORDS");
    if (typeof faceMatchScore === "number" && faceMatchScore < 72) antiSpoofFlags.push("LOW_FACE_MATCH");

    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

    if (action === "check_in") {
      const shiftStart = employee.shifts?.start_time ?? "08:00:00";
      const grace = employee.shifts?.grace_minutes ?? 15;
      const istParts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(now);
      const [curH, curM] = istParts.split(":").map(Number);
      const [shH, shM] = shiftStart.split(":").map(Number);
      const lateMins = Math.max(0, curH * 60 + curM - (shH * 60 + shM + grace));

      const { data: inserted, error: insErr } = await adminClient
        .from("attendance")
        .upsert({
          employee_id: employee.id,
          attendance_date: istDate,
          shift_id: employee.shift_id,
          campus_id: nearestCampus?.id ?? null,
          check_in_at: now.toISOString(),
          check_in_lat: latitude,
          check_in_lng: longitude,
          check_in_accuracy: accuracy,
          distance_from_campus_m: Math.round(minDistance),
          within_geofence: withinFence,
          outside_request_status: withinFence ? null : "pending_admin",
          outside_reason: outsideReason ?? null,
          check_in_selfie_path: selfiePath,
          face_match_score: faceMatchScore ?? null,
          is_suspicious: antiSpoofFlags.length > 0,
          anti_spoof_flags: antiSpoofFlags,
          device_info: deviceInfo ?? {},
          ip_address: clientIp,
          status: lateMins > 0 ? "late" : "present",
          late_minutes: lateMins,
        }, { onConflict: "employee_id,attendance_date" })
        .select()
        .single();

      if (insErr) throw insErr;
      return new Response(JSON.stringify({ attendance: inserted }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } else {
      if (!existing?.check_in_at) {
        return new Response(JSON.stringify({ error: "No check-in found for today" }), { status: 400, headers: corsHeaders });
      }
      const workingMinutes = Math.round((now.getTime() - new Date(existing.check_in_at).getTime()) / 60000);
      const { data: updated, error: updErr } = await adminClient
        .from("attendance")
        .update({
          check_out_at: now.toISOString(),
          check_out_lat: latitude,
          check_out_lng: longitude,
          check_out_selfie_path: selfiePath,
          working_minutes: workingMinutes,
          status: workingMinutes < (employee.shifts?.half_day_minutes ?? 240) ? "half_day" : existing.status,
        })
        .eq("id", existing.id)
        .select()
        .single();

      if (updErr) throw updErr;
      return new Response(JSON.stringify({ attendance: updated }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
