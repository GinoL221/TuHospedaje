import { useState } from "react";
import fallbackImage from "../assets/images/lodging-fallback.svg";

function ImageForSource({ src, ...props }) {
	const [failed, setFailed] = useState(false);
	const showFallback = !src || failed;

	return (
		<img
			{...props}
			src={showFallback ? fallbackImage : src}
			onError={showFallback ? undefined : () => setFailed(true)}
		/>
	);
}

export default function LodgingImage({ src, ...props }) {
	return <ImageForSource key={src} src={src} {...props} />;
}
