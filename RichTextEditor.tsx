import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  List,
  ListOrdered,
  Highlighter,
  Palette,
  Link2,
  Unlink,
} from 'lucide-react';
import { sanitizeHomeworkHtml } from '../lib/sanitize';

interface RichTextEditorProps {
  initialHtml: string;
  onChange: (sanitizedHtml: string) => void;
}

const TEXT_COLORS = [
  { label: 'Белый', value: '#F5F5F7' },
  { label: 'Красный', value: '#EF233C' },
  { label: 'Жёлтый', value: '#FACC15' },
  { label: 'Зелёный', value: '#4ADE80' },
  { label: 'Голубой', value: '#38BDF8' },
  { label: 'Оранжевый', value: '#FB923C' },
];

const HIGHLIGHT_COLORS = [
  { label: 'Жёлтый маркер', value: '#FDE047' },
  { label: 'Красный маркер', value: '#FDA4AF' },
  { label: 'Зелёный маркер', value: '#86EFAC' },
  { label: 'Голубой маркер', value: '#7DD3FC' },
];

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  initialHtml,
  onChange,
}) => {
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        blockquote: false,
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
    ],
    content: sanitizeHomeworkHtml(initialHtml),
    onUpdate: ({ editor: ed }) => {
      onChange(sanitizeHomeworkHtml(ed.getHTML()));
    },
  });

  useEffect(() => {
    if (!editor) return;
    const clean = sanitizeHomeworkHtml(initialHtml);
    if (editor.getHTML() !== clean) {
      editor.commands.setContent(clean, false);
    }
  }, [initialHtml, editor]);

  if (!editor) return null;

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setShowLinkInput(false);
      return;
    }
    const safeUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href: safeUrl })
      .run();
    setLinkUrl('');
    setShowLinkInput(false);
  };

  const btnBase =
    'flex items-center justify-center min-w-[44px] min-h-[44px] rounded border text-sm font-medium shrink-0';
  const btnClass = (active: boolean) =>
    `${btnBase} ${
      active
        ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
    }`;

  return (
    <div className="border border-[var(--border-strong)] rounded-[var(--radius-md)] bg-[var(--bg-primary)] overflow-hidden">
      {/* Закреплённая панель инструментов — остаётся доступной при открытой клавиатуре */}
      <div className="sticky top-0 z-20 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] p-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            title="Жирный"
            aria-label="Жирный"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={btnClass(editor.isActive('bold'))}
          >
            <Bold size={18} />
          </button>

          <button
            type="button"
            title="Курсив"
            aria-label="Курсив"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={btnClass(editor.isActive('italic'))}
          >
            <Italic size={18} />
          </button>

          <button
            type="button"
            title="Подчёркнутый"
            aria-label="Подчёркнутый"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={btnClass(editor.isActive('underline'))}
          >
            <UnderlineIcon size={18} />
          </button>

          <button
            type="button"
            title="Зачёркнутый"
            aria-label="Зачёркнутый"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={btnClass(editor.isActive('strike'))}
          >
            <Strikethrough size={18} />
          </button>

          <button
            type="button"
            title="Маркер выделения (фон)"
            aria-label="Маркер выделения"
            onClick={() => {
              setShowHighlightMenu((v) => !v);
              setShowColorMenu(false);
              setShowLinkInput(false);
            }}
            className={btnClass(editor.isActive('highlight') || showHighlightMenu)}
          >
            <Highlighter size={18} />
          </button>

          <button
            type="button"
            title="Цвет текста"
            aria-label="Цвет текста"
            onClick={() => {
              setShowColorMenu((v) => !v);
              setShowHighlightMenu(false);
              setShowLinkInput(false);
            }}
            className={btnClass(showColorMenu)}
          >
            <Palette size={18} />
          </button>

          <button
            type="button"
            title="Маркированный список"
            aria-label="Маркированный список"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={btnClass(editor.isActive('bulletList'))}
          >
            <List size={18} />
          </button>

          <button
            type="button"
            title="Нумерованный список"
            aria-label="Нумерованный список"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={btnClass(editor.isActive('orderedList'))}
          >
            <ListOrdered size={18} />
          </button>

          <button
            type="button"
            title="Вставить ссылку"
            aria-label="Вставить ссылку"
            onClick={() => {
              const current = editor.getAttributes('link').href || '';
              setLinkUrl(current);
              setShowLinkInput((v) => !v);
              setShowColorMenu(false);
              setShowHighlightMenu(false);
            }}
            className={btnClass(editor.isActive('link') || showLinkInput)}
          >
            <Link2 size={18} />
          </button>

          {editor.isActive('link') && (
            <button
              type="button"
              title="Удалить ссылку"
              aria-label="Удалить ссылку"
              onClick={() => editor.chain().focus().unsetLink().run()}
              className={btnClass(false)}
            >
              <Unlink size={18} />
            </button>
          )}
        </div>

        {/* Подпанель выбора маркера */}
        {showHighlightMenu && (
          <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={c.label}
                onClick={() => {
                  editor.chain().focus().toggleHighlight({ color: c.value }).run();
                  setShowHighlightMenu(false);
                }}
                className="min-w-[44px] min-h-[44px] rounded border border-[var(--border-strong)]"
                style={{ backgroundColor: c.value }}
              />
            ))}
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetHighlight().run();
                setShowHighlightMenu(false);
              }}
              className="px-3 min-h-[44px] rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
            >
              Сбросить
            </button>
          </div>
        )}

        {/* Подпанель выбора цвета текста */}
        {showColorMenu && (
          <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
            {TEXT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={c.label}
                onClick={() => {
                  editor.chain().focus().setColor(c.value).run();
                  setShowColorMenu(false);
                }}
                className="min-w-[44px] min-h-[44px] rounded border border-[var(--border-strong)] flex items-center justify-center bg-[var(--bg-primary)] font-bold"
                style={{ color: c.value }}
              >
                A
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetColor().run();
                setShowColorMenu(false);
              }}
              className="px-3 min-h-[44px] rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
            >
              Сбросить
            </button>
          </div>
        )}

        {/* Подпанель ввода URL ссылки */}
        {showLinkInput && (
          <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://example.com"
              className="flex-1 min-w-[180px] min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={applyLink}
              className="px-4 min-h-[44px] rounded bg-[var(--accent-primary)] text-white font-semibold"
            >
              Применить
            </button>
          </div>
        )}
      </div>

      {/* Область редактирования */}
      <div className="hw-content max-h-[40dvh] overflow-y-auto">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};
