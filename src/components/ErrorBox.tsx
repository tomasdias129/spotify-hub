import { SpotifyError } from '../lib/spotify'

export default function ErrorBox({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const status = error instanceof SpotifyError ? error.status : 0
  let hint = ''
  if (status === 403) {
    hint =
      'O Spotify recusou o pedido. Desde 2026, as apps em modo de desenvolvimento só funcionam se o dono da app tiver Spotify Premium, e a tua conta tem de estar na lista "User Management" da app no Spotify Dashboard.'
  } else if (status === 429) {
    hint = 'Demasiados pedidos ao Spotify. Espera um pouco e tenta outra vez.'
  }
  return (
    <div className="error-box">
      <strong>Algo correu mal</strong>
      <p>{error.message}</p>
      {hint && <p className="muted">{hint}</p>}
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Tentar outra vez
        </button>
      )}
    </div>
  )
}
