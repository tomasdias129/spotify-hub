import { login } from '../lib/auth'

export default function ConnectSpotify({ text }: { text?: string }) {
  return (
    <div className="card connect">
      <span className="big">🎧</span>
      <strong>Liga a tua conta Spotify</strong>
      <p className="muted">{text ?? 'Para veres o que estás a ouvir, os teus artistas e as tuas playlists.'}</p>
      <button className="btn btn-spotify" onClick={login}>
        Entrar com Spotify
      </button>
    </div>
  )
}
