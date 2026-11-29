import { useEffect, useRef, useState } from 'react'
import { handleCallback } from '../lib/auth'

export default function Callback() {
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return // o StrictMode corre os efeitos duas vezes
    started.current = true
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const err = params.get('error')
    if (err) {
      setError(err === 'access_denied' ? 'Cancelaste o login.' : err)
      return
    }
    if (!code) {
      setError('Não recebemos nenhum código do Spotify.')
      return
    }
    handleCallback(code)
      .then(() => window.location.replace(import.meta.env.BASE_URL))
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <div className="login">
      {error ? (
        <>
          <h2>Não foi possível entrar</h2>
          <p className="muted">{error}</p>
          <a className="btn" href={import.meta.env.BASE_URL}>
            Voltar
          </a>
        </>
      ) : (
        <p className="muted">A entrar…</p>
      )}
    </div>
  )
}
