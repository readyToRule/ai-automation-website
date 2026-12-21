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
    browser=await chromium.launch({channel:process.env.QA_BROWSER_CHANNEL||"chrome",headless:true,timeout:15000});
    const context=await browser.newContext({serviceWorkers:"block",acceptDownloads:false});
    const page=await context.newPage();
    const errors=[],network=[],blocked=[],transport=[];
    const safePath=value=>{try{return new URL(value).origin+new URL(value).pathname.replace(/[0-9a-f]{8,}/gi,"[redacted]").slice(0,200);}catch{return "unknown";}};
    const clean=value=>String(value).replace(/https?:\/\/[^\s]+/g,"[URL]").replace(/[A-Za-z0-9_-]{16,}/g,"[redacted]").slice(0,240);
    page.on("pageerror",()=>{if(errors.length<50)errors.push({kind:"exception",message:"Uncaught browser exception"});});
    page.on("console",m=>{if(m.type()==="error"&&errors.length<50)errors.push({kind:"console",message:clean(m.text()),source:safePath(m.location().url),line:m.location().lineNumber});});
    page.on("response",r=>{if(r.status()>=400&&network.length<50)network.push({status:r.status(),path:safePath(r.url())});});
    page.on("requestfailed",q=>{if(transport.length<50)transport.push({path:safePath(q.url()),reason:clean(q.failure()?.errorText)});});
    await context.route("**/*",r=>{const q=r.request();if(new URL(q.url()).origin===url.origin&&["GET","HEAD"].includes(q.method()))return r.continue();if(blocked.length<50)blocked.push({path:safePath(q.url()),method:q.method(),reason:"Read-only same-origin policy"});return r.abort();});
    const started=Date.now(),cases=[];
    let response;
    try{response=await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:30000});cases.push({id:"WEB-001",title:"Page availability",status:response&&response.ok()?"passed":"failed",actual:"HTTP "+(response?.status()||"unknown")});}
    catch(e){cases.push({id:"WEB-001",title:"Page availability",status:"failed",actual:"Navigation failed or timed out"});}
    const selector='input:not([type=hidden]),select,textarea,button,a[href],[role=button]';
    let ready=false;
    if(response?.ok()){
      try{await page.locator(selector).filter({visible:true}).first().waitFor({state:"visible",timeout:25000});ready=true;await page.waitForTimeout(1500);}catch{}
    }
    const title=await page.title().catch(()=>"");
    cases.push({id:"WEB-002",title:"Document title",expected:"Non-empty document title",status:title.trim()?"passed":"failed",actual:title.slice(0,200)});
    const fields=await page.locator(selector).evaluateAll(nodes=>nodes.filter(n=>{const s=getComputedStyle(n);return n.getClientRects().length&&s.visibility==="visible"&&s.display!=="none";}).slice(0,100).map(n=>({tag:n.tagName,type:n.getAttribute("type"),label:(n.getAttribute("aria-label")||n.labels?.[0]?.textContent||n.getAttribute("placeholder")||"").trim().slice(0,100),required:n.hasAttribute("required")||n.getAttribute("aria-required")==="true",disabled:n.matches(":disabled")||n.getAttribute("aria-disabled")==="true",maxLength:n.getAttribute("maxlength")}))).catch(()=>[]);
    cases[0].expected="Successful HTTP response";
    cases.push({id:"UI-001",title:"Visible interactive controls",expected:"At least one visible interactive control for this smoke check",status:ready&&fields.length?"passed":"inconclusive",actual:fields.length+" visible controls; "+(ready?"readiness signal observed":"readiness not established")});
    cases.push({id:"ERR-001",title:"Browser console diagnostics",expected:"No observed console errors",status:errors.length?"inconclusive":ready?"passed":"blocked",actual:errors.length+" errors observed; investigate alongside policy restrictions"});
    cases.push({id:"API-001",title:"HTTP response diagnostics",expected:"No observed HTTP 4xx/5xx responses",status:network.length?"inconclusive":ready&&!blocked.length&&!transport.length?"passed":"blocked",actual:network.length+" HTTP errors; "+blocked.length+" policy-blocked requests (capped at 50)"});
    for(const [id,title] of [["FUNC-001","Business functionality"],["FIELD-001","Field validation"],["NAV-001","Navigation and broken links"]])cases.push({id,title,expected:"Approved scenario with explicit expected outcome",status:"not_tested",actual:"No approved executable scenario configured"});
    const screenshot=await page.screenshot({type:"jpeg",quality:55,timeout:5000}).then(b=>b.length<2000000?b.toString("base64"):null).catch(()=>null);
    send(200,{version:2,verdict:"Limited smoke assessment — not a release sign-off",cases,fields,errors,network,blocked,transport,screenshot,duration:Math.round((Date.now()-started)/1000)});
  }catch(e){send(422,{error:"Private execution failed. Check Chromium installation, target access and configuration."});}
  finally{if(browser)await browser.close().catch(()=>{});busy=false;}
}).listen(8765,"127.0.0.1");
