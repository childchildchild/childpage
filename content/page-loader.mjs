const version = '20261212-mobile-motion';

export function withPageLoader(html, prefix = '', {transitionScript = ''} = {}) {
  if (/<meta\b[^>]*http-equiv=["']refresh["']/i.test(html)) return html;
  const clean = html
    .replace(/tokens\.css\?v=[^"'\s]+/g,'tokens.css?v=20261211-no-focus-ring')
    .replace(/<!-- page-loader:head -->[\s\S]*?<!-- \/page-loader:head -->\s*/g, '')
    .replace(/<!-- page-loader:body -->[\s\S]*?<!-- \/page-loader:body -->\s*/g, '')
    .replace(/<script\b(?=[^>]*src=["'][^"']*(?:preferences|article-navigation)\.js(?:\?[^"']*)?["'])[^>]*>/gi, tag => /\bdefer\b/.test(tag) ? tag : tag.replace(/>$/, ' defer>'));
  const transition = transitionScript
    ? `<link rel="stylesheet" href="${prefix}page-transition.css?v=${version}"><script>${transitionScript}</script>`
    : '';
  const head = `<!-- page-loader:head --><link rel="stylesheet" href="${prefix}page-loader.css?v=${version}"><script src="${prefix}page-loader.js?v=${version}"${transition ? ' data-delay-loader' : ''} defer></script>${transition}<!-- /page-loader:head -->`;
  const body = '<!-- page-loader:body --><div class="site-loader" role="status" aria-label="Загрузка страницы"><span class="site-loader-ring" aria-hidden="true"></span></div><!-- /page-loader:body -->';
  return clean
    .replace(/(<meta\b[^>]*charset=[^>]+>)/i, `$1${head}`)
    .replace(/(<body\b[^>]*>)/i, `$1${body}`);
}
