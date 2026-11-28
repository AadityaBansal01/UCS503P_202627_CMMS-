import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import StatCard from "../../components/StatCard";
import { useAuth } from "../../context/AuthContext";
import {
  getErrorMessage,
  getMentorFeedback,
  getMyMentees,
  getMyMentorProfile,
  getPayload,
  getPendingRequests
} from "../../services/api";

export default function FacultyDashboard() {
  const { user } = useAuth();
  const [state, setState] = useState({
    loading: true,
    error: "",
    mentor: null,
    mentees: [],
    pendingCount: 0,
    avgRating: 0
  });

  useEffect(() => {
    const load = async () => {
      try {
        const [mentorRes, menteesRes] = await Promise.all([
          getMyMentorProfile(),
          getMyMentees()
        ]);
        const mentor = getPayload(mentorRes);
        const mentees = getPayload(menteesRes) || [];

        let pendingCount = 0;
        let avgRating = 0;
        try {
          const pending = getPayload(await getPendingRequests());
          pendingCount = pending.length;
        } catch {
          pendingCount = 0;
        }
        if (mentor?._id) {
          try {
            const fbRes = await getMentorFeedback(mentor._id);
            avgRating = fbRes.data?.averageRating || 0;
          } catch {
            avgRating = 0;
          }
        }
        setState({ loading: false, error: "", mentor, mentees, pendingCount, avgRating });
      } catch (err) {
        if (err?.response?.status === 404) {
          setState({ loading: false, error: "", mentor: null, mentees: [], pendingCount: 0, avgRating: 0 });
        } else {
          setState({ loading: false, error: getErrorMessage(err), mentor: null, mentees: [], pendingCount: 0, avgRating: 0 });
        }
      }
    };
    load();
  }, [user.id]);

  if (state.loading) return <Loading />;

  const expertiseDisplay = Array.isArray(state.mentor?.expertise)
    ? state.mentor.expertise.length > 0
      ? state.mentor.expertise.join(", ")
      : "Not set"
    : state.mentor?.expertise || "Not set";

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Faculty Dashboard</p>
          <h2>Welcome, {user.name}</h2>
          <p className="muted">
            {state.mentor?.designation || "Faculty Advisor"} · {user.department || "Department not set"} · {state.mentor?.officeLocation || "CSED Block"}
          </p>
        </div>
      </div>
      <ErrorMessage message={state.error} />
      {!state.mentor && <EmptyState title="Mentor profile not found" message="Your faculty user account exists, but no Mentor document is linked yet." />}
      <div className="stats-grid">
        <StatCard label="Assigned Mentees" value={`${state.mentees.length} / ${state.mentor?.maxCapacity || 15}`} tone="green" />
        <StatCard label="Pending Requests" value={state.pendingCount} tone="gold" />
        <StatCard label="Avg Session Rating" value={state.avgRating ? `${state.avgRating} ★` : "N/A"} tone="blue" />
      </div>
      <div className="detail-card" style={{ marginBottom: "22px" }}>
        <dl>
          <div><dt>Office Hours</dt><dd>{state.mentor?.availability || "Not set"}</dd></div>
          <div><dt>Expertise</dt><dd>{expertiseDisplay}</dd></div>
        </dl>
      </div>
      <div className="action-grid">
        <Link className="action-card" to="/faculty/mentees"><strong>My Mentees & Requests</strong><span>View advisees and approve pending allocation requests.</span></Link>
        <Link className="action-card" to="/faculty/availability"><strong>Update Availability</strong><span>Publish office hours, slots, and expertise.</span></Link>
        <Link className="action-card" to="/faculty/meetings"><strong>Meetings</strong><span>Review, complete, or cancel scheduled appointments.</span></Link>
        <Link className="action-card" to="/faculty/add-note"><strong>Add Session Note</strong><span>Record immutable post-meeting notes & action items.</span></Link>
      </div>
    </section>
  );
}
