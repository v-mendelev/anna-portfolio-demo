import type { LegalDocument, Section } from '../../lib/legal/document';

/**
 * Synthetic documents for the demo. Every value is invented; there is no
 * operator, address, tax number or real contact. The structure (numbered
 * sections, a table, cross-document links) mirrors what the real site renders.
 */
const DEMO_NOTE =
  'Это образец документа демонстрационной версии сайта. Он описывает вымышленного оператора и не имеет юридической силы.';

const demoSection = (n: string, title: string, text: string): Section => ({
  n,
  title,
  clauses: [{ n: `${n}.1`, blocks: [{ p: text }] }],
});

export const privacyPolicy: LegalDocument = {
  slug: 'privacy-policy',
  title: 'Политика обработки персональных данных (образец)',
  shortTitle: 'Политика конфиденциальности',
  version: 'demo-1',
  effectiveDate: '2026-01-01',
  status: 'final',
  preamble: [{ p: DEMO_NOTE }],
  sections: [
    demoSection(
      '1',
      'Общие положения',
      'Оператор демонстрационного сайта — вымышленный персонаж «Ева Макетова». Сайт не собирает персональные данные посетителей.',
    ),
    {
      n: '2',
      title: 'Какие сервисы использует сайт',
      clauses: [
        {
          n: '2.1',
          blocks: [
            {
              table: {
                caption: 'Сервисы (пример)',
                head: ['Сервис', 'Назначение', 'Данные'],
                rows: [
                  ['Хостинг (пример)', 'размещение сайта', 'технические журналы запросов'],
                  ['Веб-аналитика (пример)', 'статистика посещений', 'не используется в демо'],
                ],
              },
            },
          ],
        },
        {
          n: '2.2',
          blocks: [
            {
              p: [
                'Использование cookie описано в документе ',
                { doc: 'cookie-consent', text: 'Cookie и аналитика' },
                ' (см. также п. 2.1).',
              ],
            },
          ],
        },
      ],
    },
  ],
};

export const offer: LegalDocument = {
  slug: 'offer',
  title: 'Договор-оферта (образец)',
  shortTitle: 'Договор-оферта',
  version: 'demo-1',
  effectiveDate: '2026-01-01',
  status: 'final',
  preamble: [{ p: DEMO_NOTE }],
  sections: [
    demoSection(
      '1',
      'Предмет',
      'Образец текста договора для демонстрации вёрстки нумерованных разделов.',
    ),
    {
      n: '2',
      title: 'Персональные данные',
      clauses: [
        {
          n: '2.1',
          blocks: [
            {
              p: [
                'См. ',
                { doc: 'privacy-policy', text: 'Политику обработки персональных данных' },
                ' и раздел 1.',
              ],
            },
          ],
        },
      ],
    },
  ],
};

export const cookieConsent: LegalDocument = {
  slug: 'cookie-consent',
  title: 'Cookie и веб-аналитика (образец)',
  shortTitle: 'Cookie и аналитика',
  version: 'demo-1',
  effectiveDate: '2026-01-01',
  status: 'final',
  preamble: [{ p: DEMO_NOTE }],
  sections: [
    demoSection(
      '1',
      'Что использует демо',
      'Демонстрационная версия не подключает веб-аналитику и не устанавливает cookie.',
    ),
  ],
};
