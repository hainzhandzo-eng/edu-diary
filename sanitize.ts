import DOMPurify from 'dompurify';

let hookRegistered = false;

function ensureHooks(): void {
  if (hookRegistered) return;
  hookRegistered = true;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      if (!/^https?:\/\//i.test(href) && !/^mailto:/i.test(href)) {
        node.removeAttribute('href');
      } else {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });
}

/**
 * Санитизация Rich Text HTML перед сохранением и отображением (защита от XSS).
 * Разрешает только безопасные теги форматирования, списки, ссылки и цвета/маркеры.
 */
export function sanitizeHomeworkHtml(dirtyHtml: string): string {
  ensureHooks();
  return DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike',
      'mark', 'span', 'ul', 'ol', 'li', 'a',
    ],
    ALLOWED_ATTR: ['href', 'target', 'rel', 'style', 'data-color'],
    ALLOW_DATA_ATTR: false,
  });
}
