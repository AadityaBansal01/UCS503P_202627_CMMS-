import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import StatCard from "../../components/StatCard";
import SuccessMessage from "../../components/SuccessMessage";
import { useAuth } from "../../context/AuthContext";
import {
  getErrorMessage,
  getMeetings,
  getMyStudentProfile,
  getPayload,
  updateStudentFocus,
  userName
} from "../../services/api";

export default function StudentDashboard() {
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true, error: "", student: null, mentor: null, meetings: [] });
  const [focusArea, setFocusArea] = useState("");
  const [focusSaved, setFocusSaved] = useState("");
  const [savingFocus, setSavingFocus] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [studentRes, meetingsRes] = await Promise.all([
          getMyStudentProfile(),
          getMeetings()
        ]);
        const student = getPayload(studentRes);
        const meetings = getPayload(meetingsRes) || [];
        setFocusArea(student?.focusArea || "");
        setState({
          loading: false,
          error: "",
          student,
          mentor: student?.mentor || null,
          meetings
        });
      } catch (err) {
        if (err?.response?.status === 404) {
          setState({ loading: false, error: "", student: null, mentor: null, meetings: [] });
        } else {
          setState((prev) => ({ ...prev, loading: false, error: getErrorMessage(err) }));
        }
      }
    };
    load();
  }, [user.id]);

  const handleSaveFocus = async (e) => {
    e.preventDefault();
    if (!state.student?._id) return;
    setSavingFocus(true);
    setFocusSaved("");
    setState((prev) => ({ ...prev, error: "" }));
    try {
      const updated = getPayload(await updateStudentFocus(state.student._id, { focusArea }));
      setState((prev) => ({ ...prev, student: updated, mentor: updated?.mentor || prev.mentor }));
      setFocusSaved("Academic focus area updated successfully.");
    } catch (err) {
      setState((prev) => ({ ...prev, error: getErrorMessage(err) }));
    } finally {
      setSavingFocus(false);
    }
  };

  if (state.loading) return <Loading />;

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Student Dashboard</p>
          <h2>Welcome, {user.name}</h2>
          <p className="muted">
            Roll No: {state.student?.rollNumber || "N/A"} · {user.department || state.student?.department || "Department not set"}
          </p>
        </div>
      </div>
      <ErrorMessage message={state.error} />
      <SuccessMessage message={focusSaved} />
      {!state.student && <EmptyState title="Student profile not found" message="Your user account exists, but no Student document is linked yet." />}
      <div className="stats-grid">
        <StatCard label="Assigned Mentor" value={state.mentor ? userName(state.mentor) : "None"} tone="blue" />
        <StatCard label="Meetings" value={state.meetings.length} tone="green" />
        <StatCard label="Semester" value={state.student?.semester || "N/A"} tone="gold" />
      </div>

      <div className="action-grid" style={{ marginBottom: "22px" }}>
        <Link className="action-card" to="/student/mentor"><strong>View Mentor</strong><span>See assigned mentor profile, cabin, and availability.</span></Link>
        <Link className="action-card" to="/student/request-mentor"><strong>Request Mentor</strong><span>Submit a mentor allocation request.</span></Link>
        <Link className="action-card" to="/student/book-meeting"><strong>Book Meeting</strong><span>Reserve a conflict-free office hour slot.</span></Link>
        <Link className="action-card" to="/student/meeting-history"><strong>History & Feedback</strong><span>Review agendas, notes, cancellations, and rate sessions.</span></Link>
      </div>

      {state.student && (
        <form className="form panel-form" onSubmit={handleSaveFocus}>
          <h3>Academic & Career Focus Area</h3>
          <p className="muted">Used by the intra-departmental allocation engine to match you with faculty advisors sharing your specialization.</p>
          <div className="button-row">
            <input
              style={{ flex: 1 }}
              placeholder="e.g. Software Engineering, Distributed Systems, AI/ML"
              value={focusArea}
              onChange={(e) => {
                setFocusSaved("");
                setFocusArea(e.target.value);
              }}
            />
            <button type="submit" className="button" disabled={savingFocus}>
              {savingFocus ? "Saving..." : "Update Focus Area"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
