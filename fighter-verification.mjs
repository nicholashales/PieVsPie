// The same fighter cannot occupy both corners, even if controls are manipulated.
export function manualProof(redName, whiteName, candidates) {
  if (!redName || !whiteName || redName === whiteName) return null;
  const redId = candidates.find(f => f.name === redName)?.id;
  const whiteId = candidates.find(f => f.name === whiteName)?.id;
  return Number.isSafeInteger(redId) && Number.isSafeInteger(whiteId) && redId !== whiteId
    ? {redId, whiteId} : null;
}

// Exclude the opposite selection in each native dropdown. A duplicate injected
// by code or an unusual browser's keyboard behavior is cleared, never accepted.
export function syncDistinctChoices(red, white, changed = null) {
  if (red.value && red.value === white.value) (changed === red ? red : white).value = '';
  for (const [select, other] of [[red, white], [white, red]]) {
    for (const item of select.options) item.disabled = !!item.value && item.value === other.value;
  }
}
