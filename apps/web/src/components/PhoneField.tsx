import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Flag } from './Flag';
import { Icon } from './Icon';
import { COUNTRY_CALLING_CODES, MAIN_COUNTRY } from '../lib/countryCodes';
import { locale, t, tNode, useLanguage } from '../i18n';

/** Rwanda is the default, and always first in the list. */
export const DEFAULT_COUNTRY = 'RW';

/** "+250" for "RW". */
export const callingCode = (country: string) => `+${COUNTRY_CALLING_CODES[country] ?? '250'}`;

/** The country a saved code belongs to; for a shared code such as +1, its main country. */
function countryOf(code: string): string {
  const digits = code.replace(/\D/g, '');
  return (
    MAIN_COUNTRY[digits] ??
    Object.keys(COUNTRY_CALLING_CODES).find(
      (country) => COUNTRY_CALLING_CODES[country] === digits,
    ) ??
    DEFAULT_COUNTRY
  );
}

/** Splits a saved number such as "+250 788 000 000" or "0788 000 000" into code and own number. */
export function splitPhone(value: string): { code: string; local: string } {
  // Only the start is trimmed, so a space typed at the end stays while typing.
  const text = value.trimStart();
  const fallback = callingCode(DEFAULT_COUNTRY);
  if (text.startsWith('+')) {
    // Calling codes never start with another code, so at most one matches.
    const digits = text.slice(1).replace(/\s/g, '');
    const code = Object.values(COUNTRY_CALLING_CODES).find((known) => digits.startsWith(known));
    if (!code) return { code: fallback, local: text };
    let rest = text.slice(1);
    for (let left = code.length; left > 0; rest = rest.slice(1))
      if (/\d/.test(rest[0] ?? '')) left--;
    return { code: `+${code}`, local: rest.trimStart() };
  }
  return { code: fallback, local: text.replace(/^0+/, '') };
}

/** Puts them back together. An empty own number means no phone number at all. */
export function joinPhone(code: string, local: string): string {
  // Only the start is trimmed, so people can type spaces between the digit groups.
  const own = local.trimStart().replace(/^0+/, '');
  return /\d/.test(own) ? `${code} ${own}` : '';
}

interface PhoneFieldProps {
  id: string;
  label: string;
  /** The full number, such as "+250 788 000 000", or "" for none. */
  value: string;
  onChange: (value: string) => void;
  help?: string;
  required?: boolean;
  error?: string;
}

/** A phone number with the country code picked on its own, so people type only their own number. */
export function PhoneField({
  id,
  label,
  value,
  onChange,
  help,
  required = false,
  error,
}: PhoneFieldProps) {
  const saved = splitPhone(value);
  const [chosen, setChosen] = useState(() => (value ? countryOf(saved.code) : DEFAULT_COUNTRY));
  // Keep the picked country while the number uses its code, such as Canada for +1.
  const country = !value || callingCode(chosen) === saved.code ? chosen : countryOf(saved.code);
  const code = callingCode(country);
  const local = value ? saved.local : '';
  const describedBy = error ? `${id}-err` : help ? `${id}-help` : undefined;

  return (
    <div className={error ? 'field has-error' : 'field'}>
      <label htmlFor={id}>
        {tNode(label)}
        {required && (
          <>
            {' '}
            <span className="req" aria-hidden="true">
              *
            </span>
          </>
        )}
      </label>
      <div className="flex gap-2">
        <CountryPicker
          id={`${id}-code`}
          country={country}
          onPick={(picked) => {
            setChosen(picked);
            if (local) onChange(joinPhone(callingCode(picked), local));
          }}
        />
        <input
          id={id}
          name={id}
          className="input min-w-0 flex-1"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="788 000 000"
          value={local}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          onChange={(event) => onChange(joinPhone(code, event.target.value))}
        />
      </div>
      {error ? (
        <p className="err-msg" id={`${id}-err`}>
          <Icon name="alert" />
          {tNode(error)}
        </p>
      ) : (
        help && (
          <p className="t-help" id={`${id}-help`}>
            {tNode(help)}
          </p>
        )
      )}
    </div>
  );
}

interface CountryOption {
  country: string;
  name: string;
  code: string;
}

