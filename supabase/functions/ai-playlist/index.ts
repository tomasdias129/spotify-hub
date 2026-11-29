// Supabase Edge Function: transforma um pedido ("músicas calmas para estudar")
// numa lista de músicas, usando o Claude. A app depois procura-as no Spotify.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", description: "Nome curto e criativo para a playlist" },
    description: { type: "string", description: "Uma frase a descrever a playlist" },
    songs: {
      type: "array",
      items: {
        type: "object",
        properties: { title: { type: "string" }, artist: { type: "string" } },
        required: ["title", "artist"],
        additionalProperties: false,
      },
    },
  },
  required: ["name", "description", "songs"],
  additionalProperties: false,
};

const SYSTEM = `You build Spotify playlists from a short request.
Pick real, well-known recordings that exist on Spotify; use each song's original title and its main artist exactly as they appear on Spotify.
Match the mood, genre, era and language the request asks for, mix popular songs with a few less obvious ones, and never repeat a song.
Write the playlist name and description in European Portuguese (Portugal), unless the request is written in another language.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não suportado" }, 405);

  // 1. Quem está a pedir? (token da sessão Supabase da app)
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return json({ error: "Tens de entrar na tua conta da Hub (☁️ Sincronização)." }, 401);

  // 2. Tem acesso e ainda não passou o limite diário?
  const { data: allowed, error: rpcErr } = await admin.rpc("ai_register_use", { p_user: userData.user.id });
  if (rpcErr) return json({ error: rpcErr.message }, 500);
  if (!allowed) return json({ error: "Sem acesso à IA ou limite diário atingido." }, 403);

  // 3. Validar o pedido
  let body: { prompt?: unknown; count?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Pedido inválido" }, 400);
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 500) : "";
  const count = Math.min(50, Math.max(5, Number(body.count) || 20));
  if (!prompt) return json({ error: "Escreve o que queres ouvir." }, 400);

  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "Falta configurar a chave da API do Claude no Supabase." }, 500);

  // 4. Pedir ao Claude
  try {
    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: `Request: ${prompt}\nNumber of songs: ${count}` }],
    });

    if (response.stop_reason === "refusal") return json({ error: "A IA não conseguiu criar esta playlist. Tenta outro pedido." }, 422);
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return json({ error: "Resposta vazia da IA." }, 502);
    const result = JSON.parse(text.text);
    result.songs = (result.songs ?? []).slice(0, count);
    return json(result);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "A IA está ocupada. Tenta daqui a um minuto." }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "A chave da API do Claude é inválida." }, 500);
    if (e instanceof Anthropic.APIError) return json({ error: `Erro da IA (${e.status}): ${e.message}` }, 502);
    return json({ error: (e as Error).message }, 500);
  }
});
