/** The part of the page that scrolls and holds the element, or null when that is the page itself. */
function scrollerOf(element: Element): Element | null {
  for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
    if (/^(?:auto|scroll)$/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
}

/**
 * Brings the answer to a search into sight. Nothing moves when the field and the first thing under
 * it are in sight already: the first result, a message with its button, or the error of the field.
 */
export function showAnswer(search: HTMLElement): void {
  const field = search.querySelector('input');
  const answer =
    search.querySelector('li') ??
    [
      ...search.querySelectorAll(
        'form p, [role="status"] p, [role="alert"], [role="alert"] + button',
      ),
    ].at(-1);
  if (!field || !answer) return;
  const frame = scrollerOf(search)?.getBoundingClientRect();
  const top = Math.max(0, frame?.top ?? 0);
  const bottom = Math.min(innerHeight, frame?.bottom ?? innerHeight);
  const isInSight =
    field.getBoundingClientRect().top >= top && answer.getBoundingClientRect().bottom <= bottom;
  if (!isInSight) search.scrollIntoView({ block: 'start' });
}
