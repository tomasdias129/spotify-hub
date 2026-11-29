// Supabase Edge Function: transforma um pedido ("músicas calmas para estudar")
// numa lista de músicas, usando a IA Gemini da Google (tem plano grátis).
// A app depois procura cada música no Spotify.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Modelos a tentar por ordem. Podes escolher outro com o secret GEMINI_MODEL.
// Se um estiver sobrecarregado (503), passa ao seguinte.
// Os "lite" vêm primeiro: são rápidos e chegam bem para escolher músicas.
const MODELS = [
  Deno.env.get("GEMINI_MODEL"),
  "gemini-flash-lite-latest",
  "gemini-2.5-flash-lite",
  "gemini-flash-latest",
  "gemini-2.5-flash",
].filter(Boolean) as string[];

// Formas de pedir, da melhor para a mais simples. Se um modelo recusar
// uma opção (erro 400), tenta a forma seguinte em vez de desistir.
type Variant = { thinkingOff: boolean; schema: boolean };
const VARIANTS: Variant[] = [
  { thinkingOff: true, schema: true },
  { thinkingOff: false, schema: true },
  { thinkingOff: false, schema: false },
];
const SCHEMA_HINT = `Answer ONLY with JSON in this exact shape: {"name": string, "description": string, "songs": [{"title": string, "artist": string}]}`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING", description: "Nome curto e criativo para a playlist" },
    description: { type: "STRING", description: "Uma frase a descrever a playlist" },
    songs: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { title: { type: "STRING" }, artist: { type: "STRING" } },
        required: ["title", "artist"],
      },
    },
  },
  required: ["name", "description", "songs"],
};

const SYSTEM = `You build Spotify playlists from a short request.
Pick real, well-known recordings that exist on Spotify; use each song's original title and its main artist exactly as they appear on Spotify.
Match the mood, genre, era and language the request asks for, mix popular songs with a few less obvious ones, and never repeat a song.
Write the playlist name and description in European Portuguese (Portugal), unless the request is written in another language.`;

async function callModel(key: string, model: string, prompt: string, count: number, v: Variant) {
  const generationConfig: Record<string, unknown> = { responseMimeType: "application/json", temperature: 0.9 };
  if (v.schema) generationConfig.responseSchema = SCHEMA;
  // Escolher músicas não precisa de "pensar": responde muito mais depressa.
  if (v.thinkingOff) generationConfig.thinkingConfig = { thinkingBudget: 0 };
  const t0 = Date.now();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(25_000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: v.schema ? SYSTEM : `${SYSTEM}\n${SCHEMA_HINT}` }] },
      contents: [{ role: "user", parts: [{ text: `Request: ${prompt}\nNumber of songs: ${count}` }] }],
      generationConfig,
    }),
  });
  // deno-lint-ignore no-explicit-any
  const data: any = await res.json().catch(() => ({}));
  const detail = data?.error ? `${data.error.message} ${JSON.stringify(data.error.details ?? "").slice(0, 300)}` : "";
  console.log(`[gemini] ${model} ${JSON.stringify(v)} -> ${res.status} em ${Date.now() - t0} ms ${detail}`);
  return { res, data };
}

async function askGemini(key: string, prompt: string, count: number) {
  const started = Date.now();
  let lastError = "";
  let busy = false;
  for (const model of MODELS) {
    for (const v of VARIANTS) {
      // Não passar de ~70 s no total (o Supabase corta pedidos muito longos).
      if (Date.now() - started > 70_000) break;
      // deno-lint-ignore no-explicit-any
      let res: Response, data: any;
      try {
        ({ res, data } = await callModel(key, model, prompt, count, v));
      } catch (e) {
        console.log(`[gemini] ${model} falhou: ${(e as Error).name} ${(e as Error).message}`);
        busy = true;
        lastError = `Modelo ${model} demorou demasiado`;
        break; // modelo lento: passa ao seguinte
      }
      const msg: string = data?.error?.message ?? "";
      if (res.status === 400 && /api key/i.test(msg)) throw new HttpError(500, "A chave da Gemini é inválida.");
      if (res.status === 400) {
        lastError = `Erro da IA: ${msg || res.status}`;
        continue; // opção recusada: tenta uma forma mais simples
      }
      if (res.status === 503 || res.status === 500 || res.status === 504) {
        busy = true;
        lastError = `Modelo ${model} ocupado`;
        break;
      }
      if (res.status === 404) {
        lastError = `Modelo ${model} não encontrado`;
        break;
      }
      if (res.status === 429) throw new HttpError(429, "Atingiste o limite grátis da Gemini por agora. Tenta mais tarde.");
      if (res.status === 403) throw new HttpError(502, `Erro da IA: ${msg || res.status}`);
      if (!res.ok) {
        lastError = `Erro da IA (${res.status}): ${msg}`;
        break;
      }

      const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
      if (!text) {
        lastError = "A IA não conseguiu criar esta playlist. Tenta outro pedido.";
        break;
      }
      try {
        // Por segurança, tira ```json ... ``` se a IA o tiver posto.
        return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
      } catch {
        lastError = "A IA respondeu num formato inesperado. Tenta outra vez.";
        continue;
      }
    }
  }
  if (busy && !lastError.startsWith("Erro")) throw new HttpError(503, "Os servidores da Gemini estão muito ocupados agora. Tenta outra vez daqui a uns minutos.");
  throw new HttpError(502, lastError || "Nenhum modelo disponível");
}

