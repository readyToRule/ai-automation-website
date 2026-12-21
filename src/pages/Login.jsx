
import { useState } from "react";
import { supabase, setRememberMe } from "../supabaseClient";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const navigate = useNavigate();

  async function handleGoogleLogin() {
  setRememberMe(remember);
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin + "/dashboard",
    },
  });

  if (error) {
    alert(error.message);
  }
}

  async function handleLogin(e) {
    e.preventDefault();
    setRememberMe(remember);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      alert(error.message);
    } else {
      navigate("/dashboard");
    }
  }

  return (

    
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="bg-slate-900 border border-white/10 p-10 rounded-3xl w-full max-w-md shadow-2xl">
      <button
        onClick={() => window.history.back()}
        className="mb-6 text-cyan-400 hover:text-cyan-300 transition"
      >
          ← Back    
      </button>
        <h1 className="text-4xl font-bold text-white mb-2">
          Login to Your Account
        </h1>

        <p className="text-slate-400 mb-8">
          Join AutoMind AI platform
        </p>

        <form onSubmit={handleLogin} className="space-y-5">
          <input
            type="email"
            placeholder="Enter email"
            className="w-full p-4 rounded-2xl bg-slate-800 text-white border border-white/10 outline-none"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <input
            type="password"
            placeholder="Enter password"
            className="w-full p-4 rounded-2xl bg-slate-800 text-white border border-white/10 outline-none"
            onChange={(e) => setPassword(e.target.value)}
          />

          <label className="flex items-center gap-2 text-slate-300">
            <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
            Remember me on this device
          </label>
          <button
            type="submit"
            className="w-full bg-cyan-400 text-slate-950 py-4 rounded-2xl font-bold hover:bg-cyan-300 transition"
          >
            Login
          </button>
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full bg-white text-slate-950 py-4 rounded-2xl font-bold hover:bg-slate-200 transition mt-4"
          > 
           Continue with Google
          </button>
        </form>
      </div>
    </div>
  );
}

