import {buildStatisticsWorkbook} from './statistics-export-data.js?v=20261210-new-year-category';
import {createXlsx,xlsxMime} from './statistics-xlsx.js?v=20261206-report-fill';

export async function downloadStatistics(snapshot){
  const styles=getComputedStyle(document.documentElement);
  const color=token=>{const value=styles.getPropertyValue(token).trim();return /^#[a-f\d]{3}$/i.test(value)?'#'+[...value.slice(1)].map(char=>char+char).join(''):value;};
  const palette=Object.fromEntries(Object.entries({accent:'--color-accent',text:'--color-text',muted:'--color-text-muted',white:'--color-white',surface:'--color-surface',danger:'--color-danger'}).map(([key,token])=>[key,color(token)]));
  palette.font=styles.getPropertyValue('--font-family-body').split(',')[0].trim().replace(/["']/g,'')||'Arial';
  const workbook=buildStatisticsWorkbook(snapshot),bytes=await createXlsx(workbook.sheets,{palette,createdAt:workbook.createdAt});
  const url=URL.createObjectURL(new Blob([bytes],{type:xlsxMime})),link=document.createElement('a');
  link.href=url;link.download=workbook.filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
