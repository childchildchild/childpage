// Читаем размеры из заголовка; это не декодирование и не антивирусная проверка.
export function imageSize(bytes) {
  if(bytes.length>=24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
  if(bytes.length>=10&&/^GIF8[79]a$/.test(bytes.toString('ascii',0,6)))return {width:bytes.readUInt16LE(6),height:bytes.readUInt16LE(8)};
  if(bytes.length>=30&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'){
    const type=bytes.toString('ascii',12,16);
    if(type==='VP8X')return {width:1+bytes.readUIntLE(24,3),height:1+bytes.readUIntLE(27,3)};
    if(type==='VP8 '&&bytes[23]===0x9d&&bytes[24]===1&&bytes[25]===0x2a)return {width:bytes.readUInt16LE(26)&16383,height:bytes.readUInt16LE(28)&16383};
    if(type==='VP8L'&&bytes[20]===0x2f){const value=bytes.readUInt32LE(21);return {width:(value&16383)+1,height:((value>>>14)&16383)+1};}
  }
  if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216){
    for(let at=2;at+4<=bytes.length;){
      if(bytes[at++]!==255)return null;
      while(bytes[at]===255)at++;
      const marker=bytes[at++];
      if(marker===217||marker===218)return null;
      if(marker===1||marker>=208&&marker<=215)continue;
      if(at+2>bytes.length)return null;
      const length=bytes.readUInt16BE(at);
      if(length<2||at+length>bytes.length)return null;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&length>=7)return {width:bytes.readUInt16BE(at+5),height:bytes.readUInt16BE(at+3)};
      at+=length;
    }
  }
  return null;
}
