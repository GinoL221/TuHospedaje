import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import useDemo from "../../hooks/useDemo";
import UserProfileModal from "../UserProfileModal/UserProfileModal";
import UserAvatar from "../UserAvatar";

import logo from "../../assets/images/TuHospedaje_Isologotipo.png";

export default function Header() {
	const { user, sessionStatus, logout, logoutError } = useAuth();
	const demo = useDemo();
	const [menuOpen, setMenuOpen] = useState(false);
	const [profileModalOpen, setProfileModalOpen] = useState(false);
	const headerRef = useRef(null);
	const menuButtonRef = useRef(null);

	useEffect(() => {
		if (!menuOpen) return undefined;

		const isBlockedByModal = (event) =>
			event.defaultPrevented ||
			profileModalOpen ||
			Boolean(document.querySelector("dialog[open]"));

		const handleKeyDown = (event) => {
			if (event.key !== "Escape" || isBlockedByModal(event)) return;
			setMenuOpen(false);
			menuButtonRef.current?.focus();
		};

		const handlePointerDown = (event) => {
			if (isBlockedByModal(event)) return;
			if (headerRef.current && !headerRef.current.contains(event.target)) {
				setMenuOpen(false);
			}
		};

		document.addEventListener("keydown", handleKeyDown);
		document.addEventListener("pointerdown", handlePointerDown);

		return () => {
			document.removeEventListener("keydown", handleKeyDown);
			document.removeEventListener("pointerdown", handlePointerDown);
		};
	}, [menuOpen, profileModalOpen]);

	useLayoutEffect(() => {
		const header = headerRef.current;
		if (!header) return undefined;

		const publishClearance = () => {
			const height = Math.ceil(header.getBoundingClientRect().height);
			if (!height) return;
			document.documentElement.style.setProperty(
				"--site-header-height",
				`${height}px`,
			);
			document.documentElement.style.setProperty(
				"--site-scroll-clearance",
				`calc(${height}px + var(--site-scroll-gap))`,
			);
		};

		publishClearance();
		const observer =
			typeof ResizeObserver === "undefined"
				? null
				: new ResizeObserver(publishClearance);
		observer?.observe(header);

		return () => {
			observer?.disconnect();
			document.documentElement.style.removeProperty("--site-header-height");
			document.documentElement.style.removeProperty("--site-scroll-clearance");
		};
	}, [menuOpen]);

	const avatar = user && (
		<UserAvatar user={user} className="avatar" size={36} />
	);

	return (
		<header ref={headerRef} className="site-header">
			<nav className="page-container">
				<div className="logo-container">
					<Link to="/" className="brand-link">
						<img
							src={logo}
							alt="TuHospedaje — Inicio"
							className="logo"
							width="451"
							height="253"
						/>
					</Link>
					<Link to="/" className="tagline">
						Encontrá tu próxima estadía
					</Link>
				</div>
				<button
					ref={menuButtonRef}
					type="button"
					className="hamburger-btn"
					onClick={() => setMenuOpen((prev) => !prev)}
					aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
					aria-expanded={menuOpen}
					aria-controls="mobile-navigation"
				>
					{menuOpen ? <X size={24} /> : <Menu size={24} />}
				</button>
				<div
					id="mobile-navigation"
					className={`nav-links${menuOpen ? " nav-links--open" : ""}`}
				>
					{logoutError && <p role="alert">{logoutError}</p>}
					{sessionStatus === "loading" || sessionStatus === "unavailable" ? (
						<span>
							{sessionStatus === "loading"
								? "Verificando sesión…"
								: "Falta verificar tu sesión."}
						</span>
					) : user ? (
						<>
							{user.role === "ADMIN" ? (
								<Link
									to="/admin"
									className="header-profile-btn"
									aria-label="Panel de administración"
									onClick={() => setMenuOpen(false)}
								>
									{avatar}
								</Link>
							) : (
								<button
									type="button"
									className="header-profile-btn"
									onClick={() => {
										setProfileModalOpen(true);
										setMenuOpen(false);
									}}
									aria-label={`Ver perfil de ${user.firstName}`}
								>
									{avatar}
								</button>
							)}
							{user.role === "ADMIN" ? (
								<Link
									to="/administración"
									className="nav-link nav-username"
									onClick={() => setMenuOpen(false)}
								>
									{user.firstName}
								</Link>
							) : (
								<span className="nav-username">{user.firstName}</span>
							)}
							<button
								type="button"
								className="nav-link header-profile-link-btn"
								onClick={() => {
									setProfileModalOpen(true);
									setMenuOpen(false);
								}}
							>
								Mi perfil
							</button>
							<NavLink
								to="/favorites"
								className="nav-link"
								onClick={() => setMenuOpen(false)}
							>
								Favoritos
							</NavLink>
							<NavLink
								to="/my-reservations"
								className="nav-link"
								onClick={() => setMenuOpen(false)}
							>
								Mis reservas
							</NavLink>
							{user.role === "ADMIN" && (
								<NavLink
									to="/administración"
									className="nav-link"
									onClick={() => setMenuOpen(false)}
								>
									Administración
								</NavLink>
							)}
							<button
								onClick={() => {
									logout().catch(() => {});
									setMenuOpen(false);
								}}
								className="btn-logout"
							>
								Cerrar sesión
							</button>
						</>
					) : (
						<>
							<NavLink to="/login" onClick={() => setMenuOpen(false)}>
								Iniciar sesión
							</NavLink>
							{!demo && (
								<NavLink
									to="/register"
									className="btn-secondary header-register-cta"
									onClick={() => setMenuOpen(false)}
								>
									Crear cuenta
								</NavLink>
							)}
						</>
					)}
				</div>
			</nav>
			{profileModalOpen && (
				<UserProfileModal
					user={user}
					onClose={() => setProfileModalOpen(false)}
				/>
			)}
		</header>
	);
}
