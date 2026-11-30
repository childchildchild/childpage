import {towerColors} from './tower-world.mjs';

const materialTones=new Map();
export function tone(hex,amount){
  const key=hex+amount;if(materialTones.has(key))return materialTones.get(key);
  const value='#'+[1,3,5].map(offset=>Math.max(0,Math.min(255,parseInt(hex.slice(offset,offset+2),16)+amount)).toString(16).padStart(2,'0')).join('');
  materialTones.set(key,value);return value;
}
export function shaded(ctx,color,from,to){
  const fill=ctx.createLinearGradient(from.x,from.y,to.x,to.y);
  fill.addColorStop(0,tone(color,17));fill.addColorStop(.45,color);fill.addColorStop(1,tone(color,-19));return fill;
}

export function drawTowerObject(ctx,part,project,scale=1,details=true){
  const polygon=(points,color)=>{ctx.fillStyle=color;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();};
  const line=(a,b)=>{ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();};
  const materialShade=(color,from,to)=>shaded(ctx,color,from,to);
  const colors=part.kind==='console'?{front:'#647084',side:'#414c60',top:'#8692a5'}:towerColors[part.color%towerColors.length];
  const material=part.age===undefined?materialShade:color=>color;
  const left=part.x,right=part.x+part.width,near=part.z,far=part.z+part.depth,bottom=part.y,top=part.y+part.height;
  const bevel=Math.min(2.4,part.width*.12,part.height*.14);
  const a=project(left+bevel,top,near+bevel),b=project(right-bevel,top,near+bevel),c=project(right-bevel,top,far-bevel),d=project(left+bevel,top,far-bevel);
  const outerA=project(left,top-bevel,near),outerB=project(right,top-bevel,near),outerC=project(right,top-bevel,far),outerD=project(left,top-bevel,far);
  const lowerC=project(right,bottom,far),lowerD=project(left,bottom,far),lowerB=project(right,bottom,near);
  polygon([outerD,outerC,lowerC,lowerD],material(colors.front,outerD,lowerC));
  polygon([outerB,outerC,lowerC,lowerB],material(colors.side,outerB,lowerC));
  polygon([outerA,outerB,b,a],tone(colors.top,23));
  polygon([outerB,outerC,c,b],tone(colors.top,-24));
  polygon([outerC,outerD,d,c],tone(colors.front,-5));
  polygon([outerD,outerA,a,d],tone(colors.top,11));
  polygon([a,b,c,d],material(colors.top,a,c));
  polygon([project(left,bottom+1.2,far),project(right,bottom+1.2,far),lowerC,lowerD],tone(colors.front,-22));
  ctx.strokeStyle='#fffdfb70';ctx.lineWidth=.8*scale;
  line(a,b);line(a,d);
  if(part.kind==='book'&&part.width>4){
    polygon([project(left+1,top-3,far+.05),project(right-1,top-3,far+.05),project(right-1,bottom+3,far+.05),project(left+1,bottom+3,far+.05)],material('#f7eed8',project(left,top,far),project(right,bottom,far)));
    ctx.strokeStyle='#d6c8ac';ctx.lineWidth=.65*scale;
    for(const y of [bottom+6,top-5])line(project(left+2,y,far+.1),project(right-2,y,far+.1));
  }
  if(part.kind==='gift'){
    const middle=(left+right)/2,ribbon=Math.min(9,part.width*.16);
    polygon([project(middle-ribbon,top,far+.05),project(middle+ribbon,top,far+.05),project(middle+ribbon,bottom,far+.05),project(middle-ribbon,bottom,far+.05)],'#fff1cd');
  }
  if(part.kind==='suitcase'&&part.width>18){
    for(const portion of [.22,.78]){
      const x=left+part.width*portion;
      polygon([project(x-3,top-5,far+.1),project(x+3,top-5,far+.1),project(x+3,top-12,far+.1),project(x-3,top-12,far+.1)],'#f4d797');
    }
  }
  if(!details||part.width<5)return;
  // Keep raised details inside the object's silhouette.
  const upperA=project(left+bevel,top+10,near+bevel),upperB=project(right-bevel,top+10,near+bevel),upperD=project(left+bevel,top+10,far-bevel);
  ctx.save();ctx.beginPath();[upperA,upperB,b,c,d,upperD].forEach((point,index)=>{if(index)ctx.lineTo(point.x,point.y);else ctx.moveTo(point.x,point.y);});ctx.closePath();ctx.clip();
  const artLeft=left-(part.artOffset||0),artWidth=part.artWidth||part.width;
  const point=(u,v,lift=.15)=>project(artLeft+artWidth*u,top+lift,near+part.depth*v);
  const patch=(u,v,w,h,color,lift=.15)=>polygon([point(u,v,lift),point(u+w,v,lift),point(u+w,v+h,lift),point(u,v+h,lift)],color);
  const oval=(u,v,rx,rz,color,lift=.15)=>polygon(Array.from({length:16},(_,i)=>point(u+Math.cos(i*Math.PI/8)*rx,v+Math.sin(i*Math.PI/8)*rz,lift)),color);
  const raised=(u,v,w,h,rise,color,base=.15)=>{
    const aa=point(u,v,base+rise),bb=point(u+w,v,base+rise),cc=point(u+w,v+h,base+rise),dd=point(u,v+h,base+rise);
    polygon([dd,cc,point(u+w,v+h,base),point(u,v+h,base)],tone(color,-17));
    polygon([bb,cc,point(u+w,v+h,base),point(u+w,v,base)],tone(color,-32));
    polygon([aa,bb,cc,dd],materialShade(color,aa,cc));
  };
  if(part.kind==='book'){
    patch(.02,0,.09,1,colors.side);raised(.29,.32,.5,.34,.7,'#fff1d9');
    patch(.36,.4,.34,.025,colors.front,1);patch(.36,.48,.24,.025,colors.front,1);
    raised(.7,.82,.075,.18,1.1,'#e7899e');
    ctx.strokeStyle='#ffffff65';ctx.lineWidth=scale;line(point(.14,.08),point(.14,.91));
  }else if(part.kind==='console'){
    raised(0,.025,.21,.95,1.6,'#efa0b2');raised(.79,.025,.21,.95,1.6,'#9abfe9');
    raised(.245,.15,.51,.7,2,'#34445c');patch(.285,.21,.43,.57,'#a3c8d1',2.2);
    polygon([point(.29,.77,2.4),point(.43,.4,2.4),point(.56,.67,2.4),point(.65,.43,2.4),point(.71,.77,2.4)],'#78a8b2');
    polygon([point(.3,.22,2.5),point(.43,.22,2.5),point(.71,.59,2.5),point(.71,.74,2.5)],'#fffdfb30');
    raised(.075,.44,.07,.12,3,'#4e4865');raised(.095,.36,.03,.28,3,'#4e4865');
    for(const [u,v] of [[.87,.39],[.92,.48],[.87,.57],[.82,.48]]){oval(u,v,.025,.035,'#36455f',1.4);oval(u,v,.022,.032,'#64738e',3.2);oval(u-.004,v-.005,.01,.014,'#aebcd2',3.3);}
  }else if(part.kind==='gift'){
    raised(.43,0,.14,1,1.1,'#fff1cd');raised(0,.43,1,.14,1.1,'#fff1cd');
    oval(.4,.51,.14,.12,tone(colors.top,-23));oval(.62,.51,.14,.12,tone(colors.top,-23));
    oval(.4,.49,.12,.105,'#f4dba5',4);oval(.62,.49,.12,.105,'#f4dba5',4);
    oval(.39,.47,.075,.06,'#fff5d9',4.2);oval(.61,.47,.075,.06,'#fff5d9',4.2);
    raised(.47,.44,.08,.12,6,'#fff1cd');
  }else if(part.kind==='pencilcase'){
    raised(.08,.42,.84,.1,.9,colors.side);patch(.08,.445,.84,.035,'#f6dec1',1.1);
    raised(.73,.4,.075,.23,2.5,'#e8bf67');oval(.77,.64,.055,.06,'#d6a44e',2.6);oval(.77,.64,.027,.03,colors.top,2.8);
    ctx.strokeStyle='#ffffff65';ctx.lineWidth=scale;line(point(.1,.14),point(.89,.14));
  }else if(part.kind==='suitcase'){
    raised(.17,0,.085,1,1.3,colors.side);raised(.75,0,.085,1,1.3,colors.side);
    patch(.33,.17,.35,.22,'#51485f30');
    raised(.34,.2,.06,.14,5,'#65566e');raised(.6,.2,.06,.14,5,'#65566e');raised(.34,.2,.32,.07,3,'#776780',5);
    raised(.4,.68,.2,.14,.8,'#fff0cf');patch(.44,.72,.12,.015,colors.side,1.1);
  }
  ctx.restore();
}
