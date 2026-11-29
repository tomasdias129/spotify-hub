import { useCallback, useEffect, useState } from 'react'

// Corre uma função assíncrona e guarda o resultado, o erro e o estado de loading.
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [loading, setLoading] = useState(true)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)

  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    run()
      .then(setData)
      .catch(setError)
      .finally(() => setLoading(false))
  }, [run])

  useEffect(reload, [reload])

  return { data, error, loading, reload }
}
