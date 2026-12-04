const types=new Set(['desktop','mobile','tablet','other']);
const systems=new Set(['Android','iOS','iPadOS','Windows','macOS','Linux','ChromeOS','Other']);
const browsers=new Set(['Chrome','Safari','Firefox','Edge','Opera','Yandex','Other']);
export function recordSiteEvent(data,event,now=new Date()){
  if(!event||typeof event!=='object')return false;
  const day=new Date(now.getTime()+10800000).toISOString().slice(0,10);
  if(event.metric==='pageOpen'){
    const device=event.device;if(!device||!types.has(device.type)||!systems.has(device.os)||!browsers.has(device.browser))return false;
    data.devices||={};const bucket=data.devices[day]||={},key=[device.type,device.os,device.browser].join(':');
    const row=bucket[key]||={type:device.type,os:device.os,browser:device.browser,count:0};row.count++;
  }else return false;
  for(const key of Object.keys(data.devices||{}).sort().slice(0,-366))delete data.devices[key];
  data.siteAnalyticsStartedAt||=now.toISOString();return true;
}
