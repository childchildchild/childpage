const types=new Set(['desktop','mobile','tablet','other']);
const systems=new Set(['Android','iOS','iPadOS','Windows','macOS','Linux','ChromeOS','Other']);
const browsers=new Set(['Chrome','Safari','Firefox','Edge','Opera','Yandex','Other']);
export function recordSiteEvent(data,event,now=new Date()){
  if(!event||typeof event!=='object')return false;
  const day=new Date(now.getTime()+10800000).toISOString().slice(0,10);
  if(event.metric==='search'){
    if(typeof event.query!=='string'||event.query.length>160||!Number.isInteger(event.results)||event.results<0||event.results>100000)return false;
    const query=event.query.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('ru-RU');if(query.length<2)return false;
    data.searches||={};const bucket=data.searches[day]||={};const key=`q:${query}`;
    if(!bucket[key]&&Object.keys(bucket).length>=2000)return false;
    const row=bucket[key]||={query,count:0,empty:0};row.count++;if(!event.results)row.empty++;
  }else if(event.metric==='pageOpen'){
    const device=event.device;if(!device||!types.has(device.type)||!systems.has(device.os)||!browsers.has(device.browser))return false;
    data.devices||={};const bucket=data.devices[day]||={},key=[device.type,device.os,device.browser].join(':');
    const row=bucket[key]||={type:device.type,os:device.os,browser:device.browser,count:0};row.count++;
  }else return false;
  for(const field of ['searches','devices'])for(const key of Object.keys(data[field]||{}).sort().slice(0,-366))delete data[field][key];
  data.siteAnalyticsStartedAt||=now.toISOString();return true;
}
