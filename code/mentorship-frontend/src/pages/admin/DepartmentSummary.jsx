import { useEffect, useState } from "react";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import StatCard from "../../components/StatCard";
import { getDepartmentSummary, getErrorMessage, getPayload } from "../../services/api";

const pairingStats = [
  ["totalStudents", "Total Students", "blue"],
  ["totalFaculty", "Total Faculty", "green"],
  ["totalAssignments", "Total Assignments", "gold"],
  ["activeAssignments", "Active Pairings", "blue"],
  ["pendingAssignments", "Pending Requests", "gold"],
  ["reassignedStudents", "Reassigned Students", "gold"],
];

const meetingFeedbackStats = [
  ["totalMeetings", "Total Meetings", "green"],
  ["scheduledMeetings", "Scheduled Meetings", "blue"],
  ["completedMeetings", "Completed Meetings", "green"],
  ["cancelledMeetings", "Cancelled Meetings", "red"],
  ["averageRating", "Avg Feedback Score", "green"],
  ["totalFeedbacks", "Total Reviews", "blue"],
];

export default function DepartmentSummary({ compact = false }) {
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getDepartmentSummary()
      .then((response) => setSummary(getPayload(response)))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  const workloads = Array.isArray(summary.workloadDistribution) ? summary.workloadDistribution : [];

  return (
    <section>
      {!compact && <div className="page-header"><div><p className="eyebrow">Admin</p><h2>Department Summary</h2></div></div>}
      <ErrorMessage message={error} />

      <div style={{ marginBottom: "24px" }}>
        <h3 style={{ marginBottom: "12px" }}>Pairings & Roster Overview</h3>
        <div className="stats-grid">
          {pairingStats.map(([key, label, tone]) => (
            <StatCard key={key} label={label} value={summary[key] ?? 0} tone={tone} />
          ))}
        </div>
      </div>

      <div style={{ marginBottom: "24px" }}>
        <h3 style={{ marginBottom: "12px" }}>Meetings & Feedback Telemetry</h3>
        <div className="stats-grid">
          {meetingFeedbackStats.map(([key, label, tone]) => (
            <StatCard
              key={key}
              label={label}
              value={key === "averageRating" && summary[key] ? `${summary[key]} ★` : summary[key] ?? 0}
              tone={tone}
            />
          ))}
        </div>
      </div>

      {workloads.length > 0 && (
        <div>
          <h3 style={{ marginBottom: "12px" }}>Faculty Advising Workload Distribution</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Faculty Mentor</th>
                  <th>Department</th>
                  <th>Assigned Mentees</th>
                  <th>Max Capacity</th>
                  <th>Utilization</th>
                </tr>
              </thead>
              <tbody>
                {workloads.map((w) => {
                  const pct = Math.min(100, Math.round(((w.currentMenteeCount || 0) / (w.maxCapacity || 15)) * 100));
                  return (
                    <tr key={w.mentorId}>
                      <td><strong>{w.name}</strong></td>
                      <td>{w.department}</td>
                      <td>{w.currentMenteeCount}</td>
                      <td>{w.maxCapacity}</td>
                      <td>
                        <span className={`status ${pct >= 90 ? "cancelled" : pct >= 50 ? "scheduled" : "completed"}`}>
                          {pct}% ({w.currentMenteeCount}/{w.maxCapacity})
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
