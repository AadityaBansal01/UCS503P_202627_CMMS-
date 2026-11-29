import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("mentorshipToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && window.location.pathname !== "/login") {
      localStorage.removeItem("mentorshipToken");
      localStorage.removeItem("mentorshipUser");
      window.location.replace("/login");
    }
    return Promise.reject(error);
  },
);

export const getPayload = (response) => response.data?.data ?? response.data;

export const getErrorMessage = (error) => {
  const status = error?.response?.status;
  const message = error?.response?.data?.message || error?.message;

  if (status === 401) return message || "Session expired or invalid credentials.";
  if (status === 403) return message || "Access denied: insufficient permissions.";
  if (status === 404) return message || "Requested data was not found.";
  if (status === 409) return message || "Conflict: this operation cannot be completed.";
  if (status >= 500) return message || "Server error. Please try again later.";
  if (status >= 400) return message || "Request failed. Please check the entered details.";
  return message || "Network error. Please make sure the backend is running.";
};

export const loginUser = (credentials) => api.post("/users/login", credentials);
export const registerUser = (user) => api.post("/users", user);
export const getUserProfile = () => api.get("/users/profile");
export const createStudent = (student) => api.post("/students", student);
export const createMentor = (mentor) => api.post("/mentors", mentor);

export const getMyStudentProfile = () => api.get("/students/me");
export const getMyMentorProfile = () => api.get("/mentors/me");
export const getMyMentor = () => api.get("/students/my-mentor");
export const getMyMentees = () => api.get("/mentors/my-mentees");

export const getUsers = () => api.get("/users");
export const getStudents = () => api.get("/students");
export const getMentors = () => api.get("/mentors");
export const getMeetings = () => api.get("/meetings");
export const getFeedback = () => api.get("/feedback");
export const getAssignments = () => api.get("/assignments");
export const getNotes = () => api.get("/notes");

export const getAssignedMentor = (studentId) => api.get(`/students/${studentId}/mentor`);
export const getStudentMeetings = (studentId) => api.get(`/students/${studentId}/meetings`);
export const updateStudentFocus = (studentId, payload) => api.put(`/students/${studentId}/focus`, payload);
export const getMentorMentees = (mentorId) => api.get(`/mentors/${mentorId}/mentees`);
export const getMentorFeedback = (mentorId) => api.get(`/feedback/mentor/${mentorId}`);

export const requestMentorAllocation = (payload) => api.post("/assignments/request", payload);
export const getPendingRequests = () => api.get("/assignments/pending");
export const approveMentorRequest = (assignmentId, payload = {}) =>
  api.put(`/assignments/${assignmentId}/approve`, payload);
export const batchAllocate = () => api.post("/assignments/batch");
export const createAssignment = (payload) => api.post("/assignments", payload);

export const bookMeeting = (payload) => api.post("/meetings", payload);
export const updateAvailability = (mentorId, payload) =>
  typeof payload === "string"
    ? api.put(`/mentors/${mentorId}/availability`, { availability: payload })
    : api.put(`/mentors/${mentorId}/availability`, payload);
export const addNote = (payload) => api.post("/notes", payload);
export const getMeetingNotes = (meetingId) => api.get(`/notes/meeting/${meetingId}`);
export const getDepartmentSummary = () => api.get("/assignments/summary");
export const reassignStudent = (assignmentId, facultyId, reason = "") =>
  api.put(`/assignments/${assignmentId}/reassign`, { facultyId, reason });
export const cancelMeeting = (meetingId, payload = {}) => api.put(`/meetings/${meetingId}/cancel`, payload);
export const updateMeetingStatus = (meetingId, status) => api.put(`/meetings/${meetingId}/status`, { status });
export const updateMeetingNotes = (meetingId, notes, extra = {}) =>
  api.put(`/meetings/${meetingId}/notes`, { notes, ...extra });
export const submitFeedback = (payload) => api.post("/feedback", payload);
export const seedDemoData = (force = false) => api.post("/seed", { force });
export const runVerificationSuite = () => api.post("/test-runner");

export const entityId = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value._id || value.id || "";
};

export const userName = (value, fallback = "Not available") => {
  if (!value) return fallback;
  if (typeof value === "string") return value;
  const user = value.user || value;
  return user.name || user.email || fallback;
};

export const formatDateTime = (value) => {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};
