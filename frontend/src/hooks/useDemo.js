import { useEffect, useState } from "react";
import { getDemo } from "../services/demoService";

// It does not change while the app is open, so one answer serves every page. A
// failure is not kept: the next page asks again.
let answer = null;

export function forgetDemo() {
	answer = null;
}

/** The shared accounts of the public demo, or null anywhere else. */
export default function useDemo() {
	const [demo, setDemo] = useState(null);

	useEffect(() => {
		let active = true;
		answer ??= getDemo();
		answer.then(
			(data) => {
				if (active && data?.enabled === true && data.guest && data.admin)
					setDemo(data);
			},
			() => forgetDemo(),
		);
		return () => {
			active = false;
		};
	}, []);

	return demo;
}
