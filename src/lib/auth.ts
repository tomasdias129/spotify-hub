// Login com o Spotify usando "Authorization Code + PKCE".
// Não precisa de servidor nem de password secreta: o Client ID é público.

export const CLIENT_ID = 'ae880866560c4631bbc0a1ca68343b8f'

// Tem de ser exatamente igual ao Redirect URI configurado no Spotify Dashboard.
export const REDIRECT_URI = `${window.location.origin}${import.meta.env.BASE_URL}callback`

// Pedimos já todas as permissões que as próximas fases vão precisar,
// para não teres de voltar a dar autorização mais tarde.
const SCOPES = [
  'user-read-private',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-private',
  'playlist-modify-public',
  'ugc-image-upload',
  'user-top-read',
  'user-read-recently-played',
  'user-read-currently-playing',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-library-read',
].join(' ')

const KEY = 'hub.tokens'
const VERIFIER_KEY = 'hub.pkce_verifier'

export interface Tokens {
  access_token: string
  refresh_token: string
  expires_at: number // ms desde 1970
}

function randomString(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const values = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(values, (v) => chars[v % chars.length]).join('')
}

async function sha256Base64Url(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

export async function login(): Promise<void> {
  const verifier = randomString(64)
  localStorage.setItem(VERIFIER_KEY, verifier)
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: await sha256Base64Url(verifier),
  })
  window.location.href = `https://accounts.spotify.com/authorize?${params}`
}

function saveTokens(data: { access_token: string; refresh_token?: string; expires_in: number }) {
  const old = getTokens()
  const tokens: Tokens = {
    access_token: data.access_token,
    // O Spotify às vezes não devolve um refresh_token novo: mantemos o antigo.
    refresh_token: data.refresh_token ?? old?.refresh_token ?? '',
    expires_at: Date.now() + data.expires_in * 1000,
  }
  localStorage.setItem(KEY, JSON.stringify(tokens))
  return tokens
}

export function getTokens(): Tokens | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Tokens) : null
  } catch {
    return null
  }
}

export function logout() {
  localStorage.removeItem(KEY)
  localStorage.removeItem(VERIFIER_KEY)
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error_description || err.error || `Erro ${res.status}`)
  }
  return saveTokens(await res.json())
}

// Chamado na página /callback depois de aceitares no Spotify.
export async function handleCallback(code: string) {
  const verifier = localStorage.getItem(VERIFIER_KEY)
  if (!verifier) throw new Error('Sessão de login perdida. Tenta entrar outra vez.')
  await tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier,
  })
  localStorage.removeItem(VERIFIER_KEY)
}

let refreshing: Promise<Tokens> | null = null

// Devolve um access token válido, renovando-o se estiver quase a expirar.
export async function getAccessToken(): Promise<string> {
  const tokens = getTokens()
  if (!tokens) throw new Error('not_logged_in')
  if (Date.now() < tokens.expires_at - 60_000) return tokens.access_token
  refreshing ??= tokenRequest({
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh_token,
  }).finally(() => (refreshing = null))
  return (await refreshing).access_token
}
