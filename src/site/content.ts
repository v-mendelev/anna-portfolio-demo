import type { PortfolioContent } from '../lib/portfolio';

/**
 * DEMO CONTENT. Everything here is invented for the public demonstration of
 * the KADR design: the person, the biography, the reviews and the contacts do
 * not exist. Contacts use reserved example addresses only (example.com, a
 * zero phone number). Videos, posters and the portrait are generated test
 * patterns (scripts/demo/media.ts in the private repository), not real work.
 *
 * Same shape and keys as the real site, so every component, layout and test
 * runs unchanged.
 */
export const content: PortfolioContent = {
  person: {
    name: 'Ева Макетова',
    nameGenitive: 'Евы Макетовой',
    role: 'Видеограф',
    placeholderBio: false,
    bio: [
      'Это демонстрационная версия сайта видеографа. Ева Макетова — вымышленный персонаж: имя, тексты, отзывы и контакты придуманы, чтобы показать дизайн.',
      'Здесь мог бы быть рассказ о том, как автор снимает, монтирует и озвучивает видео, с кем работает и какие задачи любит.',
      'Вместо настоящих работ на странице — сгенерированные тестовые ролики: градиенты и сетки показывают размеры, пропорции и поведение плеера.',
      'Всё остальное — вёрстка, анимации, фильтры работ и адаптивность — устроено так же, как на настоящем сайте.',
    ],
    portrait: 'about/portrait.webp',
    portraitAvif: 'about/portrait.avif',
    portraitAlt: 'Ева Макетова, сгенерированное изображение вместо портрета',
  },

  hero: {
    lead: 'Видеограф. Снимаю, монтирую и озвучиваю видео: от съёмки до готового ролика с голосом.',
    next: 'Новое направление — видео о путешествиях.',
  },

  showreel: {
    title: 'Шоурил',
    description: 'Сгенерированный тестовый ролик вместо шоурила.',
    placeholder: false,
    video: 'showreel/video.mp4',
    poster: 'showreel/poster.webp',
    durationLabel: '0:06',
  },

  services: [
    {
      id: 'production',
      title: 'Видеопроизводство',
      displayTitle: 'Видео­производство',
      summary: 'Ролик под ключ: идея, сценарий, съёмка и готовый монтаж.',
      includes: ['Идея и сценарий', 'Съёмка', 'Монтаж и цвет', 'Версии под площадки'],
    },
    {
      id: 'editing',
      title: 'Монтаж',
      summary: 'Собираю историю из вашего материала или из своей съёмки.',
      includes: ['Монтаж', 'Цветокоррекция', 'Звук и музыка', 'Титры'],
    },
    {
      id: 'voice',
      title: 'Озвучка',
      summary: 'Закадровый голос для роликов, презентаций и рекламы.',
      includes: ['Закадровый текст', 'Запись голоса', 'Сведение с видео'],
    },
    {
      id: 'travel',
      title: 'Съёмка путешествий',
      displayTitle: 'Съёмка путе­шествий',
      summary:
        'Новое направление: выездная съёмка мест, маршрутов и отелей для туристических компаний.',
      includes: ['Выездная съёмка', 'Отели и маршруты', 'Ролики для продаж туров'],
    },
  ],

  categories: [
    { id: 'business', label: 'Эксперты и бизнес' },
    { id: 'events', label: 'Мероприятия' },
    { id: 'reels', label: 'Рилсы и сюжеты' },
  ],

  roles: [
    { id: 'filming', label: 'Съёмка' },
    { id: 'editing', label: 'Монтаж' },
  ],

  // Generated test patterns, one per card; titles describe sample genres.
  projects: [
    {
      id: 'vizitka',
      title: 'Пример: видео-визитка',
      category: 'business',
      roles: ['filming', 'editing'],
      orientation: 'vertical',
      duration: '0:06',
      video: 'work/vizitka/video.mp4',
      poster: 'work/vizitka/poster.webp',
      unconfirmed: true,
      placeholder: false,
    },
    {
      id: 'fashion',
      title: 'Пример: ролик о моде',
      category: 'reels',
      roles: ['filming', 'editing'],
      orientation: 'vertical',
      duration: '0:06',
      video: 'work/fashion/video.mp4',
      poster: 'work/fashion/poster.webp',
      unconfirmed: true,
      placeholder: false,
    },
    {
      id: 'conference',
      title: 'Пример: конференция',
      category: 'events',
      roles: ['filming', 'editing'],
      orientation: 'vertical',
      duration: '0:06',
      video: 'work/conference/video.mp4',
      poster: 'work/conference/poster.webp',
      unconfirmed: true,
      placeholder: false,
    },
    {
      id: 'show',
      title: 'Пример: шоу на сцене',
      category: 'events',
      roles: [],
      orientation: 'vertical',
      duration: '0:06',
      video: 'work/show/video.mp4',
      poster: 'work/show/poster.webp',
      unconfirmed: true,
      placeholder: false,
    },
    {
      id: 'podcast',
      title: 'Пример: интро подкаста',
      category: 'business',
      roles: ['editing'],
      orientation: 'horizontal',
      duration: '0:06',
      video: 'work/podcast/video.mp4',
      poster: 'work/podcast/poster.webp',
      unconfirmed: true,
      placeholder: false,
    },
    {
      id: 'stage-promo',
      title: 'Пример: промо шоу',
      category: 'events',
      roles: [],
      orientation: 'horizontal',
      ratio: '16 / 10',
      duration: '0:06',
      video: 'work/stage-promo/video.mp4',
      poster: 'work/stage-promo/poster.webp',
      unconfirmed: true,
      placeholder: false,
    },
    {
      id: 'teaser',
      title: 'Пример: анонс проекта',
      category: 'reels',
      roles: [],
      orientation: 'vertical',
      duration: '0:06',
      video: 'work/teaser/video.mp4',
      poster: 'work/teaser/poster.webp',
      unconfirmed: true,
      placeholder: false,
    },
    {
      id: 'mono',
      title: 'Пример: ролик, ч/б',
      category: 'reels',
      roles: ['filming', 'editing'],
      orientation: 'vertical',
      duration: '0:06',
      video: 'work/mono/video.mp4',
      poster: 'work/mono/poster.webp',
      unconfirmed: true,
      placeholder: false,
    },
    {
      id: 'interview',
      title: 'Пример: интервью',
      category: 'business',
      roles: [],
      orientation: 'vertical',
      duration: '0:06',
      video: 'work/interview/video.mp4',
      poster: 'work/interview/poster.webp',
      unconfirmed: true,
      placeholder: false,
      source: { label: 'пример' },
    },
  ],

  // Invented sample reviews (the authors do not exist).
  testimonials: [
    {
      id: 'sample-a',
      author: 'Заказчица А. (пример)',
      role: 'Пример: основательница студии',
      context: 'Пример задания: снять видео для сайта',
      date: '2026-01-15',
      quote:
        'Это пример отзыва для демонстрации дизайна. Здесь заказчик рассказал бы, как прошла съёмка, что получилось в итоге и почему он рекомендует автора.',
      rating: 5,
      placeholder: false,
      permission: 'granted',
    },
    {
      id: 'sample-b',
      author: 'Заказчик Б. (пример)',
      role: 'Пример: организатор мероприятий',
      quote:
        'Второй вымышленный отзыв. Он показывает карточку без оценки и даты: так выглядят отзывы, присланные напрямую.',
      placeholder: false,
      permission: 'granted',
    },
    {
      id: 'sample-c',
      author: 'Заказчик В. (пример)',
      role: 'Пример: автор видеоблога',
      quote:
        'Третий вымышленный отзыв, чтобы показать ряд из трёх карточек одинаковой высоты на широком экране и столбик на телефоне.',
      placeholder: false,
      permission: 'granted',
    },
  ],

  // Placeholder for the real site's external portfolio folder.
  moreWork: {
    label: 'Больше работ в облачной папке (пример)',
    href: 'https://example.com/portfolio/',
  },

  // Reserved, non-routable examples only.
  contacts: [
    {
      id: 'telegram',
      label: 'Telegram',
      href: 'https://example.com/telegram/',
      value: '@example',
      placeholder: false,
    },
    {
      id: 'phone',
      label: 'Телефон',
      href: 'tel:+70000000000',
      value: '8 (000) 000-00-00',
      placeholder: false,
    },
    {
      id: 'email',
      label: 'Почта',
      href: 'mailto:hello@example.com',
      value: 'hello@example.com',
      placeholder: false,
    },
    {
      id: 'youdo',
      label: 'Профиль на сайте заказов',
      href: 'https://example.com/profile/',
      value: 'example.com/profile',
      placeholder: false,
    },
  ],
};

export function serviceTitle(id: string): string {
  return content.services.find((s) => s.id === id)?.title ?? id;
}

/** Label of a project role: a role ("Съёмка") or a service title. */
export function roleTitle(id: string): string {
  return content.roles?.find((r) => r.id === id)?.label ?? serviceTitle(id);
}

export function categoryLabel(id: string): string {
  return content.categories.find((c) => c.id === id)?.label ?? id;
}

/** Shown in the portfolio while it still holds invented placeholder projects. */
export const DEMO_WORK_NOTE =
  'Проекты ниже вымышлены и показывают только макет: их заменят реальные работы.';

/** Label for each invented project. */
export const DEMO_PROJECT_LABEL = 'вымышленный проект';

/** Page sections, in order: anchors for the header, the phone menu and tests. */
export const SECTIONS = [
  { id: 'showreel', label: 'Шоурил' },
  { id: 'work', label: 'Работы' },
  { id: 'services', label: 'Услуги' },
  { id: 'about', label: 'Обо мне' },
  { id: 'testimonials', label: 'Отзывы' },
  { id: 'contact', label: 'Контакты' },
] as const;
