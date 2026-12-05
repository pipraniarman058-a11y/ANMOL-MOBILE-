export function getCategoryEmoji(slugOrName?: string): string {
  const key = (slugOrName || '').toLowerCase();
  if (key.includes('earbud') || key.includes('tws')) return '🎧';
  if (key.includes('neckband')) return '🎵';
  if (key.includes('speaker')) return '🔊';
  if (key.includes('spare')) return '🔧';
  if (key.includes('handfree') || key.includes('earphone')) return '🎙️';
  if (key.includes('headphone')) return '🎧';
  if (key.includes('batter')) return '🔋';
  if (key.includes('car-charger') || key.includes('car charger')) return '🚗';
  if (key.includes('charger')) return '⚡';
  if (key.includes('cable')) return '🔌';
  if (key.includes('power-bank') || key.includes('power bank')) return '🪫';
  if (key.includes('tempered') || key.includes('glass')) return '📱';
  if (key.includes('cover') || key.includes('case')) return '🛡️';
  if (key.includes('holder') || key.includes('stand')) return '📐';
  return '📦';
}

export function formatCurrency(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}
