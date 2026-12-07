import {createHash} from 'node:crypto';

export function withPublicCsp(html) {
  html=html.replace(/<meta\b(?=[^>]*data-public-csp)[^>]*>\s*/gi,'');
  // Существующую отдельную политику, например в админке, не ослабляем.
  if(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["']/i.test(html))return html;
  const hashes=new Set();
  for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    if(/\bsrc\s*=/.test(match[1]))continue;
    const source=match[2].replace(/\r\n?/g,'\n');
    hashes.add("'sha256-"+createHash('sha256').update(source).digest('base64')+"'");
  }
  const policy="script-src 'self' "+[...hashes].join(' ')+"; object-src 'none'; base-uri 'self'";
  const meta=`<meta data-public-csp http-equiv="Content-Security-Policy" content="${policy}">`;
  if(/<meta\b[^>]*charset=[^>]+>/i.test(html))return html.replace(/(<meta\b[^>]*charset=[^>]+>)/i,tag=>tag+meta);
  return html.replace(/<head\b[^>]*>/i,head=>head+meta);
}
