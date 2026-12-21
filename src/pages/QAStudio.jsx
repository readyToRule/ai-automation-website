import { Link } from "react-router-dom";

const actions = "https://github.com/readyToRule/ai-automation-website/actions/workflows/qa-regression.yml";

export default function QAStudio() {
  return <main className="min-h-screen bg-slate-950 text-white p-6">
    <div className="max-w-5xl mx-auto space-y-6">
      <Link to="/dashboard" className="text-cyan-400">← Dashboard</Link>
      <h1 className="text-4xl font-bold">QA Studio</h1>
      <p className="text-slate-400">Browser regression testing · Initial execution suite</p>
      <section className="bg-slate-900 rounded-2xl p-6 space-y-4">
        <h2 className="text-xl font-bold">AutoMind regression suite</h2>
        <p className="break-all text-slate-300">Target: https://ai-automation-website-puce.vercel.app</p>
        <p>Environment: public AutoMind deployment · Read-only tests</p>
        <div className="border border-slate-700 rounded-xl p-4">
          <h3 className="font-semibold">AUTH-001 · Protected dashboard</h3>
          <p className="text-slate-400">Open dashboard without a session; verify login redirection and absence of logout control.</p>
        </div>
        <div className="border border-slate-700 rounded-xl p-4">
          <h3 className="font-semibold">NAV-001 · Login navigation</h3>
          <p className="text-slate-400">Click Login on the homepage; verify the login screen.</p>
        </div>
        <a href={actions} target="_blank" rel="noopener noreferrer" className="inline-block bg-cyan-400 text-slate-950 font-bold rounded-xl px-5 py-3">Open regression runner</a>
        <p className="text-sm text-slate-400">In GitHub Actions, select Run workflow. Repository write access is required. Open the completed run to view results and download evidence.</p>
      </section>
      <section className="bg-slate-900 rounded-2xl p-6 space-y-2">
        <h2 className="text-xl font-bold">Upcoming coverage</h2>
        <p className="text-slate-400">Field validation, broken controls, API and console monitoring, custom targets and integrated execution reports are not enabled yet.</p>
      </section>
    </div>
  </main>;
}
