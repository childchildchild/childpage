// Один запуск разрешённых локальных проверок. Резервирование, мониторинг и деплой не вызываются.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {writeFile} from 'node:fs/promises';
import {dirname, resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const run=promisify(execFile);
const options=Object.fromEntries(process.argv.slice(2).map(value=>value.replace(/^--/,'').split(/=(.*)/s).slice(0,2)));
const python=options.python || 'python';
const results=[];
const {stdout:branch}=await run('git',['branch','--show-current'],{cwd:root});
if (!branch.trim() || branch.trim()==='main') throw new Error('Для обновления отчётов нужна отдельная рабочая ветка.');
async function check(label,program,args,timeout=60000) {
  try {
    const output=await run(program,args,{cwd:root,timeout,maxBuffer:2_000_000});
    if (output.stdout) process.stdout.write(output.stdout);
    results.push([label,'Пройдено']);
  } catch (error) {
    results.push([label,'Не пройдено']);
    if (error.stdout) process.stdout.write(error.stdout);
    if (error.stderr) process.stderr.write(error.stderr);
    throw new Error('Проверка остановлена: '+label,{cause:error});
  }
}
let failed=false;
try {
  await check('Тесты генератора SEO',process.execPath,['--test','content/seo.test.mjs']);
  await check('Синтаксис сборки',process.execPath,['--check','build.mjs']);
  await check('Синтаксис каталога',process.execPath,['--check','dist/catalog.js']);
  await check('Синтаксис переходов',process.execPath,['--check','dist/article-navigation.js']);
  await check('Ссылки и ресурсы',python,['scripts/check-public-links.py']);
  const seoArgs=['scripts/check-seo.py','--strict'];
  for (const skip of (options['skip-seo'] || '').split(',').filter(Boolean)) seoArgs.push('--skip',skip);
  await check('Метаданные и карта сайта',python,seoArgs);
  if ('browser-check' in options) {
    const browserArgs=['scripts/check-public-site.mjs'];
    if (options['playwright-module']) browserArgs.push('--playwright-module='+options['playwright-module']);
    if (options.browser) browserArgs.push('--browser='+options.browser);
    await check('Изолированные сборки и браузер',process.execPath,browserArgs,60000);
  } else results.push(['Изолированные сборки и браузер','Не запускались: не указан --browser-check']);
} catch (error) {
  failed=true;
  process.stderr.write(error.message+'\n');
} finally {
  const report=['# Последний общий прогон','', 'Проверены только локальные исходники и публичная папка. Рабочие данные и учётные записи не использовались. К внешним сервисам не обращались. Админка, резервирование, healthcheck и деплой не запускались. Отчёт относится к последнему запуску, а не ко всем историческим проверкам.','', '| Проверка | Результат |','|---|---|',...results.map(([label,status])=>`| ${label} | ${status} |`),'', 'В отчёте public-links.md могут оставаться замечания о запасных форматах шрифтов: успешное выполнение скрипта не означает отсутствие замечаний. Явные исключения SEO перечислены в seo-validation.md; они не считаются проверенными. Если прогон остановлен, следующие этапы не выполнены.','', 'Скрипт не устанавливает библиотеки, не исправляет код, не создаёт коммиты и не изменяет ветку. Обновляются только отчёты и изолированные проверочные файлы.',''];
  await writeFile(join(root,'reports/check-run.md'),report.join('\n'));
}
if (failed) process.exitCode=1;
