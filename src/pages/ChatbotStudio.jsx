import React, {useState} from "react";
import {Link} from "react-router-dom";
export default function ChatbotStudio({userId}) {
 const key="automind-chatbot-draft-"+userId;
 const [draft,setDraft]=useState(()=>{try{return JSON.parse(localStorage.getItem(key))||{name:"",faq:""};}catch{return {name:"",faq:""};}});
 const [question,setQuestion]=useState("");
 const [messages,setMessages]=useState([]);
 const [status,setStatus]=useState("");
 function save(){try{localStorage.setItem(key,JSON.stringify(draft));setStatus("Draft saved on this browser.");}catch{setStatus("Unable to save draft.");}}
 function ask(e){e.preventDefault();const q=question.trim();if(!q)return;
 const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu,"").trim();
 const match=draft.faq.split("\n").map(line=>{const i=line.indexOf("|");return i<0?[]:[line.slice(0,i).trim(),line.slice(i+1).trim()];}).find(pair=>pair[0]&&pair[1]&&normalize(pair[0])===normalize(q));
 setMessages(m=>[...m,{q,a:match?match[1]:"I don't have that information yet. Please contact the business directly."}]);setQuestion("");}
 const field="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white";
 return <main className="min-h-screen bg-slate-950 text-white p-6"><div className="max-w-6xl mx-auto">
 <Link to="/dashboard" className="text-cyan-400">← Dashboard</Link>
 <h1 className="text-4xl font-bold mt-6">Chatbot Studio</h1><p className="text-slate-400 mt-2 mb-8">Local FAQ prototype · AI and publishing not enabled yet.</p>
 <div className="grid md:grid-cols-2 gap-6">
 <section className="bg-slate-900 rounded-2xl p-6 space-y-4"><h2 className="text-xl font-bold">Configure your chatbot</h2>
 <label className="block">Chatbot name<input className={field} maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
 <label className="block">Business FAQs (one question | answer per line)<textarea className={field} rows={10} maxLength={20000} placeholder="What are your opening hours? | Monday to Friday, 9 AM to 6 PM." value={draft.faq} onChange={e=>setDraft({...draft,faq:e.target.value})}/></label>
 <button onClick={save} className="bg-cyan-400 text-slate-950 font-bold rounded-xl px-5 py-3">Save draft</button><p role="status">{status}</p><p className="text-sm text-slate-400">Stored locally on this device. Do not enter confidential information.</p></section>
 <section className="bg-slate-900 rounded-2xl p-6"><h2 className="text-xl font-bold">{draft.name||"Chatbot"} · Preview</h2><p className="text-sm text-slate-400 mt-2">Exact FAQ matching only. Try a configured question.</p>
 <div className="space-y-3 my-5 h-80 overflow-auto" aria-live="polite">{messages.map((m,i)=><div key={i}><p className="bg-cyan-900 rounded-xl p-3 ml-8">{m.q}</p><p className="bg-slate-800 rounded-xl p-3 mr-8 mt-2">{m.a}</p></div>)}</div>
 <form onSubmit={ask} className="flex gap-2"><input aria-label="Question" className={field} value={question} maxLength={500} onChange={e=>setQuestion(e.target.value)} placeholder="Ask a question"/><button className="bg-cyan-400 text-slate-950 rounded-xl px-4" disabled={!question.trim()}>Send</button></form>
 <button className="text-cyan-400 mt-4" onClick={()=>setMessages([])}>Clear conversation</button></section></div></div></main>;
}
