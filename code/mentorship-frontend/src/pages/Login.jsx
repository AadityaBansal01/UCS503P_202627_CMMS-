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

  const updateField = (field, value) => {
    setError("");
    setForm((current) => ({ ...current, [field]: value }));
  };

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

  return (
    <section className="auth-page">
      <div className="auth-panel">
        <p className="eyebrow">Thapar Institute of Engineering & Technology · UCS503P</p>
        <h1>CMMS Login</h1>
        <p className="muted">Access role-based mentorship dashboards for students, faculty mentors, and department administrators.</p>
        <ErrorMessage message={error} />
        <form onSubmit={handleSubmit} className="form">
          <label>Institutional Email
            <input
              type="email"
              placeholder="name@thapar.edu"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              required
            />
          </label>
          <label>Password
            <input
              type="password"
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => updateField("password", e.target.value)}
              required
            />
          </label>
          <button type="submit" className="button" disabled={loading}>
            {loading ? "Signing in..." : "Login"}
          </button>
        </form>
        <p className="auth-link">Don't have an account? <Link to="/register">Register</Link></p>
      </div>
    </section>
  );
}
