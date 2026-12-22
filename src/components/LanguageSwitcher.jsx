import React from 'react';
import { useI18n } from '../i18n/I18nProvider';

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div role="group" aria-label={t('language')} className="inline-flex gap-1">
      <button
        type="button"
        aria-pressed={locale === 'en'}
        onClick={() => setLocale('en')}
        className="px-2 py-1 rounded focus:outline-none focus-visible:ring-2"
      >
        {t('english')}
      </button>
      <button
        type="button"
        aria-pressed={locale === 'bn'}
        onClick={() => setLocale('bn')}
        className="px-2 py-1 rounded focus:outline-none focus-visible:ring-2"
      >
        {t('bangla')}
      </button>
    </div>
  );
}
