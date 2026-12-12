import {textPalette} from '../text-palette.js?v=20261202-expanded-palette1';

const colors = new Set(textPalette.map(color => color.value));
const inlineMarkup = /(?<![\\*])\*\*([^*\n]+)\*\*(?!\*)|(?<![\\*])\*([^*\n]+)\*(?!\*)|(?<![\\~])~~([^~\n]+)~~(?!~)|(?<![!\\])\[([^\[\]\n]+)\]\((https:\/\/[^\s()]+)\)|(?<!\\)\{(#[\da-fA-F]{6})\|([^{}\n]+)\}/g;
const listMarker = /^(\d+\.|[-*])[ \t]+(.+)$/;

function parseInteraction(header, lines) {
  const [, kind, question = ''] = header;
  const quiz = kind.toLowerCase() === 'викторина';
  const details = lines.filter(Boolean);
  const explanation = quiz ? /^Пояснение: *(\S.*)$/i.exec(details.pop() || '')?.[1] : undefined;
  const answer = quiz ? Number(/^Ответ: *(\d+)$/i.exec(details.pop() || '')?.[1]) : undefined;
  const choices = details.map(line => listMarker.exec(line)?.[2]);
  if (!question || question.length > 300 || choices.length < 2 || choices.length > (quiz ? 4 : 6) || choices.some(choice => !choice || choice.length > 200) || new Set(choices).size !== choices.length) return null;
  if (quiz && (!explanation || explanation.length > 500 || !choices[answer - 1])) return null;
  return quiz ? {type: 'quiz', question, choices, answer, explanation} : {type: 'poll', question, choices};
}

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
      const [, bold, italic, strike, label, href, hex, colored] = match;
      const content = bold ?? italic ?? strike ?? label ?? colored;
      const color = hex?.toLowerCase();
      if (content !== content.trim() || (href && !safeHttps(href)) || (color && !colors.has(color))) continue;
      const mark = bold ? 'bold' : italic ? 'italic' : strike ? 'strike' : '';
      if (match.index > offset) result.push({text: value.slice(offset, match.index)});
      result.push(color ? {text: content, color} : href ? {text: content, href} : {text: content, marks: [mark]});
      offset = match.index + match[0].length;
      detected = true;
    }
    if (offset < value.length) result.push({text: value.slice(offset)});
    return result;
  }

  const lines = (fenced?.[1] ?? text).split('\n').map(line => line.trim());
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line) { previous = undefined; continue; }
    const interaction = /^:::(опрос|викторина)(?:[ \t]+(.*))?$/i.exec(line);
    if (interaction) {
      const end = lines.indexOf(':::', index + 1);
      const block = end === -1 ? null : parseInteraction(interaction, lines.slice(index + 1, end));
      if (!block) return {error: `Проверьте блок «${interaction[1].toLowerCase()}» в строке ${index + 1}.`};
      blocks.push(block);
      detected = true;
      previous = undefined;
      index = end;
      continue;
    }
    const list = listMarker.exec(line);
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
