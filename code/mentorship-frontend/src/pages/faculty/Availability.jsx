import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import SuccessMessage from "../../components/SuccessMessage";
import { useAuth } from "../../context/AuthContext";
import { getErrorMessage, getMyMentorProfile, getPayload, updateAvailability } from "../../services/api";

const getTodayDateString = () => new Date().toISOString().split("T")[0];

export default function Availability() {
  const { user } = useAuth();
  const [mentor, setMentor] = useState(null);
  const [availability, setAvailability] = useState("");
  const [officeLocation, setOfficeLocation] = useState("");
  const [expertise, setExpertise] = useState("");
  const [maxCapacity, setMaxCapacity] = useState(15);
  const [slots, setSlots] = useState([]);
  const [newSlot, setNewSlot] = useState(() => ({
    date: getTodayDateString(),
    startTime: "10:00",
    endTime: "10:30",
    venue: "CSED Block"
  }));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const found = getPayload(await getMyMentorProfile());
        setMentor(found || null);
        setAvailability(found?.availability || "");
        setOfficeLocation(found?.officeLocation || "CSED Block");
        setExpertise(Array.isArray(found?.expertise) ? found.expertise.join(", ") : found?.expertise || "");
        setMaxCapacity(found?.maxCapacity || 15);
        setSlots(found?.slots || []);
        if (found?.officeLocation) {
          setNewSlot((prev) => ({ ...prev, venue: found.officeLocation }));
        }
      } catch (err) {
        if (err?.response?.status !== 404) {
          setError(getErrorMessage(err));
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user.id]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      const updated = getPayload(
        await updateAvailability(mentor._id, {
          availability,
          officeLocation,
          expertise: expertise.split(",").map((s) => s.trim()).filter(Boolean),
          maxCapacity: Number(maxCapacity),
          slots
        })
      );
      setMentor(updated);
      setSlots(updated.slots || []);
      setSuccess("Mentor availability, slots, and profile settings updated successfully.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddSlot = () => {
    setError("");
    setSuccess("");
    if (!newSlot.date || !newSlot.startTime || !newSlot.endTime) {
      setError("Please specify date, start time, and end time for the slot.");
      return;
    }
    if (newSlot.endTime <= newSlot.startTime) {
      setError("Slot end time must be later than start time.");
      return;
    }
    setSlots([...slots, { ...newSlot, status: "AVAILABLE" }]);
  };

  const handleRemoveSlot = (index) => {
    setError("");
    setSlots(slots.filter((_, i) => i !== index));
  };

  if (loading) return <Loading />;
  return (
    <section>
      <div className="page-header"><div><p className="eyebrow">Faculty</p><h2>Availability & Consultation Slots</h2></div></div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />
      {!mentor ? <EmptyState title="Mentor profile not found" message="Availability updates require a Mentor document linked to your user account." /> : (
        <div className="split-grid">
          <form className="form panel-form" onSubmit={submit}>
            <label>Office Hours Summary
              <textarea
                rows="3"
                value={availability}
                onChange={(e) => {
                  setError("");
                  setAvailability(e.target.value);
                }}
                placeholder="Monday to Friday, 10 AM to 1 PM"
                required
              />
            </label>
            <label>Office / Cabin Location
              <input
                value={officeLocation}
                onChange={(e) => {
                  setError("");
                  setOfficeLocation(e.target.value);
                }}
              />
            </label>
            <label>Expertise Areas (comma-separated)
              <input
                value={expertise}
                onChange={(e) => {
                  setError("");
                  setExpertise(e.target.value);
                }}
                placeholder="Software Engineering, AI, Systems"
              />
            </label>
            <label>Max Mentee Capacity
              <input
                type="number"
                min="1"
                max="50"
                value={maxCapacity}
                onChange={(e) => {
                  setError("");
                  setMaxCapacity(e.target.value);
                }}
              />
            </label>
            <button type="submit" className="button" disabled={saving}>{saving ? "Updating..." : "Save Availability & Profile"}</button>
          </form>

          <div className="detail-card">
            <h3>Discrete Consultation Slots ({slots.length})</h3>
            <p className="muted">Publish 30-minute consultation windows for conflict-free student booking (click "Save Availability & Profile" after adding).</p>
            <div className="form grid-form" style={{ marginTop: "6px" }}>
              <label>Date
                <input
                  type="date"
                  min={getTodayDateString()}
                  value={newSlot.date}
                  onChange={(e) => {
                    setError("");
                    setNewSlot({ ...newSlot, date: e.target.value });
                  }}
                />
              </label>
              <label>Venue
                <input
                  value={newSlot.venue}
                  onChange={(e) => {
                    setError("");
                    setNewSlot({ ...newSlot, venue: e.target.value });
                  }}
                />
              </label>
              <label>Start Time
                <input
                  type="time"
                  value={newSlot.startTime}
                  onChange={(e) => {
                    setError("");
                    setNewSlot({ ...newSlot, startTime: e.target.value });
                  }}
                />
              </label>
              <label>End Time
                <input
                  type="time"
                  value={newSlot.endTime}
                  onChange={(e) => {
                    setError("");
                    setNewSlot({ ...newSlot, endTime: e.target.value });
                  }}
                />
              </label>
              <button type="button" className="button button-secondary full-field" onClick={handleAddSlot}>
                + Add Slot to List
              </button>
            </div>

            {slots.length > 0 && (
              <div style={{ display: "grid", gap: "8px", marginTop: "12px" }}>
                {slots.map((slot, idx) => (
                  <div key={slot._id || idx} className="button-row" style={{ padding: "8px 12px", border: "1px solid var(--line)", borderRadius: "6px" }}>
                    <span><strong>{slot.date}</strong> · {slot.startTime}–{slot.endTime} ({slot.venue})</span>
                    <div className="button-row">
                      <span className={`status ${slot.status === "AVAILABLE" ? "completed" : "pending"}`}>{slot.status}</span>
                      <button type="button" className="button button-danger button-small" onClick={() => handleRemoveSlot(idx)}>Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
