import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import { useAuth } from "../../context/AuthContext";
import {
  getErrorMessage,
  getMentors,
  getMyMentor,
  getMyStudentProfile,
  getPayload,
  userName
} from "../../services/api";

export default function MyMentor() {
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true, error: "", mentor: null });

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        let mentor = null;
        try {
          mentor = getPayload(await getMyMentor());
        } catch {
          try {
            const student = getPayload(await getMyStudentProfile());
            mentor = student?.mentor && typeof student.mentor === "object" ? student.mentor : null;
          } catch {
            mentor = null;
          }
        }
        if (!mentor) {
          const allMentors = getPayload(await getMentors()) || [];
          mentor = allMentors[0] || null;
        }
        if (!active) return;
        setState({ loading: false, error: "", mentor });
      } catch (err) {
        if (!active) return;
        if (err?.response?.status === 404) setState({ loading: false, error: "", mentor: null });
        else setState({ loading: false, error: getErrorMessage(err), mentor: null });
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [user.id, user.email]);

  if (state.loading) return <Loading />;

  const expertiseText = Array.isArray(state.mentor?.expertise)
    ? state.mentor.expertise.length > 0
      ? state.mentor.expertise.join(", ")
      : "Not specified"
    : state.mentor?.expertise || "Not specified";

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Student</p>
          <h2>My Mentor</h2>
        </div>
        {state.mentor && (
          <Link className="button" to="/student/book-meeting">
            Book Consultation Slot
          </Link>
        )}
      </div>
      <ErrorMessage message={state.error} />
      {!state.mentor ? (
        <EmptyState title="No mentor assigned yet." message="You can submit a mentor allocation request from the Request Mentor page." />
      ) : (
        <div className="detail-card">
          <h3>{userName(state.mentor)}</h3>
          <dl>
            <div><dt>Designation</dt><dd>{state.mentor.designation || "Faculty Advisor"}</dd></div>
            <div><dt>Department</dt><dd>{state.mentor.department || state.mentor.user?.department || "Not available"}</dd></div>
            <div><dt>Office / Cabin</dt><dd>{state.mentor.officeLocation || "CSED Block"}</dd></div>
            <div><dt>Expertise</dt><dd>{expertiseText}</dd></div>
            <div><dt>Office Hours</dt><dd>{state.mentor.availability || "Not available"}</dd></div>
            <div><dt>Email</dt><dd>{state.mentor.user?.email || "Not available"}</dd></div>
          </dl>
        </div>
      )}
    </section>
  );
}
