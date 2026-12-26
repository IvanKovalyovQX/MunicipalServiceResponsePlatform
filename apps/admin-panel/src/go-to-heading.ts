import { focusHeading } from '@msrp/ui';

/** To the start of the page, where the message of a finished action stands. */
export function goToHeading(): void {
  const heading = document.querySelector<HTMLElement>('main h1');
  if (!heading) return;
  heading.tabIndex = -1;
  focusHeading(heading);
  heading.scrollIntoView({ block: 'nearest' });
}
