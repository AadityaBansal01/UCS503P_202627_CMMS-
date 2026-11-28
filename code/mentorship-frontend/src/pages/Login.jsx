import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import ErrorMessage from "../components/ErrorMessage";
import { useAuth } from "../context/AuthContext";

const roleHome = { student: "/student", faculty: "/faculty", admin: "/admin" };

export default function Login() {
  const { login, isAuthenticated, role, getErrorMessage } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (isAuthenticated) return <Navigate to={roleHome[role] || "/login"} replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await login(form);
      navigate(roleHome[user.role] || "/login", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (email, password = "password123") => {
    setForm({ email, password });
    setError("");
    setLoading(true);
    try {
      const user = await login({ email, password });
      navigate(roleHome[user.role] || "/login", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-panel">
        <p className="eyebrow">Thapar Institute of Engineering & Technology · UCS503P</p>
        <h1>CMMS Login</h1>
        <p className="muted">Access role-based mentorship dashboards for students, faculty mentors, and department admins.</p>
        <ErrorMessage message={error} />
        <form onSubmit={handleSubmit} className="form">
          <label>Institutional Email
            <input type="email" placeholder="name@thapar.edu" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </label>
          <label>Password
            <input type="password" placeholder="••••••••" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </label>
          <button type="submit" className="button" disabled={loading}>{loading ? "Logging in..." : "Login"}</button>
        </form>

        <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid var(--line)" }}>
          <p className="eyebrow" style={{ marginBottom: "8px" }}>Quick Demo Access (1-Click Login)</p>
          <div className="button-row">
            <button type="button" className="button button-secondary button-small" onClick={() => quickLogin("abansal_be24@thapar.edu")} disabled={loading}>
              Student (Aaditya)
            </button>
            <button type="button" className="button button-secondary button-small" onClick={() => quickLogin("jasif@thapar.edu")} disabled={loading}>
              Faculty (Prof. Jeelani)
            </button>
            <button type="button" className="button button-secondary button-small" onClick={() => quickLogin("admin@thapar.edu")} disabled={loading}>
              Dept Admin (HOD)
            </button>
          </div>
        </div>

        <p className="auth-link">Don't have an account? <Link to="/register">Register</Link></p>
      </div>
    </section>
  );
}
