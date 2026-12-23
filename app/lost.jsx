/** A friendly bear for when something isn't there. */
export default function Lost({ title, children }) {
  return (
    <section className="lost">
      <picture><source srcSet="/art/bear-standing.avif" type="image/avif" /><img src="/art/bear-standing.webp" alt="" width="900" height="1199" /></picture>
      <h1>{title}</h1>
      {children}
    </section>
  );
}
