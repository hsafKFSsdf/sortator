export const STRINGS = {
  ro: {
    back: 'Înapoi',
    menu: 'Meniu',
    settings: 'Setări',
    trash: 'Coș',
    memory: 'Amintire',
    work: 'Muncă',
    undo: 'Undo',
    share: 'Share',
    favorite: 'Favorit',
    skip: 'Skip',
    language: 'Limbă',
    langRo: 'Română',
    langEn: 'Engleză',
    theme: 'Temă',
    themeAmoled: 'AMOLED',
    themeWhite: 'Alb',
    themeSystem: 'Sistem',
    themeIos6: 'iOS 6',
    photoFrame: 'Ramă foto',
    progressBar: 'Bară de progres',
    haptics: 'Vibrații',
    videoLocalUnavailable: 'Video indisponibil local',
    shareUnavailableTitle: 'Fișier indisponibil local',
    shareUnavailableBody:
      'Elementul este doar în iCloud sau nu a putut fi accesat ca fișier local.',
    shareErrorTitle: 'Eroare la share',
  },
  en: {
    back: 'Back',
    menu: 'Menu',
    settings: 'Settings',
    trash: 'Trash',
    memory: 'Keep',
    work: 'Work',
    undo: 'Undo',
    share: 'Share',
    favorite: 'Favorite',
    skip: 'Skip',
    language: 'Language',
    langRo: 'Romanian',
    langEn: 'English',
    theme: 'Theme',
    themeAmoled: 'AMOLED',
    themeWhite: 'White',
    themeSystem: 'System',
    themeIos6: 'iOS 6',
    photoFrame: 'Photo frame',
    progressBar: 'Progress bar',
    haptics: 'Haptics',
    videoLocalUnavailable: 'Video unavailable locally',
    shareUnavailableTitle: 'File unavailable locally',
    shareUnavailableBody:
      'This item is only in iCloud or could not be accessed as a local file.',
    shareErrorTitle: 'Share error',
  },
};

export function normalizeLanguage(lang) {
  return lang === 'en' ? 'en' : 'ro';
}

export function t(lang, key) {
  const safeLang = normalizeLanguage(lang);
  return STRINGS[safeLang]?.[key] ?? STRINGS.ro[key] ?? key;
}