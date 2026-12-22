import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { buildQaWorkbook } from "../utils/qaWorkbook";

const VALT_NAVIGATION="Transact | | Dashboard\nSave | | Dashboard\nTransaction Accounts | | Dashboard\nSavings Accounts | | Dashboard\nLoan/Lines/Cards | | Dashboard\nSettings | | Dashboard\nMail Box | | Dashboard\nFilter | | Cancel";
const API = "https://automind-backend-ijqq.onrender.com";
const initial = [{id:"AUTH-001",title:"Unauthorized dashboard access",status:"pending"},{id:"NAV-001",title:"Login navigation",status:"pending"}];
async function request(path, options={}) {
  const {data:{session}}=await supabase.auth.getSession();
  if(!session) throw new Error("Please sign in again.");
  const response=await fetch(API+path,{...options,headers:{Authorization:"Bearer "+session.access_token,...options.headers},signal:AbortSignal.timeout(30000)});
  const data=await response.json();
  if(!response.ok) throw new Error(data.error||"QA request failed.");
  return data;
}
export default function QAStudio() {
  const [projects,setProjects]=useState([]);
  const [pairing,setPairing]=useState("");
  const [privateProject,setPrivateProject]=useState("");
  const [privateConsent,setPrivateConsent]=useState(false);
  const [captureEvidence,setCaptureEvidence]=useState(false);
  const [privateMode,setPrivateMode]=useState("automated");
  const [loginText,setLoginText]=useState("Sign in to your account");
  const [successText,setSuccessText]=useState("Account Summary");
  const [corporatePlaceholder,setCorporatePlaceholder]=useState("Enter your corporate ID");
  const [userPlaceholder,setUserPlaceholder]=useState("Enter your user ID");
  const [passwordPlaceholder,setPasswordPlaceholder]=useState("Enter your password");
  const [submitText,setSubmitText]=useState("Sign in");
  const [logoutText,setLogoutText]=useState("Logout");
  const [dashboardChecks,setDashboardChecks]=useState("Notifications\nAccount Summary\nTransaction Accounts\nSavings Accounts\nLoan/Lines/Cards\nRecent Transactions\nSettings\nMail Box");
  const [navigationPlan,setNavigationPlan]=useState("");
  const authMode=privateMode==="login"||privateMode==="automated";
  const [privateBusy,setPrivateBusy]=useState(false);
  const [privateResult,setPrivateResult]=useState(null);
  const [privateError,setPrivateError]=useState("");
  const [profileSaved,setProfileSaved]=useState(false);
  const [profileNotice,setProfileNotice]=useState("");
  function currentProfile(){return {loginText,successText,corporatePlaceholder,userPlaceholder,passwordPlaceholder,submitText,logoutText,dashboardChecks,navigationPlan};}
  function selectPrivateProject(id){
    setPrivateProject(id);setPrivateConsent(false);setPrivateResult(null);setProfileNotice("");setProfileSaved(false);
    const defaults={loginText:"Sign in to your account",successText:"Account Summary",corporatePlaceholder:"Enter your corporate ID",userPlaceholder:"Enter your user ID",passwordPlaceholder:"Enter your password",submitText:"Sign in",logoutText:"Logout",dashboardChecks:"Notifications\nAccount Summary\nTransaction Accounts\nSavings Accounts\nLoan/Lines/Cards\nRecent Transactions\nSettings\nMail Box"};
    let p=defaults;
    try{const saved=JSON.parse(localStorage.getItem("automind.qa.profile."+id)||"null");if(saved&&Object.keys(defaults).every(k=>typeof saved[k]==="string")){p=saved;setProfileSaved(true);}}catch{}
    setLoginText(p.loginText);setSuccessText(p.successText);setCorporatePlaceholder(p.corporatePlaceholder);setUserPlaceholder(p.userPlaceholder);setPasswordPlaceholder(p.passwordPlaceholder);setSubmitText(p.submitText);setLogoutText(p.logoutText);setDashboardChecks(p.dashboardChecks);setNavigationPlan(typeof p.navigationPlan==="string"&&p.navigationPlan.trim()?p.navigationPlan:(projects.find(x=>x.id===id)?.url.startsWith("https://valtcloud.apzplatforms.com/")?VALT_NAVIGATION:""));
  }
  function saveProfile(){
    if(!privateProject)return;
    try{localStorage.setItem("automind.qa.profile."+privateProject,JSON.stringify(currentProfile()));setProfileSaved(true);setProfileNotice("Test configuration saved on this browser. No credentials stored here.");}catch{setProfileNotice("Unable to save configuration in this browser.");}
  }
  async function runPrivate(){
    const project=projects.find(p=>p.id===privateProject);
    if(!project||!privateConsent||!approved.includes(project.id))return;
    setPrivateBusy(true);setPrivateError("");setPrivateResult(null);
    try{
      const journeys=privateMode==="automated"?navigationPlan.split("\n").map(s=>s.trim()).filter(Boolean).map(line=>{const parts=line.split("|").map(s=>s.trim());if(parts.length!==3||!parts[0]||!parts[2]||parts.some(s=>s.length>120))throw Error("Each navigation row needs control | unique destination heading | return control.");return {control:parts[0],expected:parts[1],back:parts[2]};}):[];
      if(journeys.length>8)throw Error("Maximum eight navigation journeys per run.");
      const response=await fetch("http://127.0.0.1:8765/run",{method:"POST",headers:{"Content-Type":"application/json","X-QA-Pairing":pairing},body:JSON.stringify({url:project.url,authorized:true,mode:privateMode,loginText,successText,captureEvidence,profile:privateMode==="automated"?{fields:[...(corporatePlaceholder.trim()?[{placeholder:corporatePlaceholder.trim(),secret:"corporate"}]:[]),{placeholder:userPlaceholder.trim(),secret:"user"},{placeholder:passwordPlaceholder.trim(),secret:"password"}],submit:submitText.trim(),logout:logoutText.trim(),checks:dashboardChecks.split("\n").map(s=>s.trim()).filter(Boolean),journeys}:undefined}),signal:AbortSignal.timeout(1020000)});
      const data=await response.json();if(!response.ok)throw new Error(data.error);if(journeys.length&&data.version<12)throw Error("Update the private agent to V12 or later for navigation testing.");setPrivateResult(data);
    }catch(e){setPrivateError(e.message+" — Check the local agent and browser local-network permission.");}finally{setPrivateBusy(false);}
  }
  const [approved,setApproved]=useState([]);
  const [approvalBusy,setApprovalBusy]=useState(null);
  const [authorization,setAuthorization]=useState({});
  useEffect(()=>{let alive=true;request("/qa/projects/approvals").then(d=>{if(alive)setApproved(d.approved);}).catch(()=>{if(alive)setProjectError("Approval storage is not available yet.");});return()=>{alive=false;};},[]);
  async function approveProject(id){
    setApprovalBusy(id);setProjectError("");
    try{await request("/qa/projects/approve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({projectId:id,authorized:authorization[id]===true})});setApproved(old=>[...new Set([...old,id])]);}
    catch(e){setProjectError(e.message);}finally{setApprovalBusy(null);}
  }
  const [projectError,setProjectError]=useState("");
  const [name,setName]=useState("");
  const [website,setWebsite]=useState("");
  const [environment,setEnvironment]=useState("QA");
  const [saving,setSaving]=useState(false);
  const [evidenceBusy,setEvidenceBusy]=useState(false);
  useEffect(()=>{let alive=true;supabase.from("qa_projects").select("id,name,url,environment").order("created_at",{ascending:false}).then(({data,error})=>{if(!alive)return;if(error)setProjectError("Project storage is not available yet.");else setProjects(data||[]);});return()=>{alive=false;};},[]);
  async function addProject(e){
    e.preventDefault();setProjectError("");setSaving(true);
    try{
      const u=new URL(website.trim());
      if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash||!u.hostname.includes("."))throw new Error("Enter a public HTTPS URL without credentials or query parameters.");
      const {data,error}=await supabase.from("qa_projects").insert({name:name.trim(),url:u.href,environment}).select("id,name,url,environment").single();
      if(error)throw new Error("Unable to save project. Check project storage or duplicate URL.");
      setProjects(old=>[data,...old]);setName("");setWebsite("");
    }catch(e){setProjectError(e.message);}finally{setSaving(false);}
  }
  async function removeProject(id){
    const {error}=await supabase.from("qa_projects").delete().eq("id",id);
    if(error)setProjectError("Unable to remove project.");else setProjects(old=>old.filter(p=>p.id!==id));
  }
  const [targets,setTargets]=useState(["https://ai-automation-website-puce.vercel.app/"]);
  const [target,setTarget]=useState(targets[0]);
  const [suite,setSuite]=useState("regression");
  useEffect(()=>{let alive=true;request("/qa/targets").then(d=>{if(alive)setTargets(d.targets);}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[]);
  const [run,setRun]=useState(null);
  const [result,setResult]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [polling,setPolling]=useState(false);
  async function start(){
    setBusy(true);setError("");
    try{const next=await request("/qa/runs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({suite,target})});setResult(null);setRun(next);setPolling(true);}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  useEffect(()=>{
    if(!run||!polling)return;
    let cancelled=false,timer,attempts=0;
    async function poll(){
      try{
        const data=await request("/qa/runs/"+run.id,{headers:{"X-QA-Ticket":run.ticket,"X-QA-Suite":run.suite}});
        if(cancelled)return;
        setResult(data);setError("");
        if(data.status==="completed"){setPolling(false);return;}
      }catch(e){if(!cancelled)setError(e.message);}
      if(cancelled)return;
      if(++attempts>=90){setError("Status polling paused. Resume to check this run.");setPolling(false);return;}
      timer=setTimeout(poll,8000);
    }
    void poll();return()=>{cancelled=true;clearTimeout(timer);};
  },[run,polling]);
  const cases=result?.cases||run?.cases||(suite==="public"?[{id:"WEB-001",title:"Public page responds and renders",status:"pending"},{id:"WEB-002",title:"Document has a title",status:"pending"}]:initial);
  const passed=cases.filter(c=>c.status==="passed").length;
  const failed=cases.filter(c=>c.status==="failed").length;
  const blocked=cases.filter(c=>c.status==="blocked").length;
  const duration=result?.finishedAt&&result?.startedAt?Math.max(0,Math.round((Date.parse(result.finishedAt)-Date.parse(result.startedAt))/1000)):null;
  const active=run&&result?.status!=="completed";
  async function downloadEvidence(){
    setEvidenceBusy(true);setError("");
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session)throw new Error("Please sign in again.");
      const response=await fetch(API+"/qa/runs/"+run.id+"/evidence",{headers:{Authorization:"Bearer "+session.access_token,"X-QA-Ticket":run.ticket,"X-QA-Suite":run.suite},signal:AbortSignal.timeout(60000)});
      if(!response.ok){const data=await response.json();throw new Error(data.error||"Evidence unavailable.");}
      const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download="qa-evidence-"+result.runNumber+".zip";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setError(e.message);}finally{setEvidenceBusy(false);}
  }
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="qa-regression-"+result.runNumber+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <main className="min-h-screen bg-slate-950 text-white p-6"><div className="max-w-5xl mx-auto space-y-6">
    <Link to="/dashboard" className="text-cyan-400">← Dashboard</Link>
    <h1 className="text-4xl font-bold">QA Studio</h1>
    <p className="text-slate-400">Automated browser regression · Restricted pilot</p>
    <section className="bg-slate-900 rounded-2xl p-6 space-y-4"><h2 className="text-xl font-bold">Application projects</h2><form onSubmit={addProject} className="space-y-3"><input required maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Application name" aria-label="Application name" className="block w-full bg-slate-800 p-3 rounded-xl"/><input required type="url" maxLength={2048} value={website} onChange={e=>setWebsite(e.target.value)} placeholder="https://example.com/" aria-label="Application URL" className="block w-full bg-slate-800 p-3 rounded-xl"/><select aria-label="Environment" value={environment} onChange={e=>setEnvironment(e.target.value)} className="bg-slate-800 p-3 rounded-xl">{["QA","UAT","DEV"].map(v=><option key={v}>{v}</option>)}</select><button disabled={saving} className="ml-3 bg-cyan-400 text-slate-950 rounded-xl p-3">{saving?"Saving…":"Create project"}</button></form>{projectError&&<p role="alert" className="text-red-400">{projectError}</p>}{projects.map(p=><div key={p.id} className="border border-slate-700 rounded-xl p-3"><strong>{p.name}</strong><p className="break-all">{p.url}</p><p>{p.environment} · {targets.includes(p.url)?"Approved for public testing":approved.includes(p.id)?"Authorization recorded · isolated runner required":"Pending target approval"}</p>{!targets.includes(p.url)&&!approved.includes(p.id)&&<div className="space-y-2 my-3"><label className="flex gap-2 items-start"><input type="checkbox" checked={Boolean(authorization[p.id])} onChange={e=>setAuthorization(old=>({...old,[p.id]:e.target.checked}))}/>I confirm my organization has authorized testing of this environment.</label><button disabled={!authorization[p.id]||approvalBusy!==null} onClick={()=>approveProject(p.id)} className="bg-cyan-400 text-slate-950 rounded-lg px-3 py-2 disabled:opacity-50">{approvalBusy===p.id?"Verifying…":"Verify and record approval"}</button></div>}{targets.includes(p.url)&&<button disabled={busy||Boolean(active)} onClick={()=>{setTarget(p.url);setSuite("public");}} className="text-cyan-400 mr-4">Select project</button>}<button onClick={()=>removeProject(p.id)} className="text-red-400">Remove project</button></div>)}</section>
    <section className="bg-slate-900 rounded-2xl p-6 space-y-4">
      <h2 className="text-xl font-bold">Private application testing</h2>
      <p className="text-slate-400">Connect an organization-approved local agent. Results remain in this browser tab.</p>
      <select aria-label="Private project" value={privateProject} onChange={e=>selectPrivateProject(e.target.value)} disabled={privateBusy} className="block w-full bg-slate-800 p-3 rounded-xl"><option value="">Select authorized project</option>{projects.filter(p=>approved.includes(p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <input aria-label="Agent pairing code" type="password" autoComplete="off" value={pairing} onChange={e=>setPairing(e.target.value)} placeholder="Local agent pairing code" className="block w-full bg-slate-800 p-3 rounded-xl"/>
      <label className="block">Execution mode<select value={privateMode} disabled={privateBusy} onChange={e=>{setPrivateMode(e.target.value);setPrivateConsent(false);setPrivateResult(null);}} className="block w-full bg-slate-800 p-3 rounded-xl"><option value="smoke">Read-only smoke assessment</option><option value="login">Assisted login and logout sanity</option><option value="automated">Automated login, dashboard and logout</option></select></label>
      {authMode&&<div className="space-y-3"><label className="block">Exact visible login heading<input maxLength={100} value={loginText} onChange={e=>setLoginText(e.target.value)} disabled={privateBusy} className="block w-full bg-slate-800 p-3 rounded-xl"/></label><label className="block">Exact text visible only after login<input maxLength={100} value={successText} onChange={e=>setSuccessText(e.target.value)} disabled={privateBusy} placeholder="Enter a known dashboard heading" className="block w-full bg-slate-800 p-3 rounded-xl"/></label>{privateMode==="automated"?<div className="space-y-3">{[[ "Corporate ID placeholder (optional)",corporatePlaceholder,setCorporatePlaceholder],["User ID placeholder",userPlaceholder,setUserPlaceholder],["Password placeholder",passwordPlaceholder,setPasswordPlaceholder],["Sign-in button text",submitText,setSubmitText],["Logout control text",logoutText,setLogoutText]].map(([label,value,setValue])=><label key={label} className="block">{label}<input value={value} onChange={e=>setValue(e.target.value)} disabled={privateBusy} maxLength={120} className="block w-full bg-slate-800 p-3 rounded-xl"/></label>)}<label className="block">Expected dashboard text (one per line)<textarea value={dashboardChecks} onChange={e=>setDashboardChecks(e.target.value)} disabled={privateBusy} rows={8} maxLength={2400} className="block w-full bg-slate-800 p-3 rounded-xl"/></label><div className="space-y-2 border border-slate-700 rounded-xl p-3"><h3 className="font-semibold">Module navigation suite</h3><p className="text-sm text-slate-400">One approved read-only journey per line: exact menu or card label | optional unique destination heading | return control. Leave the middle column blank to discover and capture the destination without claiming a functional pass.</p><button type="button" disabled={privateBusy} onClick={()=>setNavigationPlan(VALT_NAVIGATION)} className="text-cyan-400 underline">Load editable VALT starter journeys</button><textarea aria-label="Navigation journeys" value={navigationPlan} onChange={e=>setNavigationPlan(e.target.value)} disabled={privateBusy} rows={7} maxLength={3000} placeholder="Menu label | Destination heading | Dashboard" className="block w-full bg-slate-800 p-3 rounded-xl"/><p className="text-xs text-slate-400">Starter journeys use observed VALT navigation labels. Availability depends on the test user and layout. Unknown destination headings are reported as discovery, not passed functional checks. No payment, submission or modification actions.</p></div><p className="text-sm text-amber-300">The agent uses its saved local test account, performs one login attempt, checks expected dashboard elements, executes configured module navigation and logs out. No financial actions. MFA or ambiguous controls stop automation. Credentials are never entered in this cloud page.</p><button type="button" disabled={!privateProject||privateBusy} onClick={saveProfile} className="border border-cyan-400 rounded-xl px-4 py-2 disabled:opacity-50">{profileSaved?"Update saved test configuration":"Save test configuration"}</button>{profileNotice&&<p role="status" className="text-sm text-cyan-300">{profileNotice}</p>}</div>:<p className="text-sm text-amber-300">Chrome opens locally. Enter one approved test account there, then log out using the application after the agent verifies the dashboard. Authenticated screenshots and sensitive logs are intentionally omitted.</p>}</div>}
      <label className="flex gap-2"><input type="checkbox" checked={privateConsent} disabled={privateBusy} onChange={e=>setPrivateConsent(e.target.checked)}/>{authMode?"I authorize test login, configured read-only navigation and logout on this QA environment using synthetic data":"Authorized read-only testing with non-confidential test data"}</label>
      {authMode&&<label className="flex gap-2"><input type="checkbox" checked={captureEvidence} disabled={privateBusy} onChange={e=>setCaptureEvidence(e.target.checked)}/>Capture screenshots on this workstation using authorized synthetic test data only. Screens may contain account data; do not enable for real customer accounts.</label>}
      <button disabled={privateBusy||!privateProject||!privateConsent||!pairing||(authMode&&(!loginText.trim()||!successText.trim()))||(privateMode==="automated"&&(!userPlaceholder.trim()||!passwordPlaceholder.trim()||!submitText.trim()||!logoutText.trim()))} onClick={runPrivate} className="bg-cyan-400 text-slate-950 rounded-xl px-4 py-3 disabled:opacity-50">{privateBusy?(privateMode==="automated"?"Executing automated sanity…":privateMode==="login"?"Waiting for local login / logout…":"Running private browser…"):"Start private testing"}</button>
      {privateBusy&&<p role="status" className="text-sm text-cyan-300">Waiting for the application and its controls to become ready. Slow screens can take up to 3 minutes; authentication up to 4 minutes. Overall browser execution limit: 15 minutes.</p>}
      {privateError&&<p role="alert" className="text-red-400">{privateError}</p>}
      {privateResult&&<div className="space-y-4">
        <h3 className="font-bold text-xl">Private execution report · {privateResult.duration}s</h3>
        <p className="text-amber-300">{privateResult.verdict||"Legacy smoke report — update the agent for coverage-aware results."}</p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">{["passed","failed","inconclusive","blocked","not_tested"].map(s=><div key={s} className="bg-slate-800 rounded-xl p-3"><p className="capitalize">{s.replaceAll("_"," ")}</p><strong className="text-2xl">{privateResult.cases.filter(c=>c.status===s).length}</strong></div>)}</div>
        {privateResult.cases.map(c=><details key={c.id} className="border border-slate-700 rounded-xl p-3" open={c.status!=="passed"}><summary className="cursor-pointer font-bold">{c.id} · {c.title} · <span className={c.status==="passed"?"text-green-400":c.status==="failed"?"text-red-400":"text-amber-300"}>{c.status.replaceAll("_"," ")}</span></summary><p className="mt-2">Expected: {c.expected||"Not recorded"}</p><p>Actual: {c.actual}</p>{c.steps&&<p>Steps: {c.steps}</p>}{c.completedAt&&<p className="text-xs text-slate-400">Completed: {new Date(c.completedAt).toLocaleString()} · {c.durationMs} ms since previous result</p>}{c.evidenceIds?.length>0&&<p>Evidence: {c.evidenceIds.join(", ")}</p>}</details>)}
        <details className="border border-slate-700 rounded-xl p-3"><summary>Visible controls ({privateResult.fields.length})</summary>{privateResult.fields.map((f,i)=><p key={i} className="py-1">{f.screen?f.screen+" · ":""}{f.label||"Unlabelled"} · {f.tag} · {f.type||"—"} · Required: {f.required?"Yes":"No"} · Max length: {f.maxLength||"—"}</p>)}</details>
        <details className="border border-slate-700 rounded-xl p-3"><summary>Console diagnostics ({privateResult.errors.length})</summary>{privateResult.errors.map((e,i)=><p key={i} className="break-all py-1">{typeof e==="string"?e:e.message+" · "+(e.source||"")}</p>)}</details>
        <details className="border border-slate-700 rounded-xl p-3"><summary>HTTP errors ({privateResult.network.length})</summary>{privateResult.network.map((n,i)=><p key={i}>{n.status} {n.path}</p>)}</details>
        <details className="border border-slate-700 rounded-xl p-3"><summary>Automation restrictions ({privateResult.blocked?.length||0})</summary>{privateResult.blocked?.map((n,i)=><p key={i} className="break-all">{n.method} {n.path} · {n.reason}</p>)}</details>
        <details className="border border-slate-700 rounded-xl p-3"><summary>Transport failures ({privateResult.transport?.length||0})</summary>{privateResult.transport?.map((n,i)=><p key={i} className="break-all">{n.path} · {n.reason}</p>)}</details>
        {privateResult.visitedScreens?.length>0&&<section className="space-y-2"><h4 className="font-bold">Module visits</h4>{privateResult.visitedScreens.map((v,i)=><div key={i} className="border border-slate-700 rounded-xl p-3">{v.module} · {v.ready?(v.verified?"Destination verified":"Screen observed — requirement not configured"):"Readiness not verified"} · {v.evidenceId}</div>)}</section>}
        {privateResult.version&&<p className="text-sm text-slate-400">Agent report version: {privateResult.version}</p>}
        {privateResult.runExpired&&<p role="alert" className="text-amber-300">Overall execution time limit reached. Review completed checks and blocked or inconclusive results; this is not a successful regression run.</p>}
        {privateResult.runId&&<p className="text-sm text-slate-400 break-all">Run ID: {privateResult.runId} · Started: {new Date(privateResult.startedAt).toLocaleString()} · Finished: {new Date(privateResult.finishedAt).toLocaleString()}</p>}
        {privateResult.evidence?.length>0&&<section className="space-y-4"><h4 className="font-bold text-lg">Execution evidence</h4>{privateResult.evidence.map(e=><details key={e.id} open className="border border-slate-700 rounded-xl p-3"><summary>{e.id} · {e.stage} · {e.status}</summary><p className="text-sm text-slate-400">{new Date(e.capturedAt).toLocaleString()} · +{e.elapsedMs} ms · {e.caseIds.join(", ")}</p>{e.image?<><img loading="lazy" alt={e.stage} className="w-full rounded-xl mt-2" src={"data:image/jpeg;base64,"+e.image}/><a download={e.id+".jpg"} href={"data:image/jpeg;base64,"+e.image} className="inline-block mt-2 text-cyan-400">Download screenshot</a><p className="text-xs break-all text-slate-400">SHA-256: {e.sha256}</p></>:<p className="text-amber-300">{e.reason}</p>}</details>)}</section>}
        {privateResult.screenshot&&<img alt="Private execution screenshot" className="w-full rounded-xl" src={"data:image/jpeg;base64,"+privateResult.screenshot}/>}
        <button className="border rounded-xl p-3" onClick={()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(privateResult,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="private-qa-report.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}}>Download technical report</button>
        <button className="border rounded-xl p-3 ml-2 bg-cyan-400 text-slate-950" onClick={()=>{try{const u=URL.createObjectURL(buildQaWorkbook(privateResult));const a=document.createElement("a");a.href=u;a.download="qa-regression-"+(privateResult.runId||"report")+".xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);}catch{setPrivateError("Excel workbook generation failed. Technical JSON and CSV remain available.");}}}>Download Excel workbook with evidence</button>
        <button className="border rounded-xl p-3 ml-2" onClick={()=>{const rows=[["Run ID","Test ID","Scenario","Execution steps","Expected result","Actual result","Status","Completed at","Elapsed since previous result (ms)","Evidence IDs","Evidence status"],...privateResult.cases.map(c=>[privateResult.runId||"",c.id,c.title,c.steps||"Not recorded",c.expected||"",c.actual,c.status,c.completedAt||"",c.durationMs??"",c.evidenceIds?.join("; ")||"",privateResult.evidence?.filter(e=>c.evidenceIds?.includes(e.id)).map(e=>e.id+": "+e.status).join("; ")||"No linked screenshot"] )];const cell=v=>{let s=String(v??"");if(/^\s*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};const u=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=u;a.download="private-qa-test-cases.csv";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}}>Download detailed test cases (Excel CSV)</button>
      </div>}
    </section>
    <section className="bg-slate-900 rounded-2xl p-6 space-y-4">
      <h2 className="text-xl font-bold">Application configuration</h2>
      <label className="block">Approved application<select disabled={busy||Boolean(active)} value={target} onChange={e=>{setTarget(e.target.value);setSuite("public");}} className="block w-full bg-slate-800 p-3 rounded-xl">{targets.map(t=><option key={t}>{t}</option>)}</select></label>
      <label className="block">Test suite<select disabled={busy||Boolean(active)} value={suite} onChange={e=>setSuite(e.target.value)} className="block w-full bg-slate-800 p-3 rounded-xl"><option value="public">Public website smoke tests</option>{target===targets[0]&&<option value="regression">AutoMind regression</option>}</select></label>
      <p className="text-sm text-slate-400">Additional targets require administrator approval. Public pages only; no login or data submission.</p>
      <button disabled={busy||Boolean(active)} onClick={start} className="bg-cyan-400 text-slate-950 font-bold rounded-xl px-5 py-3 disabled:opacity-50">{busy?"Starting…":active?"Execution in progress":"Start Testing"}</button>
      {active&&!polling&&<button onClick={()=>setPolling(true)} className="ml-3 text-cyan-400">Resume status checks</button>}
      {error&&<p role="alert" className="text-red-400">{error}</p>}
    </section>
    <section className="bg-slate-900 rounded-2xl p-6 space-y-4" aria-live="polite">
      <h2 className="text-xl font-bold">Regression report {result?.runNumber?"#"+result.runNumber:""}</h2>
      <p className="text-slate-300">{result?.status==="completed"?result.conclusion:run?result?.status||"queued":"Not started"}</p>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">{[["Total",cases.length],["Passed",passed],["Failed",failed],["Blocked",blocked],["Pass rate",passed+failed?Math.round(passed/(passed+failed)*100)+"%":"—"]].map(([label,value])=><div key={label} className="bg-slate-800 rounded-xl p-4"><p className="text-slate-400">{label}</p><p className="text-2xl font-bold">{value}</p></div>)}</div>
      <progress className="w-full" max={cases.length} value={passed+failed+blocked}/>
      {cases.map(c=><div key={c.id} className="border border-slate-700 rounded-xl p-4 flex justify-between gap-4"><span>{c.id} · {c.title}</span><span className={c.status==="passed"?"text-green-400":c.status==="failed"?"text-red-400":"text-slate-400"}>{c.status}</span></div>)}
      {result?.stages?.length>0&&<section className="space-y-2"><h3 className="font-bold">Execution stages</h3>{result.stages.filter(s=>s.conclusion!=="skipped").map((s,i)=><div key={i} className="flex justify-between gap-4 text-sm border-b border-slate-700 py-2"><span>{s.name}</span><span>{s.conclusion||s.status}</span></div>)}</section>}
      {duration!==null&&<p>Workflow duration: {duration}s</p>}
      {result?.status==="completed"&&<button onClick={download} className="border border-cyan-400 rounded-xl px-4 py-2">Download results (JSON)</button>}
      {result?.status==="completed"&&<button disabled={evidenceBusy} onClick={downloadEvidence} className="ml-3 border border-cyan-400 rounded-xl px-4 py-2">{evidenceBusy?"Retrieving evidence…":"Download evidence (ZIP)"}</button>}
      <p className="text-sm text-slate-400">Results reflect actual runner step outcomes. Keep this page open during execution. Screenshot viewing and persistent history are not enabled yet.</p>
    </section>
  </div></main>;
}
