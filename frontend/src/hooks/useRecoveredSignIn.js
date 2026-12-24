import { useEffect, useEffectEvent, useRef } from "react";
import { useAuth } from "./useAuth";

const normalize = (email) => email?.trim().toLowerCase();

/**
 * A sign-in that reported an error may turn out to be valid once the session is
 * checked. Pass the attempted email after an uncertain failure, never after a clear
 * rejection, and null before a new attempt;
 * `onRecovered` runs if the session changes to that account.
 */
export default function useRecoveredSignIn(onRecovered) {
	const { user } = useAuth();
	const attemptRef = useRef(null);
	const recover = useEffectEvent(onRecovered);

	useEffect(() => {
		if (!attemptRef.current || normalize(user?.email) !== attemptRef.current)
			return;
		attemptRef.current = null;
		recover();
	}, [user]);

	return (email) => {
		attemptRef.current = normalize(email);
	};
}
