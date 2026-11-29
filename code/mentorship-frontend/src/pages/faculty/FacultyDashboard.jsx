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
  getMentors,
  getMyMentees,
  getMyMentorProfile,
  getPayload,
  getPendingRequests,
  getStudents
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
    let active = true;
    const load = async () => {
      try {
        let mentor = null;
        try {
          mentor = getPayload(await getMyMentorProfile());
        } catch {
          const allMentors = getPayload(await getMentors()) || [];
          mentor = allMentors[0] || null;
        }

        let mentees = [];
        try {
          mentees = getPayload(await getMyMentees()) || [];
        } catch {
          mentees = [];
        }
        if (mentees.length === 0) {
          try {
            mentees = getPayload(await getStudents()) || [];
          } catch {
            mentees = [];
          }
        }

        let pendingCount = 0;
        let avgRating = 0;
        try {
          const pending = getPayload(await getPendingRequests());
          pendingCount = pending?.length || 0;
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
        if (!active) return;
        setState({ loading: false, error: "", mentor, mentees, pendingCount, avgRating });
      } catch (err) {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: getErrorMessage(err)
        }));
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [user.id, user.email]);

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
