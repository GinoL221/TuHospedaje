import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "../hooks/useAuth";

// Real services against a simulated server that remembers which account the
// cookies belong to, so the page can be compared with the real session.
let cookies;
let failures;

const json = (body, status = 200) =>
	new Response(JSON.stringify(body), { status });
const lost = () => {
	throw new TypeError("Failed to fetch");
};

function Session() {
	const { user, sessionStatus, login, register, logout } = useAuth();
	const attempt = (action) => () => action().catch(() => {});
	return (
		<>
			<p data-testid="session">
				{sessionStatus} {user?.email ?? "nobody"}
			</p>
			<button onClick={attempt(() => login("ana@x.com", "p"))}>Ana</button>
			<button onClick={attempt(() => login("beto@x.com", "p"))}>Beto</button>
			<button onClick={attempt(() => register("B", "X", "beto@x.com", "p"))}>
				Register Beto
			</button>
			<button onClick={attempt(() => logout())}>Logout</button>
		</>
	);
}

const expectSession = (text) =>
	waitFor(() => expect(screen.getByTestId("session")).toHaveTextContent(text));

// Signs in as Ana unless the visit starts anonymous.
async function start({ anonymous = false } = {}) {
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<AuthProvider>
				<Session />
			</AuthProvider>
		</MemoryRouter>,
	);
	await expectSession("unauthenticated nobody");
	if (!anonymous) {
		await user.click(screen.getByRole("button", { name: "Ana" }));
		await expectSession("authenticated ana@x.com");
	}
	return user;
}

beforeEach(() => {
	cookies = null;
	failures = {};
	document.cookie = "XSRF-TOKEN=test; path=/";
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url, { body }) => {
			const path = new URL(url, window.location.href).pathname;
			const step = path.split("/").pop();
			const fail = failures[step];
			delete failures[step];
			if (fail?.before) return fail.before();
			if (step === "login" || step === "register")
				cookies = JSON.parse(body).email;
			if (fail?.after) return fail.after();
			if (step === "me" && !cookies) return json({}, 401);
			if (step === "refresh") return json({}, 401);
			return json(step === "csrf" ? {} : { email: cookies });
		}),
	);
});

afterEach(() => {
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe("sign-in whose result is uncertain", () => {
	it.each([
		["Beto", "its CSRF step fails", { csrf: { after: lost } }],
		[
			"Beto",
			"its CSRF step is refused",
			{ csrf: { after: () => json({}, 403) } },
		],
		["Beto", "its answer is lost", { login: { after: lost } }],
		["Beto", "it answers 503", { login: { after: () => json({}, 503) } }],
		["Register Beto", "its CSRF step fails", { csrf: { after: lost } }],
		["Register Beto", "its answer is lost", { register: { after: lost } }],
	])("%s: shows the real account when %s", async (button, _, failure) => {
		const user = await start();
		failures = failure;
		await user.click(screen.getByRole("button", { name: button }));

		await expectSession("authenticated beto@x.com");
		expect(cookies).toBe("beto@x.com");
	});

	it("recognizes an anonymous guest whose sign-in was saved", async () => {
		const user = await start({ anonymous: true });
		failures = { csrf: { after: lost } };
		await user.click(screen.getByRole("button", { name: "Ana" }));

		await expectSession("authenticated ana@x.com");
	});

	it("keeps the current account when the sign-in never reached the server", async () => {
		const user = await start();
		failures = { login: { before: lost } };
		await user.click(screen.getByRole("button", { name: "Beto" }));

		await waitFor(() => expect(failures).toEqual({}));
		await expectSession("authenticated ana@x.com");
	});

	it("shows no account while the real one cannot be checked", async () => {
		const user = await start();
		failures = { csrf: { after: lost }, me: { before: lost } };
		await user.click(screen.getByRole("button", { name: "Beto" }));

		await expectSession("unavailable nobody");
	});

	it("does not touch the session when the server refuses the credentials", async () => {
		const user = await start();
		failures = { login: { before: () => json({ error: "No" }, 401) } };
		const before = fetch.mock.calls.length;
		await user.click(screen.getByRole("button", { name: "Beto" }));
		await act(async () => {});

		expect(screen.getByTestId("session")).toHaveTextContent(
			"authenticated ana@x.com",
		);
		expect(fetch.mock.calls.length).toBe(before + 1);
	});

	// The uncertain sign-in leaves its check to the action queued behind it.
	it.each([
		["Ana", "401", { before: () => json({}, 401) }],
		["Register Beto", "409", { before: () => json({}, 409) }],
		["Logout", "403", { before: () => json({}, 403) }],
		["Logout", "503", { before: () => json({}, 503) }],
	])("checks the account when a queued %s gets %s", async (next, _, second) => {
		const user = await start();
		let answer;
		const held = new Promise((resolve) => {
			answer = resolve;
		});
		// The next request of the same kind takes the second failure.
		const step = { Ana: "login", "Register Beto": "register" }[next];
		failures = {
			[step ?? "logout"]: second,
			login: {
				before: async () => {
					if (step === "login") failures.login = second;
					await held;
					cookies = "beto@x.com";
					return lost();
				},
			},
		};
		await user.click(screen.getByRole("button", { name: "Beto" }));
		await user.click(screen.getByRole("button", { name: next }));
		await act(async () => answer());

		await expectSession("authenticated beto@x.com");
	});
});
