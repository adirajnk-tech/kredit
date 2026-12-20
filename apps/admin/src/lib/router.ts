import { useEffect, useState } from 'react';

/** Tiny hash router: #/users/123 -> ['users', '123']. Hash routing works on any static host. */
const read = () =>
  window.location.hash.replace(/^#\/?/, '').split('?')[0]!.split('/').filter(Boolean);

export function useRoute(): string[] {
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const onChange = () => setParts(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return parts;
}

export const navigate = (path: string) => {
  window.location.hash = path.startsWith('/') ? path : `/${path}`;
};
