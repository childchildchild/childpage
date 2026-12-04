export const analyticsMetrics=['views','videoStarts','storyClicks'];
const validDate=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
};
export function summarizeMaterials(data,range){
  const counts=new Map(),totals=Object.fromEntries(analyticsMetrics.map(metric=>[metric,0])),days={};
  const valid=validDate(range?.start)&&validDate(range?.end)&&range.start<=range.end;
  if(!valid)return {counts,totals,days,valid:false};
  for(const [date,materials]of Object.entries(data.days||{})){
    if(date<range.start||date>range.end)continue;
    days[date]=materials;
    for(const [id,values]of Object.entries(materials)){
      const count=counts.get(id)||Object.fromEntries(analyticsMetrics.map(metric=>[metric,0]));
      for(const metric of analyticsMetrics){
        const raw=Number(values[metric]),value=Number.isFinite(raw)?Math.max(0,raw):0;
        count[metric]+=value;totals[metric]+=value;
      }
      counts.set(id,count);
    }
  }
  return {counts,totals,days,valid:true};
}
