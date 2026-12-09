import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'mark',
  'span',
  'ul',
  'ol',
  'li',
  'a',
];

const ALLOWED_ATTR = ['href', 'target', 'rel', 'style', 'data-color'];

/**
 * Обязательная санитизация HTML домашних заданий перед сохранением и рендером.
 * Блокирует XSS, javascript:-ссылки и опасные атрибуты.
 */
export function sanitizeHomeworkHtml(dirtyHtml: string): string {
  const clean = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:\/\/|mailto:|tel:)/i,
  });

  // Гарантируем безопасный rel для всех ссылок
  return clean.replace(
    /<a\s+([^>]*?)>/gi,
    (_match, attrs: string) => {
      const cleaned = attrs
        .replace(/\btarget\s*=\s*["'][^"']*["']/gi, '')
        .replace(/\brel\s*=\s*["'][^"']*["']/gi, '')
        .trim();
      return `<a ${cleaned} target="_blank" rel="noopener noreferrer">`;
    }
  );
}
