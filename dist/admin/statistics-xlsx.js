// Minimal, dependency-free OOXML package writer. All relationships stay inside the file.
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const DRAW='http://schemas.openxmlformats.org/drawingml/2006';
export const xlsxMime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const xml=value=>String(value??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
export function column(index){let result='';for(let value=index+1;value;value=Math.floor((value-1)/26))result=String.fromCharCode(65+(value-1)%26)+result;return result;}
const relationships=entries=>XML+`<Relationships xmlns="${PKG}">${entries.map(([id,type,target])=>`<Relationship Id="${id}" Type="${REL}/${type}" Target="${xml(target)}"/>`).join('')}</Relationships>`;
const bytes=value=>new TextEncoder().encode(value);
const crcTable=Uint32Array.from({length:256},(_,value)=>{for(let bit=0;bit<8;bit++)value=(value&1)?0xedb88320^(value>>>1):value>>>1;return value>>>0;});
function crc32(data){let crc=0xffffffff;for(const value of data)crc=crcTable[(crc^value)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function header(size){const data=new Uint8Array(size);return {data,view:new DataView(data.buffer)};}
export function zipFiles(files){
  const chunks=[],directory=[];let offset=0;
  for(const [path,value]of files){
    const name=bytes(path),data=typeof value==='string'?bytes(value):value,crc=crc32(data),local=header(30),central=header(46);
    local.view.setUint32(0,0x04034b50,true);local.view.setUint16(4,20,true);local.view.setUint16(6,0x800,true);local.view.setUint16(12,33,true);local.view.setUint32(14,crc,true);local.view.setUint32(18,data.length,true);local.view.setUint32(22,data.length,true);local.view.setUint16(26,name.length,true);
    central.view.setUint32(0,0x02014b50,true);central.view.setUint16(4,20,true);central.view.setUint16(6,20,true);central.view.setUint16(8,0x800,true);central.view.setUint16(14,33,true);central.view.setUint32(16,crc,true);central.view.setUint32(20,data.length,true);central.view.setUint32(24,data.length,true);central.view.setUint16(28,name.length,true);central.view.setUint32(42,offset,true);
    chunks.push(local.data,name,data);directory.push(central.data,name);offset+=local.data.length+name.length+data.length;
  }
  const directorySize=directory.reduce((sum,data)=>sum+data.length,0),end=header(22);end.view.setUint32(0,0x06054b50,true);end.view.setUint16(8,files.length,true);end.view.setUint16(10,files.length,true);end.view.setUint32(12,directorySize,true);end.view.setUint32(16,offset,true);
  const result=new Uint8Array(offset+directorySize+end.data.length);let at=0;for(const chunk of [...chunks,...directory,end.data]){result.set(chunk,at);at+=chunk.length;}return result;
}
function baseStyles(palette){
  const color=name=>{const value=String(palette[name]||'').replace(/^#/,'').toUpperCase();if(!/^[A-F0-9]{6}$/.test(value))throw new Error('Не удалось прочитать цвета оформления отчёта.');return value;};
  const font=(size,bold,tone)=>`<font><sz val="${size}"/><name val="${xml(palette.font||'Arial')}"/><color rgb="FF${color(tone)}"/>${bold?'<b/>':''}</font>`;
  const xf=(fontId=0,fillId=0,numFmtId=0,align='left')=>`<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" horizontal="${align}" wrapText="1"/></xf>`;
  return XML+`<styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts><fonts count="6">${font(12,false,'text')}${font(24,true,'accent')}${font(10,false,'muted')}${font(11,true,'white')}${font(12,true,'accent')}${font(12,false,'danger')}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${color('accent')}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${color('surface')}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11">${xf()}${xf(1)}${xf(2)}${xf(3,2)}${xf(0,0,3,'right')}${xf(0,0,165,'right')}${xf(0,0,164)}${xf(4)}${xf(4,3,3,'right')}${xf(5,0,3,'right')}${xf(0,3)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="2"><dxf><font><b/><color rgb="FF${color('white')}"/></font><fill><patternFill patternType="solid"><fgColor rgb="FF${color('accent')}"/><bgColor indexed="64"/></patternFill></fill></dxf><dxf><fill><patternFill patternType="solid"><fgColor rgb="FF${color('surface')}"/><bgColor indexed="64"/></patternFill></fill></dxf></dxfs><tableStyles count="1" defaultTableStyle="StatisticsStyle"><tableStyle name="StatisticsStyle" pivot="0" count="2"><tableStyleElement type="headerRow" dxfId="0"/><tableStyleElement type="firstRowStripe" size="1" dxfId="1"/></tableStyle></tableStyles></styleSheet>`;
}
function styles(palette){
  const extraFont=`<font><sz val="12"/><name val="${xml(palette.font||'Arial')}"/><color rgb="FF${palette.accent.replace('#','').toUpperCase()}"/><b/><u/></font>`;
  const xf=(font,fill=0,numFmt=0)=>`<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" horizontal="left" wrapText="1"/></xf>`;
  return baseStyles(palette).replace('<fonts count="6">','<fonts count="7">').replace('</fonts>',extraFont+'</fonts>')
    .replace('<cellXfs count="11">','<cellXfs count="15">').replace('</cellXfs>',xf(4,3)+xf(1,3,3)+xf(2,3)+xf(6)+'</cellXfs>').replaceAll('vertical="top"','vertical="center"');
}
function cellXml(value,row,index){
  const cell=value!==null&&typeof value==='object'?value:{value},style=cell.style??(typeof cell.value==='number'?4:0),reference=`${column(index)}${row}`;
  if(cell.formula){if(!Number.isFinite(cell.value))throw new Error('Некорректный результат формулы в отчёте.');return `<c r="${reference}" s="${style}"><f>${xml(cell.formula)}</f><v>${cell.value}</v></c>`;}
  if(cell.value===null||cell.value===undefined)return `<c r="${reference}" s="${style}"/>`;
  if(typeof cell.value==='number'){if(!Number.isFinite(cell.value))throw new Error('Некорректное число в отчёте.');return `<c r="${reference}" s="${style}"><v>${cell.value}</v></c>`;}
  const text=String(cell.value);if(text.length>32767)throw new Error('Одна из ячеек превышает допустимую длину Excel.');
  return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(text)}</t></is></c>`;
}
function richTitle(text,palette){return `<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="ru-RU" sz="1300" b="1"><a:solidFill><a:srgbClr val="${palette.text.replace('#','')}"/></a:solidFill><a:latin typeface="${xml(palette.font||'Arial')}"/></a:rPr><a:t>${xml(text)}</a:t></a:r></a:p></c:rich></c:tx>`;}
function chartXml(chart,id,palette){
  const axis1=id*10+1,axis2=id*10+2,colors=[palette.accent,palette.muted,palette.danger],line=chart.type==='line',horizontal=chart.horizontal!==false;
  const series=chart.series.map((series,index)=>{
    const points=series.values.map((value,point)=>value===null?'':`<c:pt idx="${point}"><c:v>${value}</c:v></c:pt>`).join('');
    const color=(series.color||colors[index%colors.length]).replace('#','');
    const categories=chart.dateRef?`<c:numRef><c:f>${xml(chart.dateRef)}</c:f><c:numCache><c:formatCode>dd.mm.yyyy</c:formatCode><c:ptCount val="${chart.categories.length}"/>${chart.categories.map((value,index)=>`<c:pt idx="${index}"><c:v>${value}</c:v></c:pt>`).join('')}</c:numCache></c:numRef>`:`<c:strLit><c:ptCount val="${chart.categories.length}"/>${chart.categories.map((value,index)=>`<c:pt idx="${index}"><c:v>${xml(value)}</c:v></c:pt>`).join('')}</c:strLit>`;
    return `<c:ser><c:idx val="${index}"/><c:order val="${index}"/><c:tx><c:v>${xml(series.name)}</c:v></c:tx><c:spPr>${line?`<a:ln w="25400"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill>${series.previous?'<a:prstDash val="dash"/>':''}</a:ln>`:`<a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:ln><a:noFill/></a:ln>`}</c:spPr>${line?'<c:marker><c:symbol val="circle"/><c:size val="3"/></c:marker>':''}<c:cat>${categories}</c:cat><c:val><c:numRef><c:f>${xml(series.ref)}</c:f><c:numCache><c:formatCode>#,##0</c:formatCode><c:ptCount val="${series.values.length}"/>${points}</c:numCache></c:numRef></c:val>${line?'<c:smooth val="0"/>':''}</c:ser>`;
  }).join('');
  const axisText=`<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000"><a:solidFill><a:srgbClr val="${palette.muted.replace('#','')}"/></a:solidFill><a:latin typeface="${xml(palette.font||'Arial')}"/></a:defRPr></a:pPr><a:endParaRPr lang="ru-RU"/></a:p></c:txPr>`;
  const chartType=line?`<c:lineChart><c:grouping val="standard"/>${series}<c:axId val="${axis1}"/><c:axId val="${axis2}"/></c:lineChart>`:`<c:barChart><c:barDir val="${horizontal?'bar':'col'}"/><c:grouping val="clustered"/>${series}<c:gapWidth val="70"/><c:axId val="${axis1}"/><c:axId val="${axis2}"/></c:barChart>`;
  return XML+`<c:chartSpace xmlns:c="${DRAW}/chart" xmlns:a="${DRAW}/main" xmlns:r="${REL}"><c:lang val="ru-RU"/><c:chart><c:title>${richTitle(chart.title,palette)}<c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${chartType}<c:catAx><c:axId val="${axis1}"/><c:scaling><c:orientation val="${!line&&horizontal?'maxMin':'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${!line&&horizontal?'l':'b'}"/>${chart.dateRef?'<c:numFmt formatCode="dd.mm" sourceLinked="0"/>':''}<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>${axisText}<c:crossAx val="${axis2}"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:tickLblSkip val="${line?Math.max(1,Math.ceil(chart.categories.length/6)):1}"/></c:catAx><c:valAx><c:axId val="${axis2}"/><c:scaling><c:orientation val="minMax"/>${line?'':'<c:min val="0"/>'}</c:scaling><c:delete val="0"/><c:axPos val="${!line&&horizontal?'b':'l'}"/><c:majorGridlines/><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>${axisText}<c:crossAx val="${axis1}"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx></c:plotArea>${chart.series.length>1?`<c:legend><c:legendPos val="b"/><c:layout/>${axisText}</c:legend>`:''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="${palette.white.replace('#','')}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`;
}
function drawingXml(charts){
  return XML+`<xdr:wsDr xmlns:xdr="${DRAW}/spreadsheetDrawing" xmlns:a="${DRAW}/main">${charts.map((chart,index)=>`<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${chart.anchor?.col??10}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${chart.anchor?.row??4}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${(chart.anchor?.col??10)+(chart.anchor?.cols??9)}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${(chart.anchor?.row??4)+(chart.anchor?.rows??18)}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${index+2}" name="${xml(chart.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${DRAW}/chart"><c:chart xmlns:c="${DRAW}/chart" xmlns:r="${REL}" r:id="rId${index+1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')}</xdr:wsDr>`;
}
export async function createXlsx(sheets,{palette,createdAt=new Date().toISOString()}={}){
  const files=[],overrides=[],workbookRels=[],sheetTags=[];let chartId=0,tableId=0;
  const add=(path,content,type)=>{files.push([path,content]);if(type)overrides.push(`<Override PartName="/${path}" ContentType="${type}"/>`);};
  add('xl/styles.xml',styles(palette),'application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml');
  for(let index=0;index<sheets.length;index++){
    const sheet=sheets[index],id=index+1,rows=[...sheet.rows].sort((a,b)=>a[0]-b[0]),rels=[],tables=[],charts=sheet.charts||[];
    if(rows.at(-1)?.[0]>1048576)throw new Error('В отчёте больше строк, чем поддерживает один лист Excel.');
    for(const table of sheet.tables||[]){
      const current=++tableId,ref=`A${table.headerRow}:${column(table.headers.length-1)}${table.endRow}`;tables.push(`rIdTable${current}`);rels.push([`rIdTable${current}`,'table',`../tables/table${current}.xml`]);
      add(`xl/tables/table${current}.xml`,XML+`<table xmlns="${MAIN}" id="${current}" name="Statistics${current}" displayName="Statistics${current}" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${table.headers.length}">${table.headers.map((name,index)=>`<tableColumn id="${index+1}" name="${xml(name)}"/>`).join('')}</tableColumns><tableStyleInfo name="StatisticsStyle" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`,'application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml');
    }
    if(charts.length){
      rels.push(['rIdDrawing','drawing',`../drawings/drawing${id}.xml`]);const drawingRels=[];
      charts.forEach((chart,at)=>{const current=++chartId;drawingRels.push([`rId${at+1}`,'chart',`../charts/chart${current}.xml`]);add(`xl/charts/chart${current}.xml`,chartXml(chart,current,palette),'application/vnd.openxmlformats-officedocument.drawingml.chart+xml');});
      add(`xl/drawings/drawing${id}.xml`,drawingXml(charts),'application/vnd.openxmlformats-officedocument.drawing+xml');add(`xl/drawings/_rels/drawing${id}.xml.rels`,relationships(drawingRels));
    }
    const maxColumn=Math.max(sheet.widths.length,charts.length?Math.max(...charts.map(chart=>(chart.anchor?.col??10)+(chart.anchor?.cols??9))):0),lastRow=Math.max(rows.at(-1)?.[0]||1,charts.length?Math.max(...charts.map(chart=>(chart.anchor?.row??4)+(chart.anchor?.rows??18)+1)):0);
    const rowXml=rows.map(([row,cells])=>{const height=sheet.heights?.get(row)||Math.min(240,Math.max(22,...cells.map((cell,index)=>{const value=cell?.value??cell;if(typeof value!=='string')return 22;return Math.ceil(value.length/Math.max(12,(sheet.widths[index]||18)*1.5))*17;})));return `<row r="${row}" ht="${height}" customHeight="1">${cells.map((cell,index)=>cellXml(cell,row,index)).join('')}</row>`;}).join('');
    const frozen=sheet.freezeRows??5,frozenColumns=sheet.freezeColumns||0,firstCell=`${column(frozenColumns)}${frozen+1}`,pane=frozenColumns?'bottomRight':'bottomLeft';
    const hyperlinks=(sheet.hyperlinks||[]).length?`<hyperlinks>${sheet.hyperlinks.map(link=>`<hyperlink ref="${xml(link.ref)}" location="${xml(link.location)}"/>`).join('')}</hyperlinks>`:'';
    add(`xl/worksheets/sheet${id}.xml`,XML+`<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><tabColor rgb="FF${palette.accent.replace('#','')}"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${column(maxColumn-1)}${lastRow}"/><sheetViews><sheetView showGridLines="0" zoomScale="100" workbookViewId="0"><pane ${frozenColumns?`xSplit="${frozenColumns}" `:''}ySplit="${frozen}" topLeftCell="${firstCell}" activePane="${pane}" state="frozen"/><selection pane="${pane}" activeCell="${firstCell}" sqref="${firstCell}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="22"/><cols>${Array.from({length:maxColumn},(_,at)=>`<col min="${at+1}" max="${at+1}" width="${sheet.widths[at]||12}" customWidth="1"${sheet.hiddenColumns?.includes(at)?' hidden="1"':''}/>`).join('')}</cols><sheetData>${rowXml}</sheetData>${sheet.merges?.length?`<mergeCells count="${sheet.merges.length}">${sheet.merges.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`:''}${hyperlinks}<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="${sheet.orientation||'landscape'}" fitToWidth="1" fitToHeight="${sheet.fitToHeight??0}"/>${charts.length?'<drawing r:id="rIdDrawing"/>':''}${tables.length?`<tableParts count="${tables.length}">${tables.map(id=>`<tablePart r:id="${id}"/>`).join('')}</tableParts>`:''}</worksheet>`,'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml');
    if(rels.length)add(`xl/worksheets/_rels/sheet${id}.xml.rels`,relationships(rels));
    workbookRels.push([`rId${id}`,'worksheet',`worksheets/sheet${id}.xml`]);sheetTags.push(`<sheet name="${xml(sheet.name)}" sheetId="${id}" r:id="rId${id}"/>`);
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  workbookRels.push(['rIdStyles','styles','styles.xml']);
  add('xl/workbook.xml',XML+`<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheetTags.join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml');
  add('xl/_rels/workbook.xml.rels',relationships(workbookRels));
  add('docProps/core.xml',XML+`<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Статистика сайта «Детская страница»</dc:title><dc:creator>Детская страница</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${xml(createdAt)}</dcterms:created></cp:coreProperties>`,'application/vnd.openxmlformats-package.core-properties+xml');
  add('_rels/.rels',XML+`<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
  add('[Content_Types].xml',XML+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.join('')}</Types>`);
  return zipFiles(files);
}
