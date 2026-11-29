const copyWithSelection = (text: string): boolean => {
  const previouslyFocused = document.activeElement;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.setAttribute('aria-hidden', 'true');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const copied = (() => {
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  })();
  area.remove();
  if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
  return copied;
};

export const copyText = async (text: string): Promise<boolean> => {
  const clipboard = globalThis.navigator?.clipboard;
  if (clipboard?.writeText) {
    const copied = await clipboard.writeText(text).then(
      () => true,
      () => false
    );
    if (copied) return true;
  }
  return copyWithSelection(text);
};
