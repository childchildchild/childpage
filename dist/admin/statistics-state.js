export const statisticsStateKey='childpage-admin-statistics-v2';
const tabs=['overview','materials','devices','answers'];
export function cleanStatisticsState(value={}){
  const state={tab:tabs.includes(value?.tab)?value.tab:'overview',query:typeof value?.query==='string'?value.query.slice(0,160):'',sort:['count','name'].includes(value?.sort)?value.sort:'count',answerQuery:typeof value?.answerQuery==='string'?value.answerQuery.slice(0,160):'',answerSort:['count','name'].includes(value?.answerSort)?value.answerSort:'count',reports:{}};
  for(const field of ['materialPage','answerPage'])state[field]=Number.isInteger(value?.[field])&&value[field]>0&&value[field]<=100000?value[field]:1;
  if(value?.reports&&typeof value.reports==='object')for(const [key,item]of Object.entries(value.reports))if(['type','os','browser','group','deviceQuery'].includes(key)&&typeof item==='string')state.reports[key]=item.slice(0,160);else if(key==='devicePage'&&Number.isInteger(item)&&item>0&&item<=100000)state.reports[key]=item;
  return state;
}
export function readStatisticsState(){try{return cleanStatisticsState(JSON.parse(localStorage.getItem(statisticsStateKey)||'{}'));}catch{return cleanStatisticsState();}}
export function saveStatisticsState(state){try{localStorage.setItem(statisticsStateKey,JSON.stringify(cleanStatisticsState(state)));}catch{}}
