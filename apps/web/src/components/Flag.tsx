/** Flag pictures from country-flag-icons (MIT), one file each, loaded only when shown. */
const FLAG_URLS = import.meta.glob<string>(
  '../../../../node_modules/country-flag-icons/3x2/*.svg',
  {
    query: '?url',
    import: 'default',
    eager: true,
  },
);

const BY_COUNTRY: Record<string, string> = Object.fromEntries(
  Object.entries(FLAG_URLS).map(([path, url]) => [path.slice(-6, -4), url]),
);

/** A small flag. It is decorative: the country name or code is always written next to it. */
export function Flag({ country }: { country: string }) {
  const url = BY_COUNTRY[country];
  return url ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      className="h-4 w-6 flex-none rounded-[3px] object-cover shadow-[0_0_0_1px_rgb(0_0_0/0.15)]"
    />
  ) : (
    <span className="h-4 w-6 flex-none rounded-[3px] bg-line" aria-hidden="true" />
  );
}
