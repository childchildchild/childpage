// Keep DOM edits (including photos and formatting) in the same article history.
export function createEditorHistory(editor, undo, redo, {onRestore, isBusy}) {
  let entries = [], index = -1;
  function selection() {
    const selected = editor.ownerDocument.getSelection();
    if (!selected?.rangeCount || !editor.contains(selected.anchorNode) || !editor.contains(selected.focusNode)) return null;
    const path = node => {
      const result = [];
      while (node !== editor) { result.unshift([...node.parentNode.childNodes].indexOf(node)); node = node.parentNode; }
      return result;
    };
    return {anchor: path(selected.anchorNode), anchorOffset: selected.anchorOffset, focus: path(selected.focusNode), focusOffset: selected.focusOffset};
  }
  function updateButtons() {
    undo.disabled = index <= 0;
    redo.disabled = index >= entries.length - 1;
  }
  function rememberSelection() {
    if (entries[index]?.html === editor.innerHTML) entries[index].selection = selection() || entries[index].selection;
  }
  function commit() {
    observer.takeRecords();
    const html = editor.innerHTML;
    if (entries[index]?.html === html) return;
    entries.splice(index + 1);
    entries.push({html, selection: selection()});
    if (entries.length > 100) entries.shift();
    index = entries.length - 1;
    updateButtons();
  }
  const observer = new MutationObserver(commit);
  observer.observe(editor, {childList:true, subtree:true, characterData:true, attributes:true, attributeFilter:['href','style','color','src','data-src','data-alt']});
  function restore(direction) {
    if (isBusy()) return;
    commit();
    const next = index + direction;
    if (next < 0 || next >= entries.length) return;
    index = next;
    editor.innerHTML = entries[index].html;
    observer.takeRecords();
    editor.focus({preventScroll:true});
    const saved = entries[index].selection;
    if (saved) {
      const nodeAt = path => path.reduce((node, part) => node?.childNodes[part], editor);
      const anchor = nodeAt(saved.anchor), focus = nodeAt(saved.focus);
      if (anchor && focus) editor.ownerDocument.getSelection().setBaseAndExtent(anchor, saved.anchorOffset, focus, saved.focusOffset);
    }
    onRestore();
    updateButtons();
  }
  for (const [button, direction] of [[undo,-1],[redo,1]]) {
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => restore(direction));
  }
  editor.addEventListener('beforeinput', event => {
    if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
      event.preventDefault(); restore(event.inputType === 'historyUndo' ? -1 : 1);
    } else rememberSelection();
  });
  editor.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      restore(key === 'y' || event.shiftKey ? 1 : -1);
    }
  });
  editor.ownerDocument.addEventListener('selectionchange', rememberSelection);
  return {
    reset() {
      observer.takeRecords();
      entries = [{html:editor.innerHTML, selection:selection()}]; index = 0;
      updateButtons();
    },
  };
}
