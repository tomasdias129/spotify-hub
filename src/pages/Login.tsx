import { login } from '../lib/auth'

export default function Login() {
  return (
    <div className="login">
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={96} height={96} />
      <h1>Hub</h1>
      <p className="muted">As tuas playlists, estatísticas e estudo num só sítio.</p>
      <button className="btn btn-spotify" onClick={login}>
        Entrar com Spotify
      </button>
    </div>
  )
}
