/**
 * Keyboard movement for a horizontal tab list, following the WAI-ARIA
 * Authoring Practices tabs pattern: arrow keys wrap around, Home and End
 * jump to the ends. Returns the index to select, or null for keys the
 * tab list doesn't handle (Tab, Enter and the rest keep their defaults).
 */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowRight":
      return (current + 1) % count;
    case "ArrowLeft":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
