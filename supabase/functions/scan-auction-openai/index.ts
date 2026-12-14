import { corsHeaders } from "../_shared/cors.ts";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MODEL = Deno.env.get("OPENAI_VISION_MODEL") || "gpt-4.1-mini";
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function decodeImage(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([\s\S]+)$/i);
  if (!match) throw new Error("Unsupported image. Use PNG, JPG or WEBP.");
  const base64 = match[2].replace(/\s/g, "");
  if (Math.floor(base64.length * 0.75) > MAX_IMAGE_BYTES) throw new Error("Processed auction image exceeds the 8 MB limit.");
  return { mime: match[1].toLowerCase(), base64 };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  try {
    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) return json({ success: false, error: "OPENAI_API_KEY is not configured in Supabase Secrets." }, 500);
    const body = await req.json();
    if (typeof body.image !== "string") return json({ success: false, error: "Processed auction image not received." }, 400);
    const { mime, base64 } = decodeImage(body.image);
    const mode = body.mode === "smart-auction" ? "smart-auction" : "manual";
    const prompt = mode === "smart-auction"
      ? `You are an exact visual data extractor for a Top Eleven auction table. The image is a horizontal composition of FOUR vertical crops, in this exact order: (1) POSITION, (2) AGE, (3) OVR, (4) AUCTION PRICE. Each crop contains the same vertical band of the original game screen, so rows at the same vertical level belong to the same player. Read from top to bottom and align the four columns by row. The position column may contain one or multiple position badges (for example DL or MR AMR). The age and OVR columns contain integers. Auction price must be returned as the visible text including suffix when present (for example 12.1M, 9M). The player's name is not included in these crops: always return name as null. Return a JSON object with a players array. Each item must have name:null, age (integer or null), overall (integer or null), marketValue (string exactly as displayed, or null), position (space-separated Top Eleven codes or null), confidence (high, medium, or low), notes (array of strings). Valid positions: GK, DL, DC, DR, DMC, ML, MC, MR, AML, AMC, AMR, ST. Do not infer missing values, do not invent rows, and use null for unreadable fields. Ignore horizontal separators and blank space; do not treat them as players. If no auction rows are visible, return {"players":[]}. Return JSON only.`
      : `You are an exact visual data extractor for the Top Eleven football game. Read the clearly visible player information in this image. Return a JSON object with a players array. Each item must have name (string or null), age (integer or null), overall (integer or null), marketValue (string exactly as displayed, or null), position (space-separated Top Eleven codes or null), confidence (high, medium, or low), notes (array of strings). Valid positions: GK, DL, DC, DR, DMC, ML, MC, MR, AML, AMC, AMR, ST. Do not infer missing values or invent values; use null for unreadable fields. If the image shows a single player profile, return one player. If no Top Eleven player data is visible, return {"players":[]}. Return JSON only.`;
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        input: [{ role: "user", content: [{ type: "input_text", text: prompt }, { type: "input_image", image_url: `data:${mime};base64,${base64}`, detail: "high" }] }],
        text: { format: { type: "json_object" } },
        max_output_tokens: 1600,
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      console.error("OpenAI Vision error", payload);
      return json({ success: false, error: payload?.error?.message || "OpenAI Vision request failed." }, response.status === 429 ? 429 : 502);
    }
    const outputText = payload.output?.flatMap((item: any) => item.content || []).filter((part: any) => part.type === "output_text").map((part: any) => part.text).join("") || "";
    let parsed: any;
    try { parsed = JSON.parse(outputText); }
    catch { return json({ success: false, error: "OpenAI Vision returned an invalid response. Try a clearer screenshot." }, 502); }
    const players = (Array.isArray(parsed.players) ? parsed.players : []).slice(0, 20).map((player: any) => ({
      name: mode === "smart-auction" ? null : (typeof player.name === "string" ? player.name.trim().slice(0, 50) : null),
      age: Number.isInteger(player.age) && player.age >= 1 && player.age <= 100 ? player.age : null,
      overall: Number.isInteger(player.overall) && player.overall >= 1 && player.overall <= 999 ? player.overall : null,
      marketValue: typeof player.marketValue === "string" ? player.marketValue.trim().slice(0, 30) : null,
      position: typeof player.position === "string" ? player.position.trim().toUpperCase().slice(0, 24) : null,
      confidence: ["high", "medium", "low"].includes(player.confidence) ? player.confidence : "medium",
      notes: Array.isArray(player.notes) ? player.notes.filter((note: unknown) => typeof note === "string").slice(0, 4) : [],
    }));
    return json({ success: true, players, model: MODEL });
  } catch (error) {
    return json({ success: false, error: error instanceof Error ? error.message : "Unexpected scanner error." }, 400);
  }
});
