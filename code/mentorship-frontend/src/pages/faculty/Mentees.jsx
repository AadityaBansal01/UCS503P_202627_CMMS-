import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import SuccessMessage from "../../components/SuccessMessage";
import { useAuth } from "../../context/AuthContext";
import {
  approveMentorRequest,
  formatDateTime,
  getErrorMessage,
  getMyMentees,
  getPayload,
  getPendingRequests,
  getStudents,
  userName
} from "../../services/api";

export default function Mentees() {
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true, error: "", mentees: [], pending: [] });
  const [success, setSuccess] = useState("");
  const [approvingId, setApprovingId] = useState("");

  const load = async () => {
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
    let pending = [];
    try {
      pending = getPayload(await getPendingRequests()) || [];
    } catch {
      pending = [];
    }
    setState({ loading: false, error: "", mentees, pending });
  };

  useEffect(() => {
    load().catch((err) => {
      setState((prev) => ({ ...prev, loading: false, error: getErrorMessage(err) }));
    });
  }, [user.id, user.email]);

  const handleApprove = async (assignmentId) => {
    setSuccess("");
    setState((prev) => ({ ...prev, error: "" }));
    setApprovingId(assignmentId);
    try {
      await approveMentorRequest(assignmentId);
      setSuccess("Student mentor request approved and added to your advisee cohort.");
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: getErrorMessage(err) }));
    } finally {
      setApprovingId("");
    }
  };

  if (state.loading) return <Loading />;
  return (
    <section>
      <div className="page-header"><div><p className="eyebrow">Faculty</p><h2>My Mentees & Allocation Requests</h2></div></div>
      <ErrorMessage message={state.error} />
      <SuccessMessage message={success} />

      {state.pending.length > 0 && (
        <div style={{ marginBottom: "28px" }}>
          <h3 style={{ marginBottom: "12px" }}>Pending Student Allocation Requests ({state.pending.length})</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Requested On</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {state.pending.map((req) => (
                  <tr key={req._id}>
                    <td>{userName(req.studentId)}</td>
                    <td>{req.studentId?.email || "N/A"}</td>
                    <td>{req.studentId?.department || req.department || "N/A"}</td>
                    <td>{formatDateTime(req.createdAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="button button-small"
                        onClick={() => handleApprove(req._id)}
                        disabled={approvingId === req._id}
                      >
                        {approvingId === req._id ? "Approving..." : "Approve Request"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <h3 style={{ marginBottom: "12px" }}>Active Advisee Roster ({state.mentees.length})</h3>
      {state.mentees.length === 0 ? <EmptyState title="No mentees found" message="Assigned students will appear here." /> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Roll Number</th>
                <th>Email</th>
                <th>Department</th>
                <th>Semester</th>
                <th>Focus Area</th>
              </tr>
            </thead>
            <tbody>
              {state.mentees.map((student) => (
                <tr key={student._id}>
                  <td>{userName(student)}</td>
                  <td>{student.rollNumber || "N/A"}</td>
                  <td>{student.user?.email || "N/A"}</td>
                  <td>{student.department || student.user?.department || "N/A"}</td>
                  <td>{student.semester || "N/A"}</td>
                  <td>{student.focusArea || "General CSE"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
