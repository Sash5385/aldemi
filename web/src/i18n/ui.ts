export const languages = { uk: 'Українська', en: 'English' } as const;
export type Lang = keyof typeof languages;

const uk = {
  'meta.title': 'AlDemi — власні продукти: веб, Android, ігри',
  'meta.desc': 'Продукти AlDemi: FindDrive, DrivePad, Juno, Magentic, Alien Pressure. Веб, Android та браузерні ігри.',
  'nav.projects': 'проєкти',
  'nav.demo': 'демо',
  'nav.contact': 'контакти',
  'nav.game': 'гра',
  'term.role': 'розробник власних продуктів · Web + Android',
  'term.now': 'зараз у роботі',
  'hero.t1': 'Роблю власні',
  'hero.em': 'продукти',
  'hero.sub': 'Веб-сервіси, Android-застосунки та браузерні ігри — від ідеї до релізу. Тут усе, над чим працюю.',
  'hero.play': '▶ Грати в Alien Pressure',
  'projects.title': 'проєкти',
  'status.live': 'працює',
  'status.beta': 'бета',
  'status.dev': 'в розробці',
  'project.stack': 'Стек',
  'project.visit': 'Відкрити',
  'project.back': '← усі проєкти',
  'project.demo': '▶ демо',
  'project.play': '▶ грати',
  'demo.title': 'Демо Juno',
  'demo.lead': 'Повний кабінет майстра з вигаданими клієнтами й записами — нічого не зберігається.',
  'contact.title': 'контакти',
};

type Dict = Record<keyof typeof uk, string>;

const en: Dict = {
  'meta.title': 'AlDemi — own products: web, Android, games',
  'meta.desc': 'AlDemi products: FindDrive, DrivePad, Juno, Magentic, Alien Pressure. Web, Android and browser games.',
  'nav.projects': 'projects',
  'nav.demo': 'demo',
  'nav.contact': 'contact',
  'nav.game': 'game',
  'term.role': 'building my own products · Web + Android',
  'term.now': 'in progress now',
  'hero.t1': 'I build my own',
  'hero.em': 'products',
  'hero.sub': 'Web services, Android apps and browser games — from idea to release. Everything I am working on is here.',
  'hero.play': '▶ Play Alien Pressure',
  'projects.title': 'projects',
  'status.live': 'live',
  'status.beta': 'beta',
  'status.dev': 'in development',
  'project.stack': 'Stack',
  'project.visit': 'Open',
  'project.back': '← all projects',
  'project.demo': '▶ demo',
  'project.play': '▶ play',
  'demo.title': 'Juno demo',
  'demo.lead': 'A full specialist dashboard with fictional clients and bookings — nothing is saved.',
  'contact.title': 'contact',
};

export const ui: Record<Lang, Dict> = { uk, en };

export function localePath(lang: Lang, path = '/') {
  if (lang === 'uk') return path;
  return path === '/' ? '/en' : `/en${path}`;
}

export const demoPresets: Record<Lang, { id: string; label: string }[]> = {
  uk: [
    { id: 'barber', label: '💈 Барбер' },
    { id: 'nails', label: '💅 Манікюр' },
    { id: 'cosmo', label: '✨ Косметолог' },
    { id: 'tutor', label: '📚 Репетитор' },
    { id: 'psy', label: '💬 Психолог' },
  ],
  en: [
    { id: 'barber', label: '💈 Barber' },
    { id: 'nails', label: '💅 Nails' },
    { id: 'cosmo', label: '✨ Cosmetologist' },
    { id: 'tutor', label: '📚 Tutor' },
    { id: 'psy', label: '💬 Psychologist' },
  ],
};
