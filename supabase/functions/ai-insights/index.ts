// Supabase Edge Function: ai-insights
// Calls Gemini API strictly server-side using GEMINI_API_KEY from Supabase Secrets.
// Deploy: supabase functions deploy ai-insights

import { GoogleGenAI } from "npm:@google/genai@^1.0.0";
import { createClient } from "npm:@supabase/supabase-js@^2.49.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");

    if (!geminiApiKey) {
      return new Response(JSON.stringify({ error: "GEMINI_API_KEY secret not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { query, mode = "qa", hrContext } = await req.json();
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });

    const systemInstruction =
      mode === "monthly_report"
        ? "You are an experienced Senior College HR Director in India. Draft a crisp, formal monthly HR executive summary covering attendance compliance, department late trends, leave utilization, and payroll readiness. Use INR currency and academic terminology."
        : "You are CollegeHR Pro's HR Analytics Assistant for an Indian Senior College (Arts, Science & Commerce). Answer questions accurately using the provided HR snapshot. Be concise, factual, and formatted in clean Markdown.";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `HR Data Snapshot:\n${JSON.stringify(hrContext ?? {}, null, 2)}\n\nRequest:\n${query}`,
      config: { systemInstruction },
    });

    return new Response(JSON.stringify({ answer: response.text ?? "" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
