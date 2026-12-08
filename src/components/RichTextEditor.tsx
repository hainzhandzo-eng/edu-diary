import React from 'react';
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
  Link as LinkIcon,
  Highlighter,
  Palette,
  Unlink,
} from 'lucide-react';

interface RichTextEditorProps {
  initialHtml: string;
  onChange: (html: string) => void;
}

const HIGHLIGHT_COLORS = ['#FEF08A', '#86EFAC', '#FDBA74', '#FCA5A5'];
const TEXT_COLORS = ['#F8F9FA', '#EF233C', '#60A5FA', '#4ADE80', '#FACC15'];

export const RichTextEditor: React.FC<RichTextEditorProps> = ({ initialHtml, onChange }) => {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
    ],
    content: initialHtml,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
  });

  if (!editor) return null;

  const setLink = () => {
    const prev = editor.getAttributes('link').href || '';
    const url = window.prompt('Введите URL ссылки (https://...):', prev);
    if (url === null) return;
    if (url.trim() === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    editor.chain().focus().extendMarkRange('link').setLink({ href: normalized }).run();
  };

  const btnClass = (active: boolean) =>
    `touch-target flex items-center justify-center rounded-lg border text-sm font-semibold px-2 ${
      active
        ? 'bg-accent text-white border-accent-bright'
        : 'bg-bg-elevated text-ink-primary border-line'
    }`;

  return (
    <div className="border border-line rounded-xl bg-bg-primary overflow-hidden">
      {/* Липкая панель инструментов — остаётся доступной при открытой экранной клавиатуре */}
      <div className="sticky top-0 z-20 bg-bg-surface border-b border-line p-2 space-y-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={btnClass(editor.isActive('bold'))}
            aria-label="Жирный"
            title="Жирный"
          >
            <Bold size={18} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={btnClass(editor.isActive('italic'))}
            aria-label="Курсив"
            title="Курсив"
          >
            <Italic size={18} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={btnClass(editor.isActive('underline'))}
            aria-label="Подчёркнутый"
            title="Подчёркнутый"
          >
            <UnderlineIcon size={18} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={btnClass(editor.isActive('strike'))}
            aria-label="Зачёркнутый"
            title="Зачёркнутый"
          >
            <Strikethrough size={18} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={btnClass(editor.isActive('bulletList'))}
            aria-label="Маркированный список"
            title="Маркированный список"
          >
            <List size={18} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={btnClass(editor.isActive('orderedList'))}
            aria-label="Нумерованный список"
            title="Нумерованный список"
          >
            <ListOrdered size={18} />
          </button>
          <button
            type="button"
            onClick={setLink}
            className={btnClass(editor.isActive('link'))}
            aria-label="Вставить ссылку"
            title="Вставить ссылку"
          >
            <LinkIcon size={18} />
          </button>
          {editor.isActive('link') && (
            <button
              type="button"
              onClick={() => editor.chain().focus().unsetLink().run()}
              className={btnClass(false)}
              aria-label="Убрать ссылку"
              title="Убрать ссылку"
            >
              <Unlink size={18} />
            </button>
          )}
        </div>

        {/* Цвета текста и маркер (выделение фоном) */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-line">
          <div className="flex items-center gap-1">
            <Highlighter size={16} className="text-ink-secondary mr-1" />
            {HIGHLIGHT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => editor.chain().focus().toggleHighlight({ color }).run()}
                className="touch-target flex items-center justify-center rounded-lg border border-line bg-bg-elevated"
                aria-label={`Маркер ${color}`}
                title="Выделить маркером"
              >
                <span className="w-5 h-5 rounded" style={{ backgroundColor: color }} />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <Palette size={16} className="text-ink-secondary mr-1" />
            {TEXT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => editor.chain().focus().setColor(color).run()}
                className="touch-target flex items-center justify-center rounded-lg border border-line bg-bg-elevated"
                aria-label={`Цвет текста ${color}`}
                title="Цвет текста"
              >
                <span
                  className="w-5 h-5 rounded-full border border-white/30"
                  style={{ backgroundColor: color }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>

      <EditorContent editor={editor} className="hw-content" />
    </div>
  );
};
