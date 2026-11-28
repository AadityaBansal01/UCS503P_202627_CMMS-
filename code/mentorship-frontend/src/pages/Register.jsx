import { useState } from "react";
import { Link } from "react-router-dom";
import ErrorMessage from "../components/ErrorMessage";
import SuccessMessage from "../components/SuccessMessage";
import { getErrorMessage, registerUser } from "../services/api";

const TIET_DEPARTMENTS = [
  "Computer Science and Engineering",
  "Electronics and Communication Engineering",
  "Electrical and Instrumentation Engineering",
  "Mechanical Engineering",
  "Civil Engineering",
  "Chemical Engineering",
  "Biotechnology",
];

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function Register() {
  const emptyForm = {
    name: "",
    email: "",
    password: "",
    role: "student",
    department: "",
    rollNumber: "",
    semester: "",
    focusArea: "",
    designation: "",
    officeLocation: "",
    expertise: "",
    availability: "",
  };
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const updateField = (field, value) => {
    setError("");
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
        department: form.department,
      };

      if (form.role === "student") {
        payload.rollNumber = form.rollNumber;
        payload.semester = Number(form.semester);
        payload.focusArea = form.focusArea;
      } else if (form.role === "faculty") {
        payload.designation = form.designation || "Assistant Professor";
        payload.officeLocation = form.officeLocation || "Department Block";
        payload.expertise = form.expertise
          ? form.expertise.split(",").map((s) => s.trim()).filter(Boolean)
          : [];
        payload.availability = form.availability || "Mon–Fri, 10:00 AM – 1:00 PM";
      }

      // Atomic registration: creates User and linked Student/Mentor profile in a single backend transaction
      await registerUser(payload);

      setSuccess("Registration successful. Please login.");
      setForm(emptyForm);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-panel wide">
        <p className="eyebrow">Create Institutional Account</p>
        <h1>Register</h1>
        <ErrorMessage message={error} />
        <SuccessMessage message={success} />
        <form onSubmit={handleSubmit} className="form grid-form">
          <label>Full Name
            <input value={form.name} onChange={(e) => updateField("name", e.target.value)} required />
          </label>
          <label>Institutional Email
            <input type="email" placeholder="user@thapar.edu" value={form.email} onChange={(e) => updateField("email", e.target.value)} required />
          </label>
          <label>Password
            <input type="password" minLength="6" value={form.password} onChange={(e) => updateField("password", e.target.value)} required />
          </label>
          <label>Role
            <select value={form.role} onChange={(e) => updateField("role", e.target.value)}>
              <option value="student">Student</option>
              <option value="faculty">Faculty Mentor</option>
              <option value="admin">Department Admin</option>
            </select>
          </label>
          <label className="full-field">Department
            <select value={form.department} onChange={(e) => updateField("department", e.target.value)} required>
              <option value="" disabled>Select Academic Department</option>
              {TIET_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </label>
          {form.role === "student" && (
            <>
              <label>Roll Number
                <input placeholder="e.g. 1024030768" value={form.rollNumber} onChange={(e) => updateField("rollNumber", e.target.value)} required />
              </label>
              <label>Semester
                <select value={form.semester} onChange={(e) => updateField("semester", e.target.value)} required>
                  <option value="" disabled>Select Semester</option>
                  {SEMESTERS.map((sem) => (
                    <option key={sem} value={sem}>Semester {sem}</option>
                  ))}
                </select>
              </label>
              <label className="full-field">Academic / Research Focus Area
                <input placeholder="e.g. Software Engineering, AI/ML, Cybersecurity" value={form.focusArea} onChange={(e) => updateField("focusArea", e.target.value)} />
              </label>
            </>
          )}
          {form.role === "faculty" && (
            <>
              <label>Designation
                <input placeholder="e.g. Associate Professor" value={form.designation} onChange={(e) => updateField("designation", e.target.value)} required />
              </label>
              <label>Office / Cabin Location
                <input placeholder="e.g. CSED Block, Cabin C-304" value={form.officeLocation} onChange={(e) => updateField("officeLocation", e.target.value)} required />
              </label>
              <label className="full-field">Expertise (comma-separated)
                <input placeholder="Software Engineering, Cloud Computing, AI" value={form.expertise} onChange={(e) => updateField("expertise", e.target.value)} />
              </label>
              <label className="full-field">Office Hours Availability
                <input placeholder="e.g. Mon, Wed, Fri · 10:00 AM – 1:00 PM" value={form.availability} onChange={(e) => updateField("availability", e.target.value)} required />
              </label>
            </>
          )}
          <button type="submit" className="button" disabled={loading}>{loading ? "Registering..." : "Register"}</button>
          {success && <Link className="button button-secondary" to="/login">Go to Login</Link>}
        </form>
        <p className="auth-link">Already registered? <Link to="/login">Login</Link></p>
      </div>
    </section>
  );
}
