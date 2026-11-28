import { Link, useLocation, useNavigate } from "react-router-dom";
import { ShieldCheck, Globe, LogOut, UserCheck, Compass, Radio } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";

const ROLE_BADGE_COLORS = {
  FRRO_ISSUER: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  HOTEL_ISSUER: "bg-teal-500/15 text-teal-300 border-teal-500/40",
  OFFICER: "bg-sky-500/15 text-sky-300 border-sky-500/40",
  TOURIST: "bg-amber-500/15 text-amber-300 border-amber-500/40",
};

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { lang, toggleLanguage, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const navLinkClass = (path) =>
    `flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
      location.pathname === path
        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
        : "text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-slate-950 shadow-lg shadow-emerald-500/20">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white">
                {t("brandName")}
              </span>
              <span className="hidden rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 sm:inline-block">
                GovTech EVM
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-400 md:block">
              {t("brandTagline")}
            </p>
          </div>
        </Link>

        {isAuthenticated && (
          <nav className="flex items-center gap-1.5">
            {(user.role === "FRRO_ISSUER" || user.role === "HOTEL_ISSUER") && (
              <Link to="/gov" className={navLinkClass("/gov")}>
                <UserCheck className="h-3.5 w-3.5" />
                <span>{t("navGov")}</span>
              </Link>
            )}
            {user.role === "TOURIST" && (
              <Link to="/tourist" className={navLinkClass("/tourist")}>
                <Compass className="h-3.5 w-3.5" />
                <span>{t("navTourist")}</span>
              </Link>
            )}
            {user.role === "OFFICER" && (
              <Link to="/police" className={navLinkClass("/police")}>
                <Radio className="h-3.5 w-3.5" />
                <span>{t("navPolice")}</span>
              </Link>
            )}
          </nav>
        )}

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
            title="Toggle English / Hindi"
          >
            <Globe className="h-3.5 w-3.5 text-emerald-400" />
            <span>{lang === "en" ? "EN / हिन्दी" : "हिन्दी / EN"}</span>
          </button>

          {isAuthenticated && user && (
            <>
              <div className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 sm:flex">
                <span className="max-w-[140px] truncate text-xs font-medium text-slate-200">
                  {user.name}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${
                    ROLE_BADGE_COLORS[user.role] || "bg-slate-800 text-slate-300"
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("logout")}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
