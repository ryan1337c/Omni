"use client";

import { useLayoutEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

import { useMissingInfoField } from './MissingInfoContext';

type EditableTextProps = {
  value: string;
  onChange: (value: string) => void;
  /** Shown while empty; also gives empty fields a clickable width and an accessible name. */
  placeholder: string;
  className?: string;
  /** Stable field key used by the Missing Info overlay to highlight and explain issues. */
  fieldKey?: string;
  /** When set, Enter calls this (e.g. to add the next bullet). Otherwise Enter is ignored. */
  onEnter?: () => void;
  /** Called when Backspace is pressed in an already-empty field (e.g. to remove a bullet). */
  onBackspaceWhenEmpty?: () => void;
};

/** A focused empty field has no text node, so the caret has nowhere to render. */
const CARET_ANCHOR = '\u200B';

/** Focus an editable element and put the caret after its last character. */
export function focusAtEnd(element: HTMLElement) {
  element.focus();
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function withoutCaretAnchor(text: string): string {
  return text.replaceAll(CARET_ANCHOR, '');
}

/** Give an empty field a text node so the caret is visible, without changing its value. */
function ensureCaretAnchor(element: HTMLElement) {
  if (element.textContent) return;
  element.textContent = CARET_ANCHOR;
  focusAtEnd(element);
}

/**
 * Single-line inline editor. It is uncontrolled: the DOM owns the text while the user types, and
 * `value` is written back only when it differs from what's on screen, so the caret never jumps.
 */
export default function EditableText({
  value,
  onChange,
  placeholder,
  className,
  fieldKey,
  onEnter,
  onBackspaceWhenEmpty,
}: EditableTextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const { issue, onInspect, onLeave } = useMissingInfoField(fieldKey);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const shown = document.activeElement === element && value === '' ? CARET_ANCHOR : value;
    if (element.textContent !== shown) {
      element.textContent = shown;
      if (shown === CARET_ANCHOR) focusAtEnd(element);
    }
  }, [value]);

  const handleFocus = () => {
    const element = ref.current;
    if (!element) return;
    ensureCaretAnchor(element);
    if (issue) onInspect(issue, element);
  };

  const handleBlur = () => {
    const element = ref.current;
    if (element && !withoutCaretAnchor(element.textContent ?? '')) {
      element.replaceChildren();
    }
    if (issue) onLeave(issue.fieldKey);
  };

  const handleInput = () => {
    const element = ref.current;
    if (!element) return;
    const text = withoutCaretAnchor(element.textContent ?? '');
    // Browsers can leave a stray <br> after the text is cleared, which defeats the :empty placeholder.
    if (!text) {
      element.replaceChildren();
      if (document.activeElement === element) ensureCaretAnchor(element);
    } else if ((element.textContent ?? '').includes(CARET_ANCHOR)) {
      element.textContent = text;
      focusAtEnd(element);
    }
    onChange(text);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'Enter') {
      event.preventDefault();
      onEnter?.();
    } else if (
      event.key === 'Backspace' &&
      onBackspaceWhenEmpty &&
      !withoutCaretAnchor(ref.current?.textContent ?? '')
    ) {
      event.preventDefault();
      onBackspaceWhenEmpty();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLSpanElement>) => {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain').replace(/\s+/g, ' ');
    // Deprecated, but still the only insertion API that keeps the browser's native undo stack.
    document.execCommand('insertText', false, text);
  };

  return (
    <span
      ref={ref}
      role="textbox"
      aria-label={placeholder}
      contentEditable="plaintext-only"
      spellCheck
      data-placeholder={placeholder}
      data-missing-info={issue ? 'true' : undefined}
      className={className}
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onPointerEnter={issue ? () => ref.current && onInspect(issue, ref.current) : undefined}
      onPointerLeave={
        issue
          ? () => {
              if (document.activeElement !== ref.current) onLeave(issue.fieldKey);
            }
          : undefined
      }
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
}
