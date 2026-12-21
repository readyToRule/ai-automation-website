// Run only on an organization-authorized QA workstation.
const http=require("node:http");
const crypto=require("node:crypto");
const {chromium}=require("@playwright/test");
const ORIGIN="https://ai-automation-website-puce.vercel.app";
const token=crypto.randomBytes(24).toString("hex");
let busy=false;
console.log("AutoMind private agent: pairing code "+token);
console.log("Keep this terminal open. Only approved QA environments may be tested.");
http.createServer(async(req,res)=>{
  if(req.headers.origin!==ORIGIN||req.headers.host!=="127.0.0.1:8765"){res.writeHead(403).end();return;}
  res.setHeader("Access-Control-Allow-Origin",ORIGIN);
  res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","content-type, x-qa-pairing");
  res.setHeader("Access-Control-Allow-Private-Network","true");
  res.setHeader("Cache-Control","no-store");
  if(req.method==="OPTIONS"){res.writeHead(204).end();return;}
  const send=(status,data)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(data));};
  if(req.method!=="POST"||req.url!=="/run"||req.headers["x-qa-pairing"]!==token){send(403,{error:"Invalid pairing code"});return;}
  if(busy){send(409,{error:"Agent already running"});return;}
  busy=true;let browser;
  try{
    let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>8192)throw Error("Request too large");}
    const data=JSON.parse(raw),url=new URL(data.url);
    if(data.authorized!==true||url.protocol!=="https:"||url.username||url.password||url.search||url.hash)throw Error("Approved HTTPS target required");
    browser=await chromium.launch({headless:true});
    const context=await browser.newContext({serviceWorkers:"block",acceptDownloads:false});
    const page=await context.newPage();
    const errors=[],network=[];
    page.on("pageerror",()=>{if(errors.length<50)errors.push("Uncaught browser exception");});
    page.on("console",m=>{if(m.type()==="error"&&errors.length<50)errors.push("Browser console error");});
    page.on("response",r=>{if(r.status()>=400&&network.length<50)network.push({status:r.status(),path:new URL(r.url()).pathname});});
    await context.route("**/*",r=>{const q=r.request();return new URL(q.url()).origin===url.origin&&["GET","HEAD"].includes(q.method())?r.continue():r.abort();});
    const started=Date.now(),cases=[];
    let response;
    try{response=await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:30000});cases.push({id:"WEB-001",title:"Page availability",status:response&&response.ok()?"passed":"failed",actual:"HTTP "+(response?.status()||"unknown")});}
    catch(e){cases.push({id:"WEB-001",title:"Page availability",status:"failed",actual:"Navigation failed or timed out"});}
    const title=await page.title().catch(()=>"");
    cases.push({id:"WEB-002",title:"Document title",status:title.trim()?"passed":"failed",actual:title.slice(0,200)});
    const fields=await page.locator("input,select,textarea,button,a").evaluateAll(nodes=>nodes.slice(0,100).map(n=>({tag:n.tagName,type:n.getAttribute("type"),required:n.hasAttribute("required"),disabled:n.hasAttribute("disabled")}))).catch(()=>[]);
    const screenshot=await page.screenshot({type:"jpeg",quality:55,timeout:5000}).then(b=>b.length<2000000?b.toString("base64"):null).catch(()=>null);
    send(200,{cases,fields,errors,network,screenshot,duration:Math.round((Date.now()-started)/1000)});
  }catch(e){send(422,{error:"Private execution failed. Check Chromium installation, target access and configuration."});}
  finally{if(browser)await browser.close().catch(()=>{});busy=false;}
}).listen(8765,"127.0.0.1");
