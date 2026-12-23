// All tabs of one browser share the session cookies, so a sign-in or sign-out in
// one tab also changes the account behind the others. This channel tells them.
// The message carries no account data: each tab asks the server again.
const CHANNEL_NAME = "tuhospedaje-session";

let channel = null;

export function onSessionChangeInOtherTab(listener) {
	if (typeof BroadcastChannel === "undefined") return () => {};
	let current;
	try {
		current = new BroadcastChannel(CHANNEL_NAME);
	} catch {
		// A browser may refuse it (for example, blocked storage): the app must
		// still work, only without telling other tabs.
		return () => {};
	}
	current.onmessage = () => listener();
	channel = current;
	return () => {
		current.close();
		if (channel === current) channel = null;
	};
}

// Sent through the listening channel, which never receives its own messages.
export function announceSessionChange() {
	channel?.postMessage("changed");
}
