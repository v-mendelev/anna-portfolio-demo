import { defineSiteConfig } from '../lib/site';

/**
 * DEMO configuration: a public demonstration of the KADR design with invented
 * content (src/site/content.ts). Not a real person's site.
 */
export const siteConfig = defineSiteConfig({
  name: 'Ева Макетова — видеограф',
  homeTitle: 'Ева Макетова — видеограф: съёмка, монтаж и озвучка видео',
  description:
    'Видеограф Ева Макетова — вымышленный персонаж демонстрационной версии сайта: дизайн KADR, шоурил, работы и услуги на сгенерированных тестовых роликах.',
  lang: 'ru',
  locale: 'ru_RU',
  ogImage: {
    path: '/og.png',
    width: 1200,
    height: 630,
    alt: 'Демонстрационная версия сайта видеографа',
  },
  themeColor: '#ffffff',
  deploy: {
    githubPagesUrl: 'https://v-mendelev.github.io/anna-portfolio-demo/',
    // The demo has no production host; never deployed anywhere but GitHub Pages.
    timewebUrl: 'https://example.com/',
  },
  demo: {
    notice:
      'Демонстрационная версия: имя, тексты, отзывы, контакты и видео вымышлены или сгенерированы.',
  },
});
