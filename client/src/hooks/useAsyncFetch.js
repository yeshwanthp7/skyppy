import { useCallback, useEffect, useState } from 'react';

export function useAsyncFetch(fetcher, { skip = false, initialData = null } = {}) {
  const [state, setState] = useState({
    loading: !skip,
    error: null,
    data: initialData
  });

  useEffect(() => {
    if (skip) return undefined;
    let active = true;

    fetcher()
      .then((data) => {
        if (active) {
          setState({ loading: false, error: null, data });
        }
      })
      .catch((err) => {
        if (active) {
          setState({
            loading: false,
            error: err?.message || 'Request failed',
            data: initialData
          });
        }
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher, skip]);

  const reload = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await fetcher();
      setState({ loading: false, error: null, data });
    } catch (err) {
      setState({
        loading: false,
        error: err?.message || 'Request failed',
        data: initialData
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher]);

  return { ...state, reload };
}
