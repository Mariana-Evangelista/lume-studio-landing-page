import { t as __exportAll } from "./rolldown-runtime_D3KUYPsf.mjs";
import { a as buildPreviewCookie, d as SANITY_PREVIEW_PATH, n as isPreviewSecretMatch, o as createPreviewSession, r as isPreviewRequestAllowed, t as getPreviewSecret } from "./secret_BOwf4lqZ.mjs";
// src/sanity/preview/path.ts
var UNSAFE_PATH_CHARACTERS = /* @__PURE__ */ new Set([
	"\\",
	"?",
	"#"
]);
function hasUnsafePathCharacter(value) {
	for (const character of value) {
		const codePoint = character.codePointAt(0) ?? 0;
		if (codePoint < 32 || codePoint === 127) return true;
		if (UNSAFE_PATH_CHARACTERS.has(character)) return true;
	}
	return false;
}
function resolvePreviewPathname(pathname) {
	if (typeof pathname !== "string") return null;
	const candidate = pathname.trim();
	if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;
	if (hasUnsafePathCharacter(candidate)) return null;
	if (candidate === "/preview" || candidate.startsWith(`/preview/`)) return candidate;
	if (candidate === "/") return SANITY_PREVIEW_PATH;
	return `${SANITY_PREVIEW_PATH}${candidate}`;
}
// src/pages/preview/enable.ts
var enable_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var NO_STORE_HEADERS = {
	"Cache-Control": "no-store",
	"X-Robots-Tag": "noindex"
};
function notFound() {
	return new Response(null, {
		status: 404,
		headers: NO_STORE_HEADERS
	});
}
var GET = ({ request }) => {
	const previewSecret = getPreviewSecret();
	const url = new URL(request.url);
	const target = resolvePreviewPathname(url.searchParams.get("sanity-preview-pathname"));
	const candidate = url.searchParams.get("sanity-preview-secret");
	if (!(previewSecret !== null && target !== null && isPreviewRequestAllowed(request.url) && isPreviewSecretMatch(candidate, previewSecret)) || target === null || previewSecret === null) return notFound();
	return new Response(null, {
		status: 302,
		headers: {
			...NO_STORE_HEADERS,
			Location: target,
			"Set-Cookie": buildPreviewCookie(createPreviewSession(previewSecret))
		}
	});
};
// \0virtual:astro:page:src/pages/preview/enable@_@ts
var page = () => enable_exports;
export { page };
