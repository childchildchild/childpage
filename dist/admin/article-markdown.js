const inlineMarkup = /(?<![\\*])\*\*([^*\n]+)\*\*(?!\*)|(?<![\\*])\*([^*\n]+)\*(?!\*)|(?<![\\~])~~([^~\n]+)~~(?!~)|(?<![!\\])\[([^\[\]\n]+)\]\((https:\/\/[^\s()]+)\)/g;

export function parsePastedMarkdown(source, {allowListsOnly = true, separateLines = false} = {}) {
  const text = source.replace(/\r\n?|\u2028|\u2029/g, '\n').replace(/\u00a0/g, ' ').trim();
  const fenced = /^```(?:markdown|md)?[ \t]*\n([\s\S]*?)\n```$/i.exec(text);
  if (!fenced && /^```/m.test(text)) return null;
  const blocks = [];
  let detected = Boolean(fenced), hasList = false;
  let previous;

  function runs(value) {
    const result = [];
    let offset = 0;
    for (const match of value.matchAll(inlineMarkup)) {
      const [, bold, italic, strike, label, href] = match;
      const content = bold ?? italic ?? strike ?? label;
      if (content !== content.trim() || (href && !safeHttps(href))) continue;
      const mark = bold ? 'bold' : italic ? 'italic' : strike ? 'strike' : '';
      if (match.index > offset) result.push({text: value.slice(offset, match.index)});
      result.push(href ? {text: content, href} : {text: content, marks: [mark]});
      offset = match.index + match[0].length;
      detected = true;
    }
    if (offset < value.length) result.push({text: value.slice(offset)});
    return result;
  }

  for (const raw of (fenced?.[1] ?? text).split('\n')) {
    const line = raw.trim();
    if (!line) { previous = undefined; continue; }
    const list = /^(\d+\.|[-*])[ \t]+(.+)$/.exec(line);
    const heading = /^#{1,6}[ \t]+(.+)$/.exec(line);
    const quote = /^>[ \t]+(.+)$/.exec(line);
    if (list) {
      const ordered = list[1].endsWith('.');
      if (previous?.type !== 'list' || previous.ordered !== ordered) {
        previous = {type: 'list', ordered, items: []};
        blocks.push(previous);
      }
      previous.items.push(runs(list[2]));
      hasList = true;
      continue;
    }
    const type = heading ? 'heading' : quote ? 'quote' : 'paragraph';
    const lineRuns = runs(heading?.[1] ?? quote?.[1] ?? line);
    if (previous?.type === type && (type === 'quote' || (type === 'paragraph' && !separateLines))) previous.runs.push({text: ' '}, ...lineRuns);
    else {
      previous = {type, runs: lineRuns};
      blocks.push(previous);
    }
    if (heading || quote) detected = true;
  }
  if ((!detected && !(allowListsOnly && hasList)) || !blocks.length) return null;
  return {blocks, inline: !fenced && !text.includes('\n') && blocks[0].type === 'paragraph'};
}

function safeHttps(href) {
  if (href.length > 1000) return false;
  try { return new URL(href).protocol === 'https:'; }
  catch { return false; }
}

export function applyTypedBold(editor, event) {
  if (event.isComposing || event.inputType !== 'insertText' || !event.data?.endsWith('*')) return;
  const doc = editor.ownerDocument;
  const selection = doc.getSelection();
  const node = selection?.anchorNode;
  if (!selection?.isCollapsed || node?.nodeType !== 3 || !editor.contains(node) || node.parentElement.closest('strong,b,[contenteditable="false"]')) return;
  const end = selection.anchorOffset;
  const match = /(?<![\\*])\*\*([^*\n]+)\*\*$/.exec(node.data.slice(0, end));
  if (!match || match[1] !== match[1].trim()) return;
  const range = doc.createRange();
  range.setStart(node, match.index);
  range.setEnd(node, end);
  range.deleteContents();
  const bold = doc.createElement('strong');
  bold.textContent = match[1];
  range.insertNode(bold);
  // Browsers otherwise continue typing inside the bold run at its right edge.
  const caret = doc.createElement('span');
  caret.dataset.markdownCaret = '';
  caret.textContent = '\u200B';
  bold.after(caret);
  selection.collapse(caret.firstChild, 1);
}
