export function withAccessibilityHints(html) {
  html=html.replace(/<i\b(?=[^>]*class=["'][^"']*\bph-(?:bold|fill)\b)[^>]*>/gi,tag=>/\baria-hidden=/.test(tag)?tag:tag.replace(/>$/,' aria-hidden="true">'));
  html=html.replace(/<button\b[^>]*>[\s\S]*?<\/button>/gi,button=>{
    const opening=button.slice(0,button.indexOf('>')+1);
    if(/\baria-label(?:ledby)?=/.test(opening))return button;
    const title=opening.match(/\btitle=(["'])(.*?)\1/i);
    if(!title||button.replace(/<[^>]*>/g,'').trim())return button;
    return button.replace(/>$/, '>').replace(opening,opening.replace(/>$/,` aria-label=${title[1]}${title[2]}${title[1]}>`));
  });
  return html;
}
