import { createHmac, timingSafeEqual } from "node:crypto";
// src/config/site.ts
var site = {
	name: "Lume Studio - Pilates",
	title: "Lume Studio - Pilates",
	description: "Pilates that meets you where you are.",
	url: "https://lumestudio.mevangelista.com",
	defaultLocale: "en",
	locales: ["en"],
	isMultilingual: false,
	locale: "en",
	language: "en",
	robots: "noindex,follow",
	keywords: [],
	themeColor: "#8c5b3e",
	ogImage: {
		path: "/og.png",
		alt: "Lume Studio - Pilates",
		width: 1200,
		height: 630,
		type: "image/png"
	},
	twitterCard: "summary_large_image"
};
function absoluteUrl(path) {
	return new URL(path, site.url).href;
}
// src/sanity/config.ts
var SANITY_DOCUMENT_TYPE = "siteContent";
var SANITY_PROJECT_ID = "zpus3dpa";
var SANITY_DATASET = "production";
var SANITY_API_VERSION = "2026-01-01";
var SANITY_READ_TOKEN_ENV = "SANITY_READ_TOKEN";
var SANITY_PREVIEW_SECRET_ENV = "SANITY_PREVIEW_SECRET";
var SANITY_PREVIEW_PATH = "/preview";
// src/sanity/preview/session.ts
var PREVIEW_SESSION_TTL_MS = 36e5;
function signSession(secret, expiresAt) {
	return createHmac("sha256", secret).update(`sanity-preview:${expiresAt}`).digest("base64url");
}
function safeEqual(left, right) {
	const leftBuffer = Buffer.from(left);
	const rightBuffer = Buffer.from(right);
	if (leftBuffer.length !== rightBuffer.length) return false;
	return timingSafeEqual(leftBuffer, rightBuffer);
}
function createPreviewSession(secret, now = Date.now()) {
	const expiresAt = now + PREVIEW_SESSION_TTL_MS;
	return `${expiresAt}.${signSession(secret, expiresAt)}`;
}
function verifyPreviewSession(token, secret, now = Date.now()) {
	if (typeof token !== "string" || typeof secret !== "string") return false;
	if (secret.length === 0) return false;
	const separator = token.indexOf(".");
	if (separator <= 0) return false;
	const expiresAt = Number(token.slice(0, separator));
	const signature = token.slice(separator + 1);
	if (!Number.isFinite(expiresAt) || expiresAt <= now || signature.length === 0) return false;
	return safeEqual(signature, signSession(secret, expiresAt));
}
// src/sanity/preview/cookie.ts
var PREVIEW_COOKIE_NAME = "sanity-preview";
function buildPreviewCookie(token) {
	const maxAge = Math.floor(PREVIEW_SESSION_TTL_MS / 1e3);
	return [
		`${PREVIEW_COOKIE_NAME}=${encodeURIComponent(token)}`,
		`Path=${SANITY_PREVIEW_PATH}`,
		`Max-Age=${maxAge}`,
		"HttpOnly",
		"Secure",
		"SameSite=Lax"
	].join("; ");
}
// src/sanity/preview/host.ts
var productionOrigin = new URL(site.url).origin;
function isPreviewRequestAllowed(requestUrl) {
	try {
		return new URL(requestUrl).origin !== productionOrigin;
	} catch {
		return false;
	}
}
// src/sanity/preview/secret.ts
function getPreviewSecret() {
	const value = process.env[SANITY_PREVIEW_SECRET_ENV];
	const secret = typeof value === "string" ? value.trim() : "";
	return secret.length > 0 ? secret : null;
}
function isPreviewSecretMatch(candidate, expected) {
	if (typeof candidate !== "string" || typeof expected !== "string") return false;
	if (expected.length === 0) return false;
	const candidateBuffer = Buffer.from(candidate);
	const expectedBuffer = Buffer.from(expected);
	if (candidateBuffer.length !== expectedBuffer.length) return false;
	return timingSafeEqual(candidateBuffer, expectedBuffer);
}
export { buildPreviewCookie as a, SANITY_API_VERSION as c, SANITY_PREVIEW_PATH as d, SANITY_PROJECT_ID as f, site as h, PREVIEW_COOKIE_NAME as i, SANITY_DATASET as l, absoluteUrl as m, isPreviewSecretMatch as n, createPreviewSession as o, SANITY_READ_TOKEN_ENV as p, isPreviewRequestAllowed as r, verifyPreviewSession as s, getPreviewSecret as t, SANITY_DOCUMENT_TYPE as u };
