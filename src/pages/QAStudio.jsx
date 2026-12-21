import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../supabaseClient";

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
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="qa-regression-"+result.runNumber+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <main className="min-h-screen bg-slate-950 text-white p-6"><div className="max-w-5xl mx-auto space-y-6">
    <Link to="/dashboard" className="text-cyan-400">← Dashboard</Link>
    <h1 className="text-4xl font-bold">QA Studio</h1>
    <p className="text-slate-400">Automated browser regression · Restricted pilot</p>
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
      <p className="text-sm text-slate-400">Results reflect actual runner step outcomes. Keep this page open during execution. Screenshot viewing and persistent history are not enabled yet.</p>
    </section>
  </div></main>;
}
