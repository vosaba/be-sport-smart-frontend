// document.title and the meta description of the public sport page (G2-C6); the returned function puts both back.
export function sportDocument(title: string, description: string): () => void {
  const previousTitle = document.title;
  document.title = title;

  let meta = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
  const created = meta === null;
  const previous = meta?.getAttribute('content') ?? null;
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'description');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', description);

  return () => {
    document.title = previousTitle;
    if (created) meta?.remove();
    else if (previous !== null) meta?.setAttribute('content', previous);
  };
}