/** Every country, named in the chosen language, with Rwanda first. */
function useCountries(): CountryOption[] {
  const language = useLanguage();
  return useMemo(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames([locale(), 'en'], { type: 'region' });
    } catch {
      names = null;
    }
    const all = Object.keys(COUNTRY_CALLING_CODES).map((country) => ({
      country,
      name: names?.of(country) ?? country,
      code: callingCode(country),
    }));
    all.sort((a, b) =>
      a.country === DEFAULT_COUNTRY
        ? -1
        : b.country === DEFAULT_COUNTRY
          ? 1
          : a.name.localeCompare(b.name, locale()),
    );
    return all;
    // The names change with the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);
}

/** Lower case without accents, so "cote" finds "Côte d'Ivoire". */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** The country code button and its searchable list, with a flag beside every country. */
function CountryPicker({
  id,
  country,
  onPick,
}: {
  id: string;
  country: string;
  onPick: (country: string) => void;
}) {
  const countries = useCountries();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const current = countries.find((option) => option.country === country) ?? countries[0];

  const shown = useMemo(() => {
    const words = plain(query.trim());
    if (!words) return countries;
    const digits = words.replace(/\D/g, '');
    return countries.filter(
      (option) =>
        plain(option.name).includes(words) ||
        option.country.toLowerCase() === words ||
        (digits !== '' && option.code.slice(1).startsWith(digits)),
    );
  }, [countries, query]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const closeOutside = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [open]);

  const activeOption = shown[active];
  useEffect(() => {
    if (open && activeOption) {
      document
        .getElementById(`${id}-${activeOption.country}`)
        ?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [open, activeOption, id]);

  if (!current) return null;

  const show = () => {
    setQuery('');
    setActive(Math.max(0, countries.indexOf(current)));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const pick = (option: CountryOption | undefined) => {
    if (option) onPick(option.country);
    close();
  };

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    const last = shown.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      PageDown: Math.min(active + 8, last),
      PageUp: Math.max(active - 8, 0),
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      setActive(Math.max(next, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      pick(activeOption);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  const listId = `${id}-list`;

  return (
    <div ref={box} className="relative flex-none">
      <button
        ref={button}
        id={id}
        type="button"
        className="inline-flex min-h-12 items-center gap-2 rounded-[10px] border border-line-strong bg-card px-3 font-semibold text-ink hover:border-[#94a3b8] focus-visible:border-blue high-contrast:border-2"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('Country code')}: ${current.name} ${current.code}`}
        title={current.name}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            show();
          }
        }}
      >
        <Flag country={current.country} />
        <span className="num">{current.code}</span>
        <Icon name="chevD" />
      </button>
      {open && (
        <div className="absolute top-full left-0 z-30 mt-1 w-80 max-w-[calc(100vw-2.5rem)] rounded-lg border border-line bg-card p-2 shadow-[var(--shadow)]">
          <input
            ref={search}
            className="input"
            type="search"
            role="combobox"
            aria-label={t('Search for a country or code')}
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeOption ? `${id}-${activeOption.country}` : undefined}
            placeholder={t('Search for a country or code')}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onSearchKey}
          />
          <ul
            id={listId}
            role="listbox"
            aria-label={t('Country code')}
            className="m-0 mt-2 max-h-72 list-none overflow-y-auto p-0"
          >
            {shown.length === 0 && (
              <li className="px-3 py-3 text-muted" role="presentation">
                {t('No country matches. Try another name or code.')}
              </li>
            )}
            {shown.map((option, index) => {
              const selected = option.country === current.country;
              return (
                // The search box above handles the keyboard for these options.
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                <li
                  key={option.country}
                  id={`${id}-${option.country}`}
                  role="option"
                  aria-selected={selected}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 ${
                    index === active ? 'bg-blue-50 outline-2 -outline-offset-2 outline-blue' : ''
                  } ${selected ? 'font-semibold text-blue-700' : 'text-ink'}`}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(option)}
                >
                  <Flag country={option.country} />
                  <span className="min-w-0 flex-1 truncate">{option.name}</span>
                  <span className="num text-muted">{option.code}</span>
                  {selected && <Icon name="check" />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
