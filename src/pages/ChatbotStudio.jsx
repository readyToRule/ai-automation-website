import React, {useState} from "react";
import {supabase} from "../supabaseClient";
import {Link} from "react-router-dom";
export default function ChatbotStudio({userId}) {
 const key="automind-chatbot-draft-"+userId;
 const [draft,setDraft]=useState(()=>{try{return JSON.parse(localStorage.getItem(key))||{name:"",faq:""};}catch{return {name:"",faq:""};}});
 const [website,setWebsite]=useState("");
 const [importing,setImporting]=useState(false);
 const [importError,setImportError]=useState("");
 const [candidate,setCandidate]=useState(null);
 async function importWebsite(){
   if(importing||!website.trim())return;
   setImporting(true);setImportError("");setCandidate(null);
   try{
     const {data:{session}}=await supabase.auth.getSession();
     if(!session)throw new Error("Sign in again.");
     const response=await fetch("https://automind-backend-ijqq.onrender.com/website-knowledge",{
       method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
       body:JSON.stringify({url:website.trim()}),signal:AbortSignal.timeout(90000)
     });
     const data=await response.json();
     if(!response.ok)throw new Error(data.error||"Website import failed.");
     setCandidate(data);
   }catch(err){setImportError(err.message||"Website import failed.");}finally{setImporting(false);}
 }
 const [question,setQuestion]=useState("");
 const [messages,setMessages]=useState([]);
 const [status,setStatus]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 function save(){try{localStorage.setItem(key,JSON.stringify(draft));setStatus("Draft saved on this browser.");}catch{setStatus("Unable to save draft.");}}
 async function ask(e){e.preventDefault();const q=question.trim();if(!q||busy)return;
 if(!draft.faq.trim()){setError("Add business information first.");return;}
 setBusy(true);setError("");
 try{
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)throw new Error("Sign in again.");
 const response=await fetch("https://automind-backend-ijqq.onrender.com/chatbot-preview",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({knowledge:draft.faq,question:q,history:messages.slice(-5).flatMap(m=>[{role:"user",content:m.q},{role:"assistant",content:m.a.slice(0,1500)}])}),signal:AbortSignal.timeout(90000)});
 const data=await response.json();if(!response.ok)throw new Error(data.error||"Preview failed.");
 setMessages(m=>[...m,{q,a:data.answer}]);setQuestion("");
 }catch(err){setError(err.message||"Unable to connect.");}finally{setBusy(false);}
 }
 const field="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white";
 return <main className="min-h-screen bg-slate-950 text-white p-6"><div className="max-w-6xl mx-auto">
 <Link to="/dashboard" className="text-cyan-400">← Dashboard</Link>
 <h1 className="text-4xl font-bold mt-6">Chatbot Studio</h1><p className="text-slate-400 mt-2 mb-8">AI preview · Website publishing not enabled yet.</p>
 <div className="grid md:grid-cols-2 gap-6">
 <section className="bg-slate-900 rounded-2xl p-6 space-y-4"><h2 className="text-xl font-bold">Configure your chatbot</h2>
 <label className="block">Chatbot name<input className={field} maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
 <div className="border border-slate-700 rounded-xl p-4 space-y-3">
 <h3 className="font-bold">Import business information from a website</h3>
 <p className="text-sm text-slate-400">Use a direct public HTTPS page you have permission to import. AI extracts information for your review.</p>
 <label className="block">Website URL<input type="url" className={field} value={website} maxLength={2048} onChange={e=>setWebsite(e.target.value)} placeholder="https://yourbusiness.com" disabled={importing}/></label>
 <button type="button" onClick={importWebsite} disabled={importing||!website.trim()} className="bg-cyan-400 text-slate-950 font-bold rounded-xl px-4 py-2 disabled:opacity-50">{importing?"Analyzing website…":"Analyze website"}</button>
 <p role="alert" className="text-red-400">{importError}</p>
 {candidate&&<div className="space-y-2"><p className="text-sm text-slate-400 break-all">Source: {candidate.source}</p><label className="block">Review extracted information<textarea className={field} rows={8} maxLength={19000} value={candidate.knowledge} onChange={e=>setCandidate({...candidate,knowledge:e.target.value})}/></label><button type="button" disabled={!candidate.knowledge.trim()||busy} onClick={()=>{setDraft(d=>({...d,faq:(candidate.knowledge+"\nSource: "+candidate.source).slice(0,20000)}));setMessages([]);setCandidate(null);setStatus("Imported knowledge applied. Save your draft.");}} className="bg-cyan-400 text-slate-950 rounded-xl px-4 py-2">Replace business knowledge</button> <button type="button" onClick={()=>setCandidate(null)} className="text-slate-300">Discard</button></div>}
 </div>
 <label className="block">Business knowledge (FAQs, policies, services and other public information)<textarea className={field} rows={10} maxLength={20000} placeholder="What are your opening hours? | Monday to Friday, 9 AM to 6 PM." value={draft.faq} onChange={e=>setDraft({...draft,faq:e.target.value})}/></label>
 <button onClick={save} className="bg-cyan-400 text-slate-950 font-bold rounded-xl px-5 py-3">Save draft</button><p role="status">{status}</p><p className="text-sm text-slate-400">Stored locally on this device. Do not enter confidential information.</p></section>
 <section className="bg-slate-900 rounded-2xl p-6"><h2 className="text-xl font-bold">{draft.name||"Chatbot"} · Preview</h2><p className="text-sm text-slate-400 mt-2">Ask natural questions about your business. Up to 20 preview requests per day.</p>
 <div className="space-y-3 my-5 h-80 overflow-auto" aria-live="polite">{messages.map((m,i)=><div key={i}><p className="bg-cyan-900 rounded-xl p-3 ml-8">{m.q}</p><p className="bg-slate-800 rounded-xl p-3 mr-8 mt-2">{m.a}</p></div>)}</div>
 <form onSubmit={ask} className="flex gap-2"><input aria-label="Question" className={field} value={question} maxLength={500} onChange={e=>setQuestion(e.target.value)} placeholder="Ask a question"/><button className="bg-cyan-400 text-slate-950 rounded-xl px-4" disabled={busy||!question.trim()}>{busy?"Thinking…":"Send"}</button></form><p role="alert" className="text-red-400 mt-2">{error}</p>
 <button disabled={busy} className="text-cyan-400 mt-4" onClick={()=>setMessages([])}>Clear conversation</button></section></div></div></main>;
}
