// Run only on an organization-authorized QA workstation.
const http=require("node:http");
const crypto=require("node:crypto");
const {chromium}=require("@playwright/test");
const ORIGIN="https://ai-automation-website-puce.vercel.app";
const fs=require("node:fs");
const path=require("node:path");
const {spawnSync}=require("node:child_process");
const credentialFile=path.join(process.env.LOCALAPPDATA||require("node:os").homedir(),"AutoMindQA","test-account.dpapi");
function powershell(script,interactive=false){
  if(process.platform!=="win32")throw Error("Persistent credential setup is currently supported on Windows only.");
  const result=spawnSync("powershell.exe",["-NoProfile","-NonInteractive", "-EncodedCommand",Buffer.from(script,"utf16le").toString("base64")],{
    env:{...process.env,QA_LOCAL_CREDENTIAL_FILE:credentialFile},encoding:"utf8",stdio:interactive?"inherit":["ignore","pipe","pipe"],windowsHide:!interactive,timeout:interactive?300000:15000
  });
  if(result.error||result.status!==0)throw Error("Windows credential operation failed.");
  return result.stdout;
}
const dpapiHeader="Add-Type -AssemblyName System.Security; $ErrorActionPreference='Stop'; $file=$env:QA_LOCAL_CREDENTIAL_FILE; ";
if(process.argv.includes("--setup-account")){
  try{
    // Prompt on the workstation, never via command-line arguments or the cloud.
    const setup=dpapiHeader+[
      '$origin=Read-Host "Authorized application HTTPS origin (no trailing slash)"',
      '$uri=[Uri]$origin; if($uri.Scheme -ne "https" -or $uri.GetLeftPart([UriPartial]::Authority) -cne $origin -or $uri.UserInfo){throw "Invalid origin"}',
      '$corporate=Read-Host "Test Corporate ID (blank if not required)"',
      '$user=Read-Host "Test User ID"',
      '$secure=Read-Host "Test Password" -AsSecureString',
      '$ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)',
      'try { $password=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr); if(!$user -or !$password){throw "User and password required"}; $json=@{origin=$origin;corporate=$corporate;user=$user;password=$password}|ConvertTo-Json -Compress; $bytes=[Text.Encoding]::UTF8.GetBytes($json); $cipher=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))|Out-Null; [IO.File]::WriteAllBytes($file,$cipher); Write-Host "Test account saved for this Windows user." } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }'
    ].join("\n");
    // Read-Host requires an interactive PowerShell process.
    const result=spawnSync("powershell.exe",["-NoProfile","-EncodedCommand",Buffer.from(setup,"utf16le").toString("base64")],{env:{...process.env,QA_LOCAL_CREDENTIAL_FILE:credentialFile},stdio:"inherit",timeout:300000});
    if(result.error||result.status!==0)throw Error("Credential setup failed");
    process.exit(0);
  }catch{console.error("Test account setup failed. Use an approved Windows workstation.");process.exit(1);}
}
if(process.argv.includes("--clear-account")){
  try{fs.rmSync(credentialFile,{force:true});console.log("Saved test account removed.");process.exit(0);}catch{console.error("Unable to remove saved account.");process.exit(1);}
}
function loadAccount(){
  if(!fs.existsSync(credentialFile))return null;
  const output=powershell(dpapiHeader+'$cipher=[IO.File]::ReadAllBytes($file); $bytes=[Security.Cryptography.ProtectedData]::Unprotect($cipher,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::OutputEncoding=[Text.Encoding]::UTF8; [Console]::Write([Text.Encoding]::UTF8.GetString($bytes))');
  return JSON.parse(output.replace(/^\uFEFF/,""));
}