// Aceita o nome certo e variações comuns (minúsculas, espaços, outros nomes).
const KEY_NAMES = ["GEMINI_API_KEY", "GEMINI_KEY", "GOOGLE_API_KEY", "GOOGLE_GEMINI_API_KEY", "GEMINI"];
function findGeminiKey(): string | null {
  const env = Deno.env.toObject();
  for (const [name, value] of Object.entries(env)) {
    const n = name.trim().toUpperCase().replace(/[\s-]+/g, "_");
    if (n !== "GEMINI_MODEL" && (KEY_NAMES.includes(n) || n.includes("GEMINI")) && value.trim()) return value.trim();
  }
  return null;
}
const SYSTEM_PREFIXES = ["SUPABASE_", "SB_", "DENO_", "AWS_", "LAMBDA_"];
const SYSTEM_NAMES = new Set(["HOME", "PATH", "HOSTNAME", "PWD", "LANG", "TZ", "USER", "SHLVL", "TERM", "EXECUTION_ID", "VERSION"]);
function customSecretNames() {
  return Object.keys(Deno.env.toObject())
    .filter((n) => !SYSTEM_NAMES.has(n) && !SYSTEM_PREFIXES.some((p) => n.startsWith(p)))
    .map((n) => JSON.stringify(n)) // com aspas, para se verem espaços
    .sort();
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não suportado" }, 405);

  // 1. Quem está a pedir? (token da sessão Supabase da app)
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return json({ error: "Tens de entrar na tua conta da Hub (☁️ Sincronização)." }, 401);

  // 2. Validar o pedido
  let body: { prompt?: unknown; count?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Pedido inválido" }, 400);
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 500) : "";
  const count = Math.min(50, Math.max(5, Number(body.count) || 20));
  if (!prompt) return json({ error: "Escreve o que queres ouvir." }, 400);

  const key = findGeminiKey();
  if (!key) {
    // Mostra só os NOMES dos secrets criados por ti (nunca os valores), para ajudar a encontrar o erro.
    const names = customSecretNames();
    return json({
      error: `Falta configurar a chave da Gemini (GEMINI_API_KEY) no Supabase. Secrets encontrados neste projeto: ${names.length ? names.join(", ") : "nenhum"}.`,
    }, 500);
  }

  // 3. Tem acesso e ainda não passou o limite diário?
  const { data: allowed, error: rpcErr } = await admin.rpc("ai_register_use", { p_user: userData.user.id });
  if (rpcErr) return json({ error: rpcErr.message }, 500);
  if (!allowed) return json({ error: "Sem acesso à IA ou limite diário atingido." }, 403);

  // 4. Pedir à IA
  try {
    const result = await askGemini(key, prompt, count);
    const songs = Array.isArray(result?.songs) ? result.songs : [];
    return json({
      name: String(result?.name ?? "Playlist IA").slice(0, 100),
      description: String(result?.description ?? "").slice(0, 300),
      songs: songs
        .filter((s: { title?: unknown; artist?: unknown }) => typeof s?.title === "string" && typeof s?.artist === "string")
        .slice(0, count),
    });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return json({ error: "A IA respondeu num formato inesperado. Tenta outra vez." }, 502);
    return json({ error: (e as Error).message }, 500);
  }
});
