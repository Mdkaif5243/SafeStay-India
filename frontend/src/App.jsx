import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, getHomeRouteForRole, useAuth } from "./context/AuthContext";
import { LanguageProvider } from "./context/LanguageContext";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import GovCheckinPage from "./pages/GovCheckinPage";
import TouristPage from "./pages/TouristPage";
import PoliceCommandPage from "./pages/PoliceCommandPage";

function RootRedirect() {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getHomeRouteForRole(user.role)} replace />;
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-slate-950 text-slate-100">
            <Navbar />
            <main>
              <Routes>
                <Route path="/" element={<RootRedirect />} />
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/gov"
                  element={
                    <ProtectedRoute allowedRoles={["FRRO_ISSUER", "HOTEL_ISSUER"]}>
                      <GovCheckinPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tourist"
                  element={
                    <ProtectedRoute allowedRoles={["TOURIST"]}>
                      <TouristPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/police"
                  element={
                    <ProtectedRoute allowedRoles={["OFFICER", "FRRO_ISSUER"]}>
                      <PoliceCommandPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
