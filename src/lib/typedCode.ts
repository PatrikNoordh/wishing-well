// What the code field holds after a change. The caret cannot be seen, so a whole code that was
// pasted beside old digits wins over them, wherever it landed.
export function typedCode(previous: string, typed: string, length: number): string {
  const digits = typed.replace(/\D/g, '');
  if (digits.length <= length) return digits;
  if (digits.length - previous.length >= length) {
    // Where the old digits were split. The end first, which is where the field keeps the caret.
    const splits = [previous.length, ...Array.from({ length: previous.length }, (_, at) => at)];
    const at = splits.find(
      (split) =>
        digits.startsWith(previous.slice(0, split)) && digits.endsWith(previous.slice(split)),
    );
    const start = at ?? 0;
    return digits.slice(start, start + length);
  }
  // A digit too many on a full field changes nothing.
  return previous.length === length ? previous : digits.slice(0, length);
}
