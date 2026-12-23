import { useState } from "react";
import "./UserAvatar.css";

function AvatarContent({ user, className, size, imageUrl, label }) {
	const [failed, setFailed] = useState(false);
	const initials = [user.firstName, user.lastName]
		.map((name) => Array.from(name?.trim() || "")[0] || "")
		.join("")
		.toLocaleUpperCase();

	if (imageUrl && !failed) {
		return (
			<img
				src={imageUrl}
				alt={label}
				className={className}
				width={size}
				height={size}
				onError={() => setFailed(true)}
			/>
		);
	}

	return (
		<span
			role="img"
			aria-label={label}
			className={`${className} user-avatar-initials`}
		>
			{initials}
		</span>
	);
}

export default function UserAvatar({
	user,
	className,
	size,
	label = user.firstName,
}) {
	let imageUrl = user.imageUrl?.trim() || "";
	try {
		const hostname = new URL(imageUrl, window.location.href).hostname.replace(
			/\.$/,
			"",
		);
		if (hostname === "ui-avatars.com" || hostname.endsWith(".ui-avatars.com")) {
			imageUrl = "";
		}
	} catch {
		// Let an invalid custom URL fail once and fall back to initials.
	}
	return (
		<AvatarContent
			key={imageUrl}
			user={user}
			className={className}
			size={size}
			imageUrl={imageUrl}
			label={label}
		/>
	);
}
