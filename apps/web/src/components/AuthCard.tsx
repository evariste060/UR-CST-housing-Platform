import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** The centred card used by Log in and Create an account: brand mark, title, intro, content, footer. */
export function AuthCard({
  title,
  intro,
  footer,
  back,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  footer?: ReactNode;
  /** A round back button in the top-left corner of the card. */
  back?: { label: string; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <main
      id="main"
      className="grid min-h-[calc(100vh-110px)] place-items-center bg-[linear-gradient(180deg,var(--blue-50),transparent_55%)] px-4 py-10 max-phone:py-6"
    >
      <div className="relative w-full max-w-[460px] rounded-[20px] border border-line bg-card p-8 shadow-[var(--shadow)] max-phone:p-5">
        {back && (
          <button
            type="button"
            className="absolute top-4 left-4 grid size-11 cursor-pointer place-items-center rounded-full border border-line bg-card text-ink transition-colors duration-150 hover:border-blue hover:bg-blue-50 hover:text-blue max-phone:top-3 max-phone:left-3 [&>.ic]:size-5 [&>.ic]:text-inherit"
            aria-label={back.label}
            title={back.label}
            onClick={back.onClick}
          >
            <Icon name="chevL" />
          </button>
        )}
        <div className="flex flex-col items-center text-center">
          <span className="grid size-14 place-items-center rounded-[16px] bg-blue text-white shadow-[0_6px_16px_rgba(37,99,235,0.25)] [&>.ic]:size-8">
            <Icon name="logoHouse" />
          </span>
          <h1 className="t-page mt-4 text-[1.75rem] leading-tight">{title}</h1>
          {intro && <p className="mt-2 max-w-[44ch] text-muted">{intro}</p>}
        </div>
        {children}
        {footer && (
          <p className="mt-7 border-t border-line pt-5 text-center text-muted">{footer}</p>
        )}
      </div>
    </main>
  );
}