const token=crypto.randomBytes(24).toString("hex");
let busy=false;
const WAIT={navigation:180000,readiness:180000,control:30000,authentication:240000,dashboard:60000,logout:180000,evidence:15000,run:900000};
const savedAccount=loadAccount();
const localOrigin=process.env.QA_AUTHORIZED_ORIGIN||savedAccount?.origin||"";
const approvedDependencies=new Set((process.env.QA_DEPENDENCY_ORIGINS||"").split(",").map(s=>s.trim()).filter(Boolean));
const approvedPostDependencies=new Set((process.env.QA_DEPENDENCY_POST_ORIGINS||"").split(",").map(s=>s.trim()).filter(Boolean));
function originOnly(value){const u=new URL(value);if(u.protocol!=="https:"||u.origin!==value)throw Error("Expected exact HTTPS origin");return u.origin;}
if(localOrigin)originOnly(localOrigin);
for(const origin of approvedDependencies)originOnly(origin);
for(const origin of approvedPostDependencies){originOnly(origin);if(!approvedDependencies.has(origin))throw Error("POST dependency must also be an approved dependency origin");}
console.log("AutoMind private agent: pairing code "+token);
console.log("Keep this terminal open. Only approved QA environments may be tested.");
console.log(savedAccount?"Saved test account loaded for "+savedAccount.origin:"No saved test account. Run node qa/private-agent.cjs --setup-account once.");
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
  busy=true;let browser,deadline,runExpired=false;
  try{
    let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>8192)throw Error("Request too large");}
    const data=JSON.parse(raw),url=new URL(data.url);
    if(data.authorized!==true||url.protocol!=="https:"||url.username||url.password||url.search||url.hash)throw Error("Approved HTTPS target required");
    const automatic=data.mode==="automated";
    const authMode=data.mode==="login"||automatic;
    if(authMode&&(!localOrigin||url.origin!==localOrigin))throw Error("Local administrator must approve this exact origin");
    const marker=typeof data.successText==="string"?data.successText.trim():"";
    const loginText=typeof data.loginText==="string"?data.loginText.trim():"";
    if(authMode&&(!marker||marker.length>100||!loginText||loginText.length>100||marker.toLowerCase()===loginText.toLowerCase()))throw Error("Configure distinct login and dashboard markers");
    const headless=process.env.QA_SHOW_BROWSER==="yes"?false:automatic||!authMode;
    browser=await chromium.launch({channel:process.env.QA_BROWSER_CHANNEL||"chrome",headless,timeout:60000,...(!headless?{args:["--start-maximized"]}:{})});
    deadline=setTimeout(()=>{runExpired=true;console.warn("QA execution reached its overall time limit.");void browser.close().catch(()=>{});},WAIT.run);
    const context=await browser.newContext({serviceWorkers:"block",acceptDownloads:false,...(headless?{viewport:{width:1366,height:768},deviceScaleFactor:1}:{viewport:null})});
    const page=await context.newPage();
    page.setDefaultTimeout(WAIT.control);
    page.setDefaultNavigationTimeout(WAIT.navigation);
    // Use native window dimensions in headed mode; never modify application zoom or CSS.
    // Local test credentials only; screenshot evidence requires explicit synthetic-data consent.
    if(authMode){
      const started=Date.now(),cases=[],errors=[],network=[],blocked=[],transport=[],evidence=[];
      const runId=crypto.randomUUID();
      const evidenceAllowed=data.captureEvidence===true && process.env.QA_ALLOW_SYNTHETIC_EVIDENCE==="yes";
      async function capture(stage,ids){
        const item={id:"EV-"+String(evidence.length+1).padStart(3,"0"),stage,caseIds:ids,capturedAt:new Date().toISOString(),elapsedMs:Date.now()-started};
        try{
          if(!evidenceAllowed)throw Error("Evidence not authorized");
          if(new URL(page.url()).origin!==url.origin)throw Error("Unexpected origin");
          // Mask all input values and common sensitive widgets. Only use synthetic test accounts.
          const image=await page.screenshot({type:"jpeg",quality:80,fullPage:true,timeout:WAIT.evidence,animations:"disabled",mask:[page.locator("input,textarea,[contenteditable],iframe,[data-sensitive],[data-private]")],maskColor:"#111827"});
          if(image.length>1500000)throw Error("Evidence too large");
          item.image=image.toString("base64");item.sha256=crypto.createHash("sha256").update(image).digest("hex");item.status="captured";
        }catch{item.status="unavailable";item.reason=evidenceAllowed?"Screenshot failed or exceeded size limit":"Synthetic evidence permission not enabled";}
        evidence.push(item);return item.id;
      }
      let lastStep=started;
      const add=(id,title,expected,status,actual)=>{const now=Date.now();cases.push({id,title,expected,status,actual,completedAt:new Date(now).toISOString(),durationMs:now-lastStep});lastStep=now;};
      const requestLabel=q=>{try{return new URL(q.url()).origin;}catch{return "unknown";}};
      await context.route("**/*",route=>{
        const q=route.request();let dest;try{dest=new URL(q.url());}catch{return route.abort();}
        const same=dest.origin===url.origin;
        const permitted=same&&["GET","HEAD","POST","OPTIONS"].includes(q.method())||
          !q.isNavigationRequest()&&approvedDependencies.has(dest.origin)&&(["GET","HEAD","OPTIONS"].includes(q.method())||q.method()==="POST"&&approvedPostDependencies.has(dest.origin));
        if(permitted)return route.continue();
        if(blocked.length<50)blocked.push({path:dest.origin,method:q.method(),reason:"Outside locally authorized login scope"});
        return route.abort();
      });
      await context.routeWebSocket("**/*",ws=>ws.close());
      page.on("pageerror",()=>{if(errors.length<50)errors.push({kind:"exception",message:"Uncaught browser exception"});});
      page.on("console",m=>{if(m.type()==="error"&&errors.length<50)errors.push({kind:"console",message:"Browser console error (content omitted for privacy)"});});
      page.on("response",r=>{if(r.status()>=400&&network.length<50)network.push({status:r.status(),path:requestLabel(r)});});
      page.on("requestfailed",q=>{if(transport.length<50)transport.push({path:requestLabel(q),reason:q.failure()?.errorText||"Request failed"});});
      let available=false,loginReady=false,authenticated=false,loggedOut=false,dashboardReady=false;
      const profile=automatic?data.profile:null;
      const validText=v=>typeof v==="string"&&v.trim().length>0&&v.length<=120;
      if(automatic&&(!profile||!Array.isArray(profile.fields)||profile.fields.length<1||profile.fields.length>4||profile.fields.some(f=>!f||!validText(f.placeholder)||!["corporate","user","password"].includes(f.secret))||new Set(profile.fields.map(f=>f.placeholder)).size!==profile.fields.length||profile.fields.filter(f=>f.secret==="password").length!==1||!validText(profile.submit)||!validText(profile.logout)||!Array.isArray(profile.checks)||profile.checks.length>20||profile.checks.some(v=>!validText(v))))throw Error("Invalid automated login profile");
      const journeys=automatic?(profile.journeys||[]):[];
      if(!Array.isArray(journeys)||journeys.length>8||journeys.some(j=>!j||!validText(j.control)||(j.expected!==""&&!validText(j.expected))||!validText(j.back)||j.expected===marker||j.control===profile.logout||j.back===profile.logout))throw Error("Invalid navigation configuration");
      // Explicit read-only navigation controls, never arbitrary action scripts.
      const locallyAllowed=new Set((process.env.QA_NAVIGATION_LABELS||"Transaction Accounts,Savings Accounts,Loan/Lines/Cards,Settings,Mail Box,Dashboard,Filter,Cancel,Transact,Save").split(",").map(s=>s.trim()).filter(Boolean));
      const discoveredFields=[];
      const visitedScreens=[];
      const pendingRequests=new Set();let lastActivity=Date.now();
      page.on("request",q=>{if(["xhr","fetch","document"].includes(q.resourceType())){pendingRequests.add(q);lastActivity=Date.now();}});
      const settled=q=>{if(pendingRequests.delete(q))lastActivity=Date.now();};
      page.on("requestfinished",settled);page.on("requestfailed",settled);
      const secrets=savedAccount?.origin===url.origin?savedAccount:{corporate:process.env.QA_TEST_CORPORATE_ID,user:process.env.QA_TEST_USER_ID,password:process.env.QA_TEST_PASSWORD};
      if(automatic&&profile.fields.some(f=>!secrets[f.secret])){send(422,{error:"Local test credentials are missing. Configure the approved test account on the agent."});return;}
      const exactVisible=text=>page.getByText(text,{exact:true}).filter({visible:true});
      const buttonText=async text=>{
        const role=page.getByRole("button",{name:text,exact:true}).filter({visible:true});
        if(await role.count()===1)return role;
        if(await role.count()>1)throw Error("Multiple matching buttons");
        const link=page.getByRole("link",{name:text,exact:true}).filter({visible:true});
        if(await link.count()===1)return link;
        return page.getByText(text,{exact:true}).filter({visible:true});
      };
      const assertOrigin=()=>{if(new URL(page.url()).origin!==url.origin)throw Error("Unexpected page origin");};
      const unique=async locator=>{await locator.first().waitFor({state:"visible",timeout:WAIT.control});if(await locator.count()!==1)throw Error("Ambiguous control");return locator;};
      // A visible heading may be behind a loading overlay. Check actual pointer
      // hit-testing and require two seconds of continuous readiness.
      async function waitScreenReady(heading,actionText){
        const end=Date.now()+WAIT.readiness;
        let stableSince=0;
        while(Date.now()<end&&!runExpired&&!page.isClosed()){
          let ready=false;
          try{
            assertOrigin();
            const headingLocator=exactVisible(heading).first();
            const action=await buttonText(actionText);
            if(await headingLocator.isVisible()&&await action.count()===1){
              const unobstructed=await headingLocator.evaluate(el=>{
                const r=el.getBoundingClientRect();
                if(!r.width||!r.height)return false;
                const x=r.left+r.width/2,y=r.top+r.height/2;
                const top=document.elementFromPoint(x,y);
                return !!top&&(top===el||el.contains(top));
              },undefined,{timeout:2000});
              if(unobstructed){await action.click({trial:true,timeout:2000});ready=pendingRequests.size===0&&Date.now()-lastActivity>=1000;}
            }
          }catch{}
          if(ready){if(!stableSince)stableSince=Date.now();if(Date.now()-stableSince>=2000)return true;}
          else stableSince=0;
          await new Promise(resolve=>setTimeout(resolve,500));
        }
        return false;
      }
      try{const response=await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:WAIT.navigation});available=Boolean(response?.ok());add("WEB-001","Application availability","Successful HTTP response",available?"passed":"failed","HTTP "+(response?.status()||"unknown"));}
      catch(e){const code=String(e.message||"").match(/net::ERR_[A-Z_]+/)?.[0];add("WEB-001","Application availability","Successful HTTP response","inconclusive",runExpired?"Overall execution time limit reached":e.name==="TimeoutError"?"Navigation did not complete within "+WAIT.navigation/1000+" seconds":code||"Browser navigation failed");}
      if(available&&!runExpired){
        try{await page.getByText(loginText,{exact:true}).filter({visible:true}).first().waitFor({state:"visible",timeout:WAIT.readiness});
          await page.locator('input[type=password]').filter({visible:true}).first().waitFor({state:"visible",timeout:WAIT.control});
          await page.locator('input[type=password]').filter({visible:true}).first().click({trial:true,timeout:WAIT.control});loginReady=true;}catch{}
      }
      add("LOGIN-001","Login readiness","Login marker and actionable password field",loginReady?"passed":"blocked",loginReady?"Login screen ready":"Login screen not ready; check blocked requests");
      await capture(loginReady?"Login screen before credential entry":"Login readiness unsuccessful — diagnostic",["WEB-001","LOGIN-001",...(automatic?[...profile.fields.map((_,i)=>"FIELD-"+String(i+101)),"FIELD-MASK"]:[])]);
      // Inspect actual native constraints on blank login inputs, without submitting
      // invalid credentials or triggering another authentication attempt.
      if(automatic){
        for(const [i,f] of profile.fields.entries()){
          const id="FIELD-"+String(i+101);
          let status="blocked",actual="Login screen unavailable";
          if(loginReady&&!runExpired){
            try{
              const locator=await unique(page.getByPlaceholder(f.placeholder,{exact:true}).filter({visible:true}));
              const state=await locator.evaluate(el=>({required:el.required===true,ariaRequired:el.getAttribute("aria-required")==="true",blank:el.value==="",missing:el.validity?.valueMissing===true,type:el.type,maxLength:el.maxLength}));
              if(!state.blank){status="inconclusive";actual="Field was not blank; blank-value validation not assessed";}
              else if(!state.required){status="not_tested";actual="No native required constraint; custom application validation requires a dedicated scenario";}
              else {status=state.missing?"passed":"failed";actual=state.missing?"Blank input correctly has native valueMissing state":"Required blank input did not expose native valueMissing";}
              discoveredFields.push({screen:"Login",label:f.secret,tag:"INPUT",type:state.type,required:state.required||state.ariaRequired,maxLength:state.maxLength>=0?state.maxLength:null});
            }catch{status="inconclusive";actual="Input could not be uniquely inspected";}
          }
          add(id,"Native mandatory constraint: "+f.secret,"Blank required HTML input reports valueMissing",status,actual);
          cases[cases.length-1].steps="Inspect blank input and native validity state; do not submit";
        }
        let masked=false,observed=false;
        if(loginReady&&!runExpired){try{const f=profile.fields.find(f=>f.secret==="password");const locator=await unique(page.getByPlaceholder(f.placeholder,{exact:true}).filter({visible:true}));masked=(await locator.getAttribute("type"))==="password";observed=true;}catch{}}
        add("FIELD-MASK","Password masking","Password input has type=password before entry",observed?(masked?"passed":"failed"):"blocked",observed?(masked?"Password input is masked":"Password input is not masked"):"Password control not inspected");
        cases[cases.length-1].steps="Inspect configured password input type without entering secrets";
      }
      let loginStage="Login readiness",loginFailure="", submitted=false,authenticationRejected=false;
      const actionLog=[];
      const record=(step,status)=>actionLog.push({step,status,at:new Date().toISOString()});
      if(loginReady){
        console.log(automatic?"Executing saved test login.":"Complete one authorized test login in Chrome.");
        try{
          const success=page.getByText(marker,{exact:true}).filter({visible:true}).first();
          if(!await success.isVisible()){
            if(automatic){
              loginStage="Locate and fill configured login fields";
              assertOrigin();
              for(const f of profile.fields){
                loginStage="Locate "+f.secret+" field";
                const byPlaceholder=page.getByPlaceholder(f.placeholder,{exact:true}).filter({visible:true});
                const field=await unique(byPlaceholder);
                record(loginStage,"passed");
                const type=await field.getAttribute("type");
                if((f.secret==="password")!==(type==="password"))throw Error("Unexpected field type");
                assertOrigin();
                loginStage="Fill "+f.secret+" field";
                await field.click({timeout:WAIT.control});
                await field.fill("",{timeout:WAIT.control});
                await field.pressSequentially(secrets[f.secret],{delay:90,timeout:WAIT.control});
                await field.press("Tab",{timeout:WAIT.control});
                if(await field.inputValue()!==secrets[f.secret])throw Error("Field value not retained after blur");
                record(loginStage,"passed");
              }
              assertOrigin();
              loginStage="Click configured sign-in control";
              await (await unique(await buttonText(profile.submit))).click({timeout:WAIT.control});
              submitted=true;record(loginStage,"passed");
              loginStage="Wait for authenticated dashboard marker";
            }
            const rejection=page.getByText("Authentication failed",{exact:true}).filter({visible:true}).first();
            const outcome=await Promise.race([
              success.waitFor({state:"visible",timeout:WAIT.authentication}).then(()=>"dashboard"),
              rejection.waitFor({state:"visible",timeout:WAIT.authentication}).then(()=>"rejected")
            ]);
            if(outcome==="rejected"){
              authenticationRejected=true;
              loginFailure="Application displayed Authentication failed";
              throw Error("Authentication rejected");
            }
            await page.locator('input[type=password]').filter({visible:true}).first().waitFor({state:"hidden",timeout:WAIT.control});
            authenticated=new URL(page.url()).origin===url.origin;
          }
        }catch(e){if(!authenticationRejected)loginFailure=e.name==="TimeoutError"?"Timed out waiting for configured control or screen":"Control could not be safely operated";record(loginStage,"failed");}
      }
      add("LOGIN-005",automatic?"Automated valid login":"Assisted valid login","Configured post-login marker visible and password field hidden",authenticated?"passed":authenticationRejected?"failed":loginReady?"inconclusive":"blocked",authenticated?"Expected post-login marker observed":"Login not verified at stage: "+loginStage+"; "+(loginFailure||"Expected screen not reached")+"; sign-in click completed: "+(submitted?"yes":"no"));
      if(automatic){
        if(authenticated){
          console.log("Authenticated. Waiting for dashboard overlay to clear and logout control to become actionable.");
          dashboardReady=await waitScreenReady(marker,profile.logout);
        }
        add("DASH-READY","Dashboard readiness","Dashboard heading unobstructed and logout control actionable for two seconds",dashboardReady?"passed":authenticated?"inconclusive":"blocked",dashboardReady?"Dashboard readiness confirmed":authenticated?"Dashboard did not become actionable within readiness limit":"Login not verified");
        if(!authenticated&&loginReady)await capture("Login verification unsuccessful",["LOGIN-005"]);
        for(const [i,text] of profile.checks.entries()){
          let found=false;
          if(dashboardReady&&!runExpired){try{assertOrigin();await exactVisible(text).first().waitFor({state:"visible",timeout:WAIT.dashboard});found=true;}catch{}}
          add("DASH-"+String(i+1).padStart(3,"0"),"Dashboard element: "+text,"Configured element visible",dashboardReady?(found?"passed":"inconclusive"):"blocked",found?"Expected element visible":dashboardReady?"Element not observed; verify role and locator":"Dashboard readiness not verified");
        }
        if(authenticated&&!runExpired){
          const readyForCapture=dashboardReady&&await waitScreenReady(marker,profile.logout);
          await capture(readyForCapture?"Authenticated dashboard — after readiness and assertions":"Dashboard not fully ready — diagnostic only",["LOGIN-005","DASH-READY",...profile.checks.map((_,i)=>"DASH-"+String(i+1).padStart(3,"0"))]);
        }
      }
      // Read-only discovery: only explicitly named, locally approved controls.
      // An unknown destination is evidence of a visit, not a functional pass.
      async function navigationControl(label){
        // Resolve explicit semantic controls before considering a custom clickable ancestor.
        for(const role of ["link","button","menuitem","tab"]){
          const matches=page.getByRole(role,{name:label,exact:true}).filter({visible:true});
          const count=await matches.count();
          if(count===1)return {locator:matches,strategy:role};
          if(count>1)throw Error("Ambiguous semantic navigation control");
        }
        const labels=exactVisible(label);
        if(await labels.count()!==1)throw Error("Navigation label missing or ambiguous");
        const ancestor=labels.locator('xpath=ancestor-or-self::*[self::a or self::button or @role="button" or @role="link" or @role="menuitem" or @role="tab" or @onclick][1]');
        if(await ancestor.count()===1){
          const safe=await ancestor.evaluate(el=>{const text=(el.innerText||"").trim();return text.length<=180&&!/\b(pay|submit|delete|confirm|transfer|send|approve)\b/i.test(text)&&!el.querySelector("input,textarea,select,button,a");});
          if(safe)return {locator:ancestor,strategy:"interactive ancestor"};
        }
        throw Error("Text label has no unambiguous interactive control");
      }
      async function screenSignature(){
        return page.evaluate(()=>{
          const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility==="visible"&&s.display!=="none";};
          const headings=[...document.querySelectorAll("h1,h2,h3,[role=heading]")].filter(visible).map(e=>e.textContent.trim()).slice(0,40);
          const controls=[...document.querySelectorAll("button,a,[role=button],input:not([type=hidden]),select,textarea")].filter(visible).map(e=>[e.tagName,e.getAttribute("aria-label")||e.getAttribute("placeholder")||e.textContent.trim().slice(0,80)]).slice(0,100);
          return JSON.stringify({headings,controls,path:location.pathname,hash:location.hash});
        });
      }
      async function observeDestination(before,j){
        let changedEver=false;
        const end=Date.now()+WAIT.readiness;let stableSince=0,last="";
        while(Date.now()<end&&!runExpired&&!page.isClosed()){
          try{
            assertOrigin();
            const current=await screenSignature();
            const changed=current!==before;changedEver=changedEver||changed;
            const expectedOk=!j.expected||await exactVisible(j.expected).first().isVisible();
            const back=await buttonText(j.back);
            if(changed&&expectedOk&&await back.count()===1&&Date.now()-lastActivity>=1000){
              await back.click({trial:true,timeout:2000});
              if(current!==last){last=current;stableSince=Date.now();}
              else if(Date.now()-stableSince>=2000)return {ready:true,changed:true};
            }else{stableSince=0;last="";}
          }catch{stableSince=0;last="";}
          await new Promise(resolve=>setTimeout(resolve,500));
        }
        return {ready:false,changed:changedEver};
      }
      if(automatic&&journeys.length){
        let atDashboard=dashboardReady;
        for(const [i,j] of journeys.entries()){
          const id="NAV-"+String(i+101);
          let status="blocked",actual="Dashboard not ready or previous return failed",clicked=false,ready=false,changed=false;
          if(atDashboard&&!runExpired){
            try{
              assertOrigin();
              if(!locallyAllowed.has(j.control)||!locallyAllowed.has(j.back))throw Error("Navigation control not locally approved");
              if(j.expected&&await exactVisible(j.expected).first().isVisible())throw Error("Destination marker already visible on dashboard");
              const resolved=await navigationControl(j.control);
              const control=await unique(resolved.locator);
              record("Resolve navigation "+j.control+" via "+resolved.strategy,"passed");
              await control.click({trial:true,timeout:WAIT.control});
              const before=await screenSignature();
              console.log("Visiting approved module: "+j.control);
              atDashboard=false;
              await control.click({timeout:WAIT.control});clicked=true;record("Click navigation "+j.control,"passed");
              const observation=await observeDestination(before,j);ready=observation.ready;changed=observation.changed;
              status=ready&&j.expected?"passed":"inconclusive";
              actual=ready?(j.expected?"Configured destination verified":"Changed screen observed; destination requirement not configured"):changed?"Screen changed but readiness or destination assertion not established":"Click completed but no screen change observed";
              if(ready){
                const fields=await page.locator("input:not([type=hidden]),select,textarea").evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility==="visible").slice(0,40).map(n=>({tag:n.tagName,type:n.getAttribute("type"),label:(n.getAttribute("aria-label")||n.labels?.[0]?.textContent||n.getAttribute("placeholder")||"").trim().slice(0,100),required:n.hasAttribute("required")||n.getAttribute("aria-required")==="true",maxLength:n.getAttribute("maxlength")}))).catch(()=>[]);
                discoveredFields.push(...fields.map(f=>({...f,screen:j.control})));
              }
            }catch(e){status="inconclusive";actual=clicked?"Navigation clicked but destination not verified":"Navigation unavailable: "+(["Navigation control not locally approved","Destination marker already visible on dashboard","Ambiguous semantic navigation control","Navigation label missing or ambiguous","Text label has no unambiguous interactive control"].includes(e.message)?e.message:"Control missing, ambiguous or not actionable");}
          }
          add(id,"Navigate to "+j.control,j.expected?"Destination: "+j.expected:"Observe distinct screen after approved navigation",status,actual);
          cases[cases.length-1].steps="Locate approved control; click once; observe destination change and stable return control";
          if(clicked&&!runExpired){
            const evidenceId=await capture(j.control+(ready?" — observed screen":" — diagnostic"),[id]);
            visitedScreens.push({module:j.control,clicked,changed,ready,verified:ready&&Boolean(j.expected),evidenceId});
            let returned=false;
            try{
              assertOrigin();
              // A no-op navigation may already have left us on the dashboard.
              if(!changed&&await exactVisible(marker).first().isVisible()){
                returned=await waitScreenReady(marker,profile.logout);
              }
              if(!returned){
                await (await unique((await navigationControl(j.back)).locator)).click({timeout:WAIT.control});
                returned=await waitScreenReady(marker,profile.logout);
              }
              if(returned&&j.expected&&await exactVisible(j.expected).first().isVisible())returned=false;
            }catch{}
            atDashboard=returned;
            add(id+"-BACK","Return from "+j.control,"Dashboard ready again",returned?"passed":"inconclusive",returned?(!changed?"Dashboard confirmed after no-op click":"Dashboard readiness confirmed"):"Return not verified; remaining navigation blocked");
            cases[cases.length-1].steps="Click approved return control; verify dashboard readiness";
            await capture(returned?"Dashboard after "+j.control:"Return from "+j.control+" — diagnostic",[id+"-BACK"]);
          }else{
            add(id+"-BACK","Return from "+j.control,"Dashboard ready again","blocked","Destination was not visited");
          }
        }
      }else if(automatic)add("NAV-001","Module navigation","Configured approved journeys","not_tested","No navigation journeys configured");
      if(authenticated&&!runExpired){
        console.log(automatic?"Executing logout.":"Use the application logout action now.");
        try{
          if(automatic){assertOrigin();await (await unique(await buttonText(profile.logout))).click({timeout:WAIT.control});}
          await page.getByText(marker,{exact:true}).filter({visible:true}).first().waitFor({state:"hidden",timeout:WAIT.logout});
          await page.getByText(loginText,{exact:true}).filter({visible:true}).first().waitFor({state:"visible",timeout:WAIT.control});
          await page.locator('input[type=password]').filter({visible:true}).first().waitFor({state:"visible",timeout:WAIT.control});
          await page.locator('input[type=password]').filter({visible:true}).first().click({trial:true,timeout:WAIT.readiness});
          loggedOut=new URL(page.url()).origin===url.origin;}catch{}
      }
      add("SESSION-001",automatic?"Automated logout":"Assisted logout","Return to login screen after dashboard disappears",loggedOut?"passed":authenticated?"inconclusive":"blocked",loggedOut?"Login screen returned; server session revocation not tested":"Logout not verified");
      if(authenticated)await capture(loggedOut?"Login screen after logout":"Logout verification unsuccessful",["SESSION-001"]);
      add("ERR-001","Console diagnostics","No observed browser errors",errors.length?"inconclusive":loginReady?"passed":"blocked",errors.length+" console errors");
      add("API-001","HTTP diagnostics","No unexpected HTTP errors",network.length||blocked.length||transport.length?"inconclusive":loginReady?"passed":"blocked",network.length+" HTTP errors; "+blocked.length+" policy restrictions");
      for(const [id,title] of [["FIELD-001","Custom mandatory, format and boundary validation"],["FUNC-001","Banking business functions"]])add(id,title,"Approved executable scenario","not_tested","Not executed in login sanity mode");
      const stepDescriptions={"WEB-001":"Open configured application URL; inspect document response","LOGIN-001":"Wait for login heading and trial-click password field","LOGIN-005":automatic?"Locate mapped fields; type saved test account using keyboard events; move focus out of each field; click sign in; check dashboard or explicit authentication rejection":"Observe operator login and verify dashboard marker","SESSION-001":automatic?"Click configured logout control; verify login heading and password field return":"Observe operator logout; verify login screen returns","ERR-001":"Observe console error events throughout execution","API-001":"Observe HTTP responses, blocked requests and transport failures"};
      for(const item of cases){item.steps=item.steps||stepDescriptions[item.id]||(item.id.startsWith("DASH-")?"Check exact configured dashboard text is visible":"No executable scenario configured");item.evidenceIds=evidence.filter(e=>e.caseIds.includes(item.id)).map(e=>e.id);if(["blocked","not_tested"].includes(item.status))item.executed=false;else item.executed=true;}
      send(200,{version:14,visitedScreens,runExpired,waitLimits:WAIT,actionLog,runId,startedAt:new Date(started).toISOString(),finishedAt:new Date().toISOString(),evidence,verdict:automatic?"Automated login/dashboard/navigation/logout sanity — not a release sign-off":"Assisted login/logout sanity — not a release sign-off",cases,fields:discoveredFields,errors,network,blocked,transport,screenshot:null,duration:Math.round((Date.now()-started)/1000)});
      return;
    }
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
    try{response=await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:WAIT.navigation});cases.push({id:"WEB-001",title:"Page availability",status:response&&response.ok()?"passed":"failed",actual:"HTTP "+(response?.status()||"unknown")});}
    catch(e){cases.push({id:"WEB-001",title:"Page availability",status:"failed",actual:"Navigation failed or timed out"});}
    const selector='input:not([type=hidden]),select,textarea,button,a[href],[role=button]';
    let ready=false;
    if(response?.ok()){
      try{await page.locator(selector).filter({visible:true}).first().waitFor({state:"visible",timeout:WAIT.readiness});ready=true;await page.waitForTimeout(1500);}catch{}
    }
    const title=await page.title().catch(()=>"");
    cases.push({id:"WEB-002",title:"Document title",expected:"Non-empty document title",status:title.trim()?"passed":"failed",actual:title.slice(0,200)});
    const fields=await page.locator(selector).evaluateAll(nodes=>nodes.filter(n=>{const s=getComputedStyle(n);return n.getClientRects().length&&s.visibility==="visible"&&s.display!=="none";}).slice(0,100).map(n=>({tag:n.tagName,type:n.getAttribute("type"),label:(n.getAttribute("aria-label")||n.labels?.[0]?.textContent||n.getAttribute("placeholder")||"").trim().slice(0,100),required:n.hasAttribute("required")||n.getAttribute("aria-required")==="true",disabled:n.matches(":disabled")||n.getAttribute("aria-disabled")==="true",maxLength:n.getAttribute("maxlength")}))).catch(()=>[]);
    cases[0].expected="Successful HTTP response";
    cases.push({id:"UI-001",title:"Visible interactive controls",expected:"At least one visible interactive control for this smoke check",status:ready&&fields.length?"passed":"inconclusive",actual:fields.length+" visible controls; "+(ready?"readiness signal observed":"readiness not established")});
    cases.push({id:"ERR-001",title:"Browser console diagnostics",expected:"No observed console errors",status:errors.length?"inconclusive":ready?"passed":"blocked",actual:errors.length+" errors observed; investigate alongside policy restrictions"});
    cases.push({id:"API-001",title:"HTTP response diagnostics",expected:"No observed HTTP 4xx/5xx responses",status:network.length?"inconclusive":ready&&!blocked.length&&!transport.length?"passed":"blocked",actual:network.length+" HTTP errors; "+blocked.length+" policy-blocked requests (capped at 50)"});
    for(const [id,title] of [["FUNC-001","Business functionality"],["FIELD-001","Field validation"],["NAV-001","Navigation and broken links"]])cases.push({id,title,expected:"Approved scenario with explicit expected outcome",status:"not_tested",actual:"No approved executable scenario configured"});
    const screenshot=await page.screenshot({type:"jpeg",quality:55,timeout:WAIT.evidence}).then(b=>b.length<2000000?b.toString("base64"):null).catch(()=>null);
    send(200,{version:2,verdict:"Limited smoke assessment — not a release sign-off",cases,fields,errors,network,blocked,transport,screenshot,duration:Math.round((Date.now()-started)/1000)});
  }catch(e){send(422,{error:"Private execution failed. Check Chrome, the locally approved origin, and login marker configuration."});}
  finally{clearTimeout(deadline);if(browser)await browser.close().catch(()=>{});busy=false;}
}).listen(8765,"127.0.0.1");
