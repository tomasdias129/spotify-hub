import { useState } from 'react'
import { Link } from 'react-router-dom'
import { signIn, signOut, signUp, syncNow, useSync } from '../lib/sync'

function translate(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'Email ou password errados.'
  if (/email not confirmed/i.test(msg)) return 'Ainda não confirmaste o email. Abre o link que recebeste.'
  if (/already registered/i.test(msg)) return 'Já existe uma conta com este email. Usa "Entrar".'
  if (/at least 6 characters/i.test(msg)) return 'A password tem de ter pelo menos 6 caracteres.'
  if (/rate limit/i.test(msg)) return 'Demasiadas tentativas. Espera uns minutos.'
  return msg
}

export default function Account() {
  const sync = useSync()
  const [mode, setMode] = useState<'signin' | 'signup'>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      if (mode === 'signup') {
        const { needsConfirmation } = await signUp(email.trim(), password)
        if (needsConfirmation) {
          setInfo('Conta criada! Enviámos-te um email: abre o link para confirmar e depois volta aqui e carrega em "Entrar".')
          setMode('signin')
        }
      } else {
        await signIn(email.trim(), password)
      }
    } catch (err) {
      setError(translate((err as Error).message))
    }
    setBusy(false)
  }

  if (sync.session) {
    return (
      <div className="page">
        <Link to="/estudo" className="back">← Estudo</Link>
        <h1>☁️ Sincronização</h1>
        <div className="card form">
          <p style={{ margin: 0 }}>
            Ligado como <strong>{sync.session.user.email}</strong>
          </p>
          <p className="muted small" style={{ margin: 0 }}>
            {sync.status === 'syncing' && '⏳ A sincronizar…'}
            {sync.status === 'ok' && sync.lastSync && `✅ Sincronizado às ${new Date(sync.lastSync).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`}
            {sync.status === 'error' && `⚠️ Erro: ${sync.error}`}
          </p>
          <p className="muted small" style={{ margin: 0 }}>
            As tuas disciplinas, exames, sessões de estudo e definições ficam iguais em todos os dispositivos onde entrares com esta conta.
          </p>
          <div className="form-buttons">
            <button className="btn btn-primary" onClick={() => void syncNow()} disabled={sync.status === 'syncing'}>
              Sincronizar agora
            </button>
            <button className="btn btn-ghost" onClick={() => void signOut()}>
              Sair
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <Link to="/estudo" className="back">← Estudo</Link>
      <h1>☁️ Sincronização</h1>
      <p className="muted">
        Cria uma conta para teres o teu estudo igual no iPhone e no computador. Usa o mesmo email e password nos dois.
      </p>
      <div className="segmented" style={{ marginBottom: 16 }}>
        <button className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Criar conta</button>
        <button className={mode === 'signin' ? 'active' : ''} onClick={() => setMode('signin')}>Entrar</button>
      </div>
      <form className="card form" onSubmit={submit}>
        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Password {mode === 'signup' && '(mínimo 6 caracteres)'}</span>
          <input
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <div className="error-box">{error}</div>}
        {info && <div className="success">{info}</div>}
        <div className="form-buttons">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? '…' : mode === 'signup' ? 'Criar conta' : 'Entrar'}
          </button>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Os dados que já tens neste dispositivo são juntados com os da conta, não se perde nada.
        </p>
      </form>
    </div>
  )
}
