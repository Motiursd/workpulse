import { useEffect, useState } from 'react';

export function useFeatureFlags() {
  const [flags, setFlags] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/feature-flags/me')
      .then((res) => (res.ok ? res.json() : { flags: {} }))
      .then((data) => {
        if (active) setFlags(data.flags || {});
      })
      .catch(() => {
        if (active) setFlags({});
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const isEnabled = (key) => Boolean(flags[key]);
  return { flags, isEnabled, loading };
}
