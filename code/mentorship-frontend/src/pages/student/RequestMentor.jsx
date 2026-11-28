import { useEffect, useState } from "react";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import SuccessMessage from "../../components/SuccessMessage";
import { useAuth } from "../../context/AuthContext";
import {
  entityId,
  formatDateTime,
  getAssignments,
  getErrorMessage,
  getMentors,
  getPayload,
  requestMentorAllocation,
  userName
} from "../../services/api";

export default function RequestMentor() {
  const { user } = useAuth();
  const [mentors, setMentors] = useState([]);
  const [selectedFaculty, setSelectedFaculty] = useState("");
  const [myRequests, setMyRequests] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = async () => {
    const [mentorsRes, assignmentsRes] = await Promise.all([getMentors(), getAssignments()]);
    const allMentors = getPayload(mentorsRes);
    const deptMentors = allMentors.filter(
      (m) => !user.department || (m.department || m.user?.department) === user.department
    );
    setMentors(deptMentors.length > 0 ? deptMentors : allMentors);
    const allAssignments = getPayload(assignmentsRes);
    setMyRequests(allAssignments.filter((a) => entityId(a.studentId) === user.id));
  };

  useEffect(() => {
    loadData()
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setInitialLoading(false));
  }, [user.id]);

  const handleRequest = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const payload = { studentId: user.id };
      if (selectedFaculty) payload.facultyId = selectedFaculty;
      await requestMentorAllocation(payload);
      setSuccess("Mentor allocation request submitted successfully.");
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) return <Loading />;

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Student</p>
          <h2>Request Mentor</h2>
          <p className="muted">Submit an intra-departmental mentor allocation request for your account.</p>
        </div>
      </div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />
      <form className="form panel-form" onSubmit={handleRequest} style={{ marginBottom: "22px" }}>
        <p>Requesting as <strong>{user.name}</strong> ({user.department || "Department not set"}).</p>
        <label>
          Preferred Faculty Advisor (Optional — leave blank for automatic department matching)
          <select value={selectedFaculty} onChange={(e) => setSelectedFaculty(e.target.value)}>
            <option value="">Any Available Department Mentor</option>
            {mentors.map((m) => (
              <option key={m._id} value={entityId(m.user)}>
                {userName(m)} · {Array.isArray(m.expertise) ? m.expertise.join(", ") : m.expertise || m.department} ({m.currentMenteeCount ?? 0}/{m.maxCapacity ?? 15} mentees)
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="button" disabled={loading}>
          {loading ? "Submitting..." : "Submit Mentor Allocation Request"}
        </button>
      </form>

      {myRequests.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date Submitted</th>
                <th>Preferred / Assigned Faculty</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {myRequests.map((req) => (
                <tr key={req._id}>
                  <td>{formatDateTime(req.dateAssigned || req.createdAt)}</td>
                  <td>{userName(req.facultyId, "Awaiting Department Allocation")}</td>
                  <td><span className={`status ${req.status}`}>{req.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
