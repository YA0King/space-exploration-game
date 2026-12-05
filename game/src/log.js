// The discovery log: the running record of what the survey found, shown at the
// bottom-left of the screen and read back on the mission screens. Entries carry
// the mission clock at the moment they were written, so the log reads like a
// flight recorder, not a score ticker.

export const LOG_MAX = 5;

export function createLog() {
  const entries = [];

  /** Add an entry. `kind` is ore, relic, bio or note; `text` is the human line. */
  function add(kind, text, clock) {
    entries.push({ kind, text, clock });
    while (entries.length > LOG_MAX) entries.shift();
    return entries[entries.length - 1];
  }

  /** A discovery entry, with its payout written into the line. */
  function addDiscovery(planetName, kind, credits, data, clock) {
    const label =
      kind === 'ore' ? 'ORE VEIN' : kind === 'relic' ? 'ANCIENT RELIC' : 'BIOSIGNATURE';
    const pay = [];
    if (credits > 0) pay.push(`+${credits} CR`);
    if (data > 0) pay.push(`+${data} DATA`);
    return add(kind, `${label} — ${planetName}  ${pay.join('  ')}`, clock);
  }

  function clear() {
    entries.length = 0;
  }

  return { entries, add, addDiscovery, clear };
}

/** Mission clock as T+MM:SS. */
export function clockText(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `T+${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
