// Чтение строк JavaScript через уже установленный синтаксический анализатор.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const require = createRequire(import.meta.url);
const {babelParse} = require(process.argv[2]);
const rows = [];
const ignored = new Set(['loc','start','end','extra','comments','leadingComments','trailingComments','innerComments','tokens','errors']);
for (const path of process.argv.slice(3)) {
  const source = await readFile(path,'utf8');
  const ast = babelParse(source,path,true);
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    let value;
    if (node.type === 'StringLiteral') value = node.value;
    if (node.type === 'TemplateLiteral') value = node.quasis.map(part=>part.value.cooked ?? part.value.raw).join('${…}');
    if (value && /[А-Яа-яЁё]/.test(value)) rows.push([path.replaceAll('\\','/'),node.loc.start.line,value]);
    for (const [key,child] of Object.entries(node)) {
      if (ignored.has(key)) continue;
      if (Array.isArray(child)) child.forEach(walk);
      else if (child && typeof child === 'object') walk(child);
    }
  }
  walk(ast);
}
process.stdout.write(JSON.stringify(rows));
