import { get } from "./api";

export async function getDemo() {
	return get("/demo");
}
