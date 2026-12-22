// Dependency-free OOXML workbook; generated in the user's browser, not uploaded.
const enc=new TextEncoder();
const bytes=s=>enc.encode(s);
const xml=v=>String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
function crc32(a){let c=0xffffffff;for(const b of a){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function zip(files){
  const chunks=[],central=[];let offset=0,centralSize=0;
  for(const [name,raw] of Object.entries(files)){
    const n=bytes(name),data=typeof raw==="string"?bytes(raw):raw,crc=crc32(data);
    const local=new Uint8Array(30),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);
    const cd=new Uint8Array(46),d=new DataView(cd.buffer);
    d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint32(16,crc,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);
    chunks.push(local,n,data);central.push(cd,n);centralSize+=cd.length+n.length;offset+=local.length+n.length+data.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,Object.keys(files).length,true);e.setUint16(10,Object.keys(files).length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  return new Blob([...chunks,...central,end],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
function col(i){let out="";for(i++;i>0;i=Math.floor((i-1)/26))out=String.fromCharCode(65+(i-1)%26)+out;return out;}
function sheet(rows,widths,{drawing=false,rowHeights={}}={}){
 const body=rows.map((row,i)=>'<row r="'+(i+1)+'"'+(rowHeights[i+1]?' ht="'+rowHeights[i+1]+'" customHeight="1"':'')+'>'+row.map((v,j)=>'<c r="'+col(j)+(i+1)+'" s="'+(i===0?1:2)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join("")+'</row>').join("");
 return decl+'<worksheet xmlns="'+ns+'" xmlns:r="'+rel+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData>'+body+'</sheetData>'+(drawing?' <drawing r:id="rId1"/>':'')+'</worksheet>';
}
const relationships=items=>decl+'<Relationships xmlns="'+pkg+'">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join("")+'</Relationships>';
function imageBytes(s){try{if(typeof s!=="string"||s.length>2100000)return null;const b=Uint8Array.from(atob(s),v=>v.charCodeAt(0));return b[0]===255&&b[1]===216?b:null;}catch{return null;}}
function jpegSize(b){
 try{for(let i=2;i+9<b.length;){if(b[i++]!==255)break;while(b[i]===255)i++;const marker=b[i++];if(marker===0xd9||marker===0xda)break;const len=(b[i]<<8)|b[i+1];if(len<2)break;if([0xc0,0xc1,0xc2,0xc3].includes(marker))return {width:(b[i+5]<<8)|b[i+6],height:(b[i+3]<<8)|b[i+4]};i+=len;}}catch{}
 return {width:1600,height:1000};
}
export function buildQaWorkbook(report){
 const cases=report.cases||[],evidence=report.evidence||[],files={};
 const summary=[["Metric","Value"],["Run ID",report.runId||""],["Agent version",report.version||""],["Started",report.startedAt||""],["Finished",report.finishedAt||""],["Duration (seconds)",report.duration??""],["Assessment",report.verdict||""],["Total",cases.length],...["passed","failed","blocked","inconclusive","not_tested"].map(s=>[s,cases.filter(c=>c.status===s).length]),["Evidence captured",evidence.filter(e=>e.status==="captured").length],["Overall timeout",report.runExpired?"Yes":"No"]];
 const rows=[["Test ID","Scenario","Execution steps","Expected result","Actual result","Status","Completed at","Elapsed since prior result (ms)","Evidence IDs","Evidence status"],...cases.map(c=>[c.id,c.title,c.steps||"Not recorded",c.expected,c.actual,c.status,c.completedAt,c.durationMs,c.evidenceIds?.join("; "),evidence.filter(e=>c.evidenceIds?.includes(e.id)).map(e=>e.id+": "+e.status).join("; ")])];
 const diagnostics=[["Category","Details","Status / source"],...(report.errors||[]).map(e=>["Console",typeof e==="string"?e:e.message,e.source||""]),...(report.network||[]).map(e=>["HTTP",e.path,e.status]),...(report.blocked||[]).map(e=>["Policy restriction",e.path,e.method+" "+e.reason]),...(report.transport||[]).map(e=>["Transport",e.path,e.reason]),...(report.actionLog||[]).map(e=>["Action",e.step,e.status+" "+e.at])];
 const fields=[["Screen","Label","Tag","Type","Required attribute","Maximum length"],...(report.fields||[]).map(f=>[f.screen||"",f.label,f.tag,f.type,f.required?"Yes":"No",f.maxLength??""])];
 const evidenceRows=[["Evidence ID","Screen / stage","Status","Captured at","Test IDs","SHA-256 / reason","Screenshot"]],heights={},anchors=[],imageRels=[];
 for(const e of evidence){
   const image=imageBytes(e.image),idx=anchors.length+1,row=evidenceRows.length+1;
   evidenceRows.push([e.id,e.stage,e.status,e.capturedAt,(e.caseIds||[]).join("; "),e.sha256||e.reason||"",image?"Embedded below / alongside":"Unavailable"]);
   if(image){
     files["xl/media/evidence"+idx+".jpg"]=image;imageRels.push(["rId"+idx,"image","../media/evidence"+idx+".jpg"]);
     const size=jpegSize(image),scale=Math.min(880/Math.max(size.width,1),620/Math.max(size.height,1),1),w=Math.round(size.width*scale),h=Math.round(size.height*scale);
     heights[row]=Math.min(409,Math.max(55,Math.ceil(h*0.75)+8));
     // Reserve extra worksheet rows for exceptionally tall images.
     if(h*0.75>390){evidenceRows.push(["","","","","","",""]);heights[row+1]=Math.ceil(h*0.75-390)+15;}
     anchors.push('<xdr:oneCellAnchor><xdr:from><xdr:col>6</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+(row-1)+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="'+w*9525+'" cy="'+h*9525+'"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="'+idx+'" name="'+xml(e.id)+'"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId'+idx+'"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+w*9525+'" cy="'+h*9525+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>');
   }
 }
 const specs=[["Summary",summary,[28,85]],["Test cases",rows,[18,38,70,60,70,18,28,22,25,35]],["Diagnostics",diagnostics,[23,80,60]],["Field inventory",fields,[28,38,15,18,22,20]],["Evidence",evidenceRows,[16,36,18,28,30,65,125]]];
 for(let i=0;i<specs.length;i++)files["xl/worksheets/sheet"+(i+1)+".xml"]=sheet(specs[i][1],specs[i][2],i===4?{drawing:anchors.length>0,rowHeights:heights}:{});
 if(anchors.length){files["xl/worksheets/_rels/sheet5.xml.rels"]=relationships([["rId1","drawing","../drawings/drawing1.xml"]]);files["xl/drawings/_rels/drawing1.xml.rels"]=relationships(imageRels);files["xl/drawings/drawing1.xml"]=decl+'<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="'+rel+'">'+anchors.join("")+'</xdr:wsDr>';}
 files["_rels/.rels"]=relationships([["rId1","officeDocument","xl/workbook.xml"]]);
 files["xl/workbook.xml"]=decl+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+specs.map(([name],i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>';
 files["xl/_rels/workbook.xml.rels"]=relationships([...specs.map((_,i)=>["rId"+(i+1),"worksheet","worksheets/sheet"+(i+1)+".xml"]),["rId6","styles","styles.xml"]]);
 files["xl/styles.xml"]=decl+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF16324F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 files["[Content_Types].xml"]=decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+specs.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+(anchors.length?'<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>':'')+'</Types>';
 return zip(files);
}
