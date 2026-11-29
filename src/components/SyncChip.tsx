import { Link } from 'react-router-dom'
import { useSync } from '../lib/sync'

export default function SyncChip() {
  const sync = useSync()
  const label = !sync.session
    ? '☁️ Sincronizar dispositivos'
    : sync.status === 'syncing'
      ? '⏳ A sincronizar'
      : sync.status === 'error'
        ? '⚠️ Erro de sincronização'
        : '☁️ Sincronizado'
  return (
    <Link to="/conta" className={`sync-chip ${sync.status}`}>
      {label}
    </Link>
  )
}
