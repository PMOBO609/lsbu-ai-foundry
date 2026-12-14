import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";

// the prototype is a single static page, so it uses #/ links that work without a server
const Router = import.meta.env.MODE === "prototype" ? HashRouter : BrowserRouter;
import "./index.css";
import { AuthProvider, useAuth } from "./lib/auth.jsx";
import { Spinner, ToastProvider } from "./components/ui.jsx";
import Layout from "./components/Layout.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import SubmitOpportunity from "./pages/SubmitOpportunity.jsx";
import MyRequests from "./pages/MyRequests.jsx";
import Opportunities from "./pages/Opportunities.jsx";
import OpportunityDetail from "./pages/OpportunityDetail.jsx";
import Projects from "./pages/Projects.jsx";
import ProjectDetail from "./pages/ProjectDetail.jsx";
import Benefits from "./pages/Benefits.jsx";
import Reports from "./pages/Reports.jsx";
import Notifications from "./pages/Notifications.jsx";
import Users from "./pages/Users.jsx";
import NotFound from "./pages/NotFound.jsx";

// Only lets signed-in users with the right role see a page
function Protected({ roles, children }) {
  const { user } = useAuth();
  if (user === undefined) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <NotFound message="You don't have permission to view this page." />;
  return children;
}

const STAFF = ["engineer", "admin"];

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="submit" element={<SubmitOpportunity />} />
        <Route path="opportunities/:id/edit" element={<SubmitOpportunity editMode />} />
        <Route path="my-requests" element={<MyRequests />} />
        <Route path="opportunities" element={<Protected roles={STAFF}><Opportunities /></Protected>} />
        <Route path="opportunities/:id" element={<OpportunityDetail />} />
        <Route path="projects" element={<Protected roles={STAFF}><Projects /></Protected>} />
        <Route path="projects/:id" element={<Protected roles={STAFF}><ProjectDetail /></Protected>} />
        <Route path="benefits" element={<Protected roles={STAFF}><Benefits /></Protected>} />
        <Route path="reports" element={<Protected roles={STAFF}><Reports /></Protected>} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="admin/users" element={<Protected roles={["admin"]}><Users /></Protected>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Router>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </Router>
  </React.StrictMode>
);
