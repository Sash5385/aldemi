export const accents: Record<string, string> = {
  finddrive: '#2dd4bf',
  drivepad: '#60a5fa',
  juno: '#f472b6',
  magentic: '#a78bfa',
  'alien-pressure': '#a3e635',
};
export const accentOf = (slug: string) => accents[slug] ?? '#5eead4';
