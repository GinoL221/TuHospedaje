import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
	LayoutDashboard,
	Building2,
	Tag,
	Star,
	ShieldCheck,
	Users,
	LogOut,
	Home,
	CalendarCheck,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import AdminDashboard from "./AdminDashboard";
import AdminLodgings from "./AdminLodgings";
import AdminCategories from "./AdminCategories";
import AdminFeatures from "./AdminFeatures";
import AdminUsers from "./AdminUsers";
import AdminPolicies from "./AdminPolicies";
import AdminReservations from "./AdminReservations";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import "./Admin.css";

const NAV_ITEMS = [
	{ key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
	{ key: "lodgings", label: "Alojamientos", icon: Building2 },
	{ key: "categories", label: "Categorías", icon: Tag },
	{ key: "features", label: "Características", icon: Star },
	{ key: "policies", label: "Políticas", icon: ShieldCheck },
	{ key: "users", label: "Usuarios", icon: Users },
	{ key: "reservations", label: "Reservas", icon: CalendarCheck },
];

export default function Admin() {
	useDocumentTitle("Panel de administración");
	const { user, logout, logoutError } = useAuth();
	const navigate = useNavigate();
	const [tab, setTab] = useState("dashboard");
	const [isMobile, setIsMobile] = useState(false);
	const mobileHeadingRef = useRef(null);

	useEffect(() => {
		const check = () => {
			const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
			setIsMobile(isTouch && window.innerWidth <= 1024);
		};
		check();
		window.addEventListener("resize", check);
		return () => window.removeEventListener("resize", check);
	}, []);

	// Focus the heading so a screen reader announces the unavailable state
	// immediately when this route is opened directly (deep link/refresh).
	useEffect(() => {
		if (isMobile) mobileHeadingRef.current?.focus();
	}, [isMobile]);

	async function handleLogout() {
		try {
			await logout();
		} catch {
			// The provider keeps the message shown in the top bar.
		}
	}

	if (isMobile) {
		return (
			<main className="admin-mobile-block">
				<div role="status">
					<h1 tabIndex={-1} ref={mobileHeadingRef}>
						Panel no disponible en móvil
					</h1>
					<p>Accedé desde una computadora.</p>
				</div>
			</main>
		);
	}

	return (
		<div className="admin-shell">
			<aside className="admin-sidebar">
				<div className="admin-sidebar-brand">
					<span className="admin-sidebar-brand-text">TuHospedaje</span>
					<span className="admin-sidebar-brand-sub">Admin</span>
				</div>
				<nav className="admin-nav">
					{NAV_ITEMS.map(({ key, label, icon: Icon }) => (
						<button
							key={key}
							className={"admin-nav-item" + (tab === key ? " active" : "")}
							data-testid={`admin-nav-${key}`}
							onClick={() => setTab(key)}
							title={label}
							aria-label={label}
							aria-current={tab === key ? "page" : undefined}
						>
							<Icon size={18} />
							<span>{label}</span>
						</button>
					))}
				</nav>
			</aside>

			<div className="admin-main">
				<div className="admin-topbar">
					<h1 className="admin-topbar-title">Panel de Administración</h1>
					<div className="admin-topbar-user">
						{logoutError && (
							<p role="alert" className="admin-topbar-error">
								{logoutError}
							</p>
						)}
						<button className="admin-btn-logout" onClick={() => navigate("/")}>
							<Home size={16} />
							Ir al inicio
						</button>
						<span className="admin-topbar-name">{user?.firstName}</span>
						<button className="admin-btn-logout" onClick={handleLogout}>
							<LogOut size={16} />
							Salir
						</button>
					</div>
				</div>

				<main className="admin-content">
					{tab === "dashboard" && <AdminDashboard onTabChange={setTab} />}
					{tab === "lodgings" && <AdminLodgings />}
					{tab === "categories" && <AdminCategories />}
					{tab === "features" && <AdminFeatures />}
					{tab === "policies" && <AdminPolicies />}
					{tab === "users" && <AdminUsers />}
					{tab === "reservations" && <AdminReservations />}
				</main>
			</div>
		</div>
	);
}
