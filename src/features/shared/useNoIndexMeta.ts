import { useEffect } from 'react';

/**
 * While the shared page is open: `<meta name="robots" content="noindex, nofollow">` (search engines leave the link
 * out) and `<meta name="referrer" content="no-referrer">` (a click out of the page doesn't tell the next site the
 * address, which holds the code). Removed again when the page goes away. The same rules are sent as headers by
 * staticwebapp.config.json (route `/shared/*`).
 */
export function useNoIndexMeta(): void {
  useEffect(() => {
    const added = [['robots', 'noindex, nofollow'], ['referrer', 'no-referrer']].map(([name, content]) => {
      const meta = document.createElement('meta');
      meta.name = name;
      meta.content = content;
      meta.setAttribute('data-shared-link', '');
      document.head.appendChild(meta);
      return meta;
    });
    return () => added.forEach((meta) => meta.remove());
  }, []);
}
