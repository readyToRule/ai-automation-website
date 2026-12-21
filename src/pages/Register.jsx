
import { useState } from "react";
import { supabase, setRememberMe } from "../supabaseClient";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleRegister(e) {
    e.preventDefault();
    setRememberMe(false);

    const { error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      alert(error.message);
    } else {
      alert("Registration successful!");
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
          Create Account
        </h1>

        <p className="text-slate-400 mb-8">
          Join AutoMind AI platform
        </p>

        <form onSubmit={handleRegister} className="space-y-5">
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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button
            type="submit"
            className="w-full bg-cyan-400 text-slate-950 py-4 rounded-2xl font-bold hover:bg-cyan-300 transition"
          >
            Register
          </button>
        </form>
      </div>
    </div>
  );
}

