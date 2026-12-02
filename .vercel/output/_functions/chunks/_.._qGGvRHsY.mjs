import { t as __exportAll } from "./rolldown-runtime_D3KUYPsf.mjs";
import { createClient } from "@sanity/client";
import { d as createComponent, i as createImageAsset, n as $$Image, u as createAstro } from "./_astro_assets_BigVB6vu.mjs";
import { d as SANITY_PREVIEW_PATH, h as site, i as PREVIEW_COOKIE_NAME, m as absoluteUrl, p as SANITY_READ_TOKEN_ENV, r as isPreviewRequestAllowed, s as verifyPreviewSession, t as getPreviewSecret, u as SANITY_DOCUMENT_TYPE } from "./secret_BOwf4lqZ.mjs";
import { H as generateCspDigest, _ as createRenderInstruction, g as addAttribute, h as renderHead, i as spreadAttributes, m as maybeRenderHead, p as renderTemplate, s as renderComponent, u as renderSlot, w as unescapeHTML } from "./console_CUt8Lkau.mjs";
import { FiArrowUpRight, FiChevronDown, FiInstagram, FiMail, FiPause, FiPlay } from "react-icons/fi";
// node_modules/astro/dist/runtime/server/render/script.js
/**
* Relies on the `renderScript: true` compiler option
* @experimental
*/
async function renderScript(result, id) {
	const inlined = result.inlinedScripts.get(id);
	let content = "";
	if (inlined != null) {
		if (inlined) content = `<script type="module">${inlined}<\/script>`;
	} else {
		const resolved = await result.resolve(id);
		content = `<script type="module" src="${result.userAssetsBase ? (result.base === "/" ? "" : result.base) + result.userAssetsBase : ""}${resolved}"><\/script>`;
	}
	return createRenderInstruction({
		type: "script",
		id,
		content
	});
}
// \0sanity:client
var instrumentClient = (sanityClient, clientName) => {
	return sanityClient;
};
var createNamedClient = (name, config) => {
	let client;
	try {
		client = createClient(config);
	} catch (error) {
		throw new Error("[@sanity/astro]: Invalid config for Sanity client " + JSON.stringify(name) + ": " + (error instanceof Error ? error.message : String(error)), { cause: error });
	}
	return instrumentClient(client, name);
};
var clients = /* @__PURE__ */ new Map([["default", createNamedClient("default", {
	"apiVersion": "2026-01-01",
	"projectId": "zpus3dpa",
	"dataset": "production",
	"useCdn": false
})]]);
var sanityClient = clients.get("default");
clients.get("default");
// astro:scripts/page-ssr.js
globalThis.sanityClient = sanityClient;
// src/components/seo/Seo.astro
createAstro("https://astro.build");
var $$Seo = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Seo;
	const { title, description, canonical, robots = "index,follow", ogImage, ogType = "website", ogSiteName, locale, keywords = [], twitterCard = "summary_large_image", jsonLd = [] } = Astro.props;
	const serializeJsonLd = (value) => JSON.stringify(value).replace(/</g, "\\u003c");
	return renderTemplate`<title>${title}</title><meta name="description"${addAttribute(description, "content")}><meta name="robots"${addAttribute(robots, "content")}>${canonical && renderTemplate`<link rel="canonical"${addAttribute(canonical, "href")}>`}${keywords.length > 0 && renderTemplate`<meta name="keywords"${addAttribute(keywords.join(", "), "content")}>`}<meta property="og:type"${addAttribute(ogType, "content")}><meta property="og:title"${addAttribute(title, "content")}><meta property="og:description"${addAttribute(description, "content")}>${canonical && renderTemplate`<meta property="og:url"${addAttribute(canonical, "content")}>`}${ogSiteName && renderTemplate`<meta property="og:site_name"${addAttribute(ogSiteName, "content")}>`}${locale && renderTemplate`<meta property="og:locale"${addAttribute(locale, "content")}>`}<meta property="og:image"${addAttribute(ogImage.url, "content")}><meta property="og:image:alt"${addAttribute(ogImage.alt, "content")}><meta property="og:image:width"${addAttribute(String(ogImage.width), "content")}><meta property="og:image:height"${addAttribute(String(ogImage.height), "content")}><meta property="og:image:type"${addAttribute(ogImage.type, "content")}><meta name="twitter:card"${addAttribute(twitterCard, "content")}><meta name="twitter:title"${addAttribute(title, "content")}><meta name="twitter:description"${addAttribute(description, "content")}><meta name="twitter:image"${addAttribute(ogImage.url, "content")}><meta name="twitter:image:alt"${addAttribute(ogImage.alt, "content")}>${jsonLd.map((data) => renderTemplate`<script type="application/ld+json">${unescapeHTML(serializeJsonLd(data))}<\/script>`)}`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/seo/Seo.astro", void 0);
// src/layouts/Default.astro
createAstro("https://astro.build");
var $$Default = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Default;
	const { title = site.title, description = site.description, canonical, robots = site.robots, ogType = "website", jsonLd = [], skipLinkLabel } = Astro.props;
	return renderTemplate`<html${addAttribute(site.language, "lang")}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="generator"${addAttribute(Astro.generator, "content")}><meta name="theme-color"${addAttribute(site.themeColor, "content")}><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">${renderComponent($$result, "Seo", $$Seo, {
		"title": title,
		"description": description,
		"canonical": canonical,
		"robots": robots,
		"ogImage": {
			url: absoluteUrl(site.ogImage.path),
			alt: site.ogImage.alt,
			width: site.ogImage.width,
			height: site.ogImage.height,
			type: site.ogImage.type
		},
		"ogType": ogType,
		"ogSiteName": site.name,
		"locale": site.locale,
		"keywords": site.keywords,
		"twitterCard": site.twitterCard,
		"jsonLd": jsonLd
	})}${renderHead($$result)}</head><body id="global" class="flex min-h-screen flex-col overflow-x-hidden font-body antialiased"><a href="#main" class="fixed top-3 left-3 z-50 -translate-y-[160%] border border-line bg-surface-warm px-5 py-3 text-sm tracking-wide transition-transform duration-200 focus-visible:translate-y-0 focus-visible:underline focus-visible:decoration-primary focus-visible:underline-offset-4">${skipLinkLabel}</a>${renderSlot($$result, $$slots["default"])}</body></html>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/layouts/Default.astro", void 0);
// node_modules/astro/dist/assets/runtime.js
function createSvgComponent({ meta, attributes, children, styles }) {
	const hasStyles = styles.length > 0;
	const Component = createComponent({
		async factory(result, props) {
			const normalizedProps = normalizeProps(attributes, props);
			if (hasStyles && result.cspDestination) for (const style of styles) {
				const hash = await generateCspDigest(style, result.cspAlgorithm);
				result._metadata.extraStyleHashes.push(hash);
			}
			return renderTemplate`<svg${spreadAttributes(normalizedProps)}>${unescapeHTML(children)}</svg>`;
		},
		propagation: hasStyles ? "self" : "none"
	});
	Object.defineProperty(Component, "toJSON", {
		value: () => meta,
		enumerable: false
	});
	return Object.assign(Component, meta);
}
/**
* Some attributes required for `image/svg+xml` are irrelevant when inlined in a `text/html` document. We can save a few bytes by dropping them.
*/
var ATTRS_TO_DROP = [
	"xmlns",
	"xmlns:xlink",
	"version"
];
var DEFAULT_ATTRS = {};
function dropAttributes(attributes) {
	for (const attr of ATTRS_TO_DROP) delete attributes[attr];
	return attributes;
}
function normalizeProps(attributes, props) {
	return dropAttributes({
		...DEFAULT_ATTRS,
		...attributes,
		...props
	});
}
// src/assets/shared/logo.svg
var logo_default = createSvgComponent({
	"meta": {
		"src": "/_astro/logo.DtI-2wea.svg",
		"width": 136,
		"height": 67,
		"format": "svg"
	},
	"attributes": {
		"width": "136",
		"height": "67",
		"viewBox": "0 0 136 67",
		"fill": "none"
	},
	"children": "\r\n<g clip-path=\"url(#clip0_2010_22)\">\r\n<path d=\"M35.7557 65.4055C34.7659 65.4055 33.8268 65.2405 32.9385 64.9106C32.063 64.568 31.3841 64.1302 30.9019 63.5972L31.3397 62.8739C31.7965 63.3434 32.4183 63.7431 33.205 64.0731C34.0045 64.3903 34.8483 64.5489 35.7366 64.5489C36.6249 64.5489 37.3482 64.4347 37.9065 64.2063C38.4776 63.9652 38.8963 63.648 39.1628 63.2546C39.442 62.8612 39.5816 62.4234 39.5816 61.9412C39.5816 61.3702 39.4293 60.9133 39.1248 60.5707C38.8202 60.2281 38.4205 59.9553 37.9256 59.7522C37.4307 59.5492 36.8914 59.3779 36.3077 59.2383C35.7239 59.0987 35.1339 58.9528 34.5374 58.8005C33.941 58.6355 33.3954 58.4262 32.9005 58.1724C32.4056 57.9186 32.0059 57.576 31.7013 57.1445C31.4094 56.7004 31.2635 56.1293 31.2635 55.4314C31.2635 54.7969 31.4285 54.2132 31.7584 53.6802C32.0883 53.1473 32.6023 52.7158 33.3002 52.3859C33.9981 52.056 34.8928 51.891 35.9841 51.891C36.7201 51.891 37.4434 51.9989 38.154 52.2146C38.8773 52.4303 39.4928 52.7222 40.0003 53.0902L39.6387 53.8706C39.0803 53.4899 38.4776 53.2107 37.8304 53.0331C37.1959 52.8427 36.5805 52.7475 35.9841 52.7475C35.1339 52.7475 34.4296 52.8681 33.8712 53.1092C33.3129 53.3503 32.9005 53.6739 32.634 54.08C32.3675 54.4733 32.2343 54.9175 32.2343 55.4124C32.2343 55.9834 32.3802 56.4402 32.6721 56.7829C32.9766 57.1255 33.3763 57.3983 33.8712 57.6013C34.3661 57.8044 34.9118 57.9757 35.5082 58.1153C36.1046 58.2548 36.6947 58.4071 37.2784 58.5721C37.8621 58.7244 38.4014 58.9274 38.8963 59.1812C39.3912 59.435 39.791 59.7776 40.0955 60.2091C40.4001 60.6405 40.5523 61.1988 40.5523 61.8841C40.5523 62.5059 40.381 63.0896 40.0384 63.6353C39.6958 64.1682 39.1692 64.5997 38.4585 64.9296C37.7606 65.2469 36.8597 65.4055 35.7557 65.4055ZM46.2172 65.3103V52.8617H41.4205V51.9862H51.9846V52.8617H47.1879V65.3103H46.2172ZM59.3473 65.4055C57.6976 65.4055 56.397 64.9233 55.4452 63.9589C54.4935 62.9944 54.0177 61.5605 54.0177 59.6571V51.9862H54.9884V59.619C54.9884 61.2813 55.3691 62.5122 56.1305 63.3117C56.8919 64.1111 57.9705 64.5109 59.3663 64.5109C60.7495 64.5109 61.8218 64.1111 62.5832 63.3117C63.3445 62.5122 63.7252 61.2813 63.7252 59.619V51.9862H64.696V59.6571C64.696 61.5605 64.2201 62.9944 63.2684 63.9589C62.3167 64.9233 61.0096 65.4055 59.3473 65.4055ZM69.2256 65.3103V51.9862H74.4981C75.9067 51.9862 77.1439 52.2717 78.2098 52.8427C79.2758 53.4137 80.1006 54.2005 80.6843 55.203C81.2807 56.2055 81.5789 57.3539 81.5789 58.6482C81.5789 59.9426 81.2807 61.091 80.6843 62.0935C80.1006 63.096 79.2758 63.8827 78.2098 64.4537C77.1439 65.0248 75.9067 65.3103 74.4981 65.3103H69.2256ZM70.1963 64.4347H74.422C75.6783 64.4347 76.7696 64.1873 77.6959 63.6924C78.6223 63.1975 79.3392 62.5186 79.8468 61.6557C80.3544 60.7801 80.6082 59.7776 80.6082 58.6482C80.6082 57.5189 80.3544 56.5227 79.8468 55.6598C79.3392 54.7842 78.6223 54.099 77.6959 53.6041C76.7696 53.1092 75.6783 52.8617 74.422 52.8617H70.1963V64.4347ZM84.9514 65.3103V51.9862H85.9221V65.3103H84.9514ZM96.2182 65.4055C95.2284 65.4055 94.3084 65.2405 93.4582 64.9106C92.6207 64.568 91.8847 64.0921 91.2502 63.483C90.6284 62.8612 90.1462 62.1442 89.8036 61.3321C89.461 60.5073 89.2897 59.6126 89.2897 58.6482C89.2897 57.6838 89.461 56.7955 89.8036 55.9834C90.1462 55.1586 90.6284 54.4416 91.2502 53.8325C91.8847 53.2107 92.6207 52.7348 93.4582 52.4049C94.3084 52.0623 95.2284 51.891 96.2182 51.891C97.208 51.891 98.1217 52.0623 98.9592 52.4049C99.8094 52.7348 100.545 53.2044 101.167 53.8135C101.789 54.4226 102.271 55.1395 102.614 55.9644C102.969 56.7765 103.147 57.6711 103.147 58.6482C103.147 59.6253 102.969 60.5263 102.614 61.3511C102.271 62.1633 101.789 62.8739 101.167 63.483C100.545 64.0921 99.8094 64.568 98.9592 64.9106C98.1217 65.2405 97.208 65.4055 96.2182 65.4055ZM96.2182 64.5109C97.0684 64.5109 97.8552 64.3649 98.5785 64.0731C99.3018 63.7812 99.9299 63.3688 100.463 62.8358C100.996 62.3029 101.408 61.6811 101.7 60.9704C102.005 60.2598 102.157 59.4858 102.157 58.6482C102.157 57.798 102.005 57.024 101.7 56.326C101.408 55.6154 100.996 54.9936 100.463 54.4607C99.9299 53.9277 99.3018 53.5153 98.5785 53.2234C97.8552 52.9315 97.0684 52.7856 96.2182 52.7856C95.368 52.7856 94.5812 52.9315 93.8579 53.2234C93.1346 53.5153 92.5001 53.9277 91.9545 54.4607C91.4215 54.9936 91.0028 55.6154 90.6982 56.326C90.4063 57.024 90.2604 57.798 90.2604 58.6482C90.2604 59.4858 90.4063 60.2598 90.6982 60.9704C91.0028 61.6811 91.4215 62.3029 91.9545 62.8358C92.5001 63.3688 93.1346 63.7812 93.8579 64.0731C94.5812 64.3649 95.368 64.5109 96.2182 64.5109Z\" fill=\"#593E2E\" />\r\n<path d=\"M11.3019 5.36459V33.7874C11.3019 34.7802 11.3849 35.5457 11.5508 36.0834C11.7167 36.5799 12.0484 36.9109 12.5462 37.0764C13.0853 37.2418 13.8526 37.3246 14.8479 37.3246H16.963C20.1979 37.3246 22.9974 36.4558 25.3613 34.7181C27.7252 32.9806 29.3013 30.6636 30.0891 27.7677C30.1307 27.6435 30.255 27.6021 30.4625 27.6435C30.6698 27.6849 30.7736 27.7677 30.7736 27.8917C30.6491 29.257 30.5247 30.9119 30.4002 32.8564C30.2758 34.7595 30.2136 36.5178 30.2136 38.1313C30.2136 38.752 29.9026 39.0623 29.2805 39.0623H-0.082429C-0.165388 39.0623 -0.206787 38.9381 -0.206787 38.6898C-0.206787 38.4416 -0.165388 38.3176 -0.082429 38.3176C1.20335 38.3176 2.15714 38.2141 2.77925 38.0073C3.40136 37.8005 3.81615 37.3866 4.02347 36.7661C4.27235 36.1456 4.3967 35.2352 4.3967 34.0356V5.30257C4.3967 4.10276 4.27235 3.21337 4.02347 2.63409C3.81615 2.01357 3.40136 1.59973 2.77925 1.39289C2.15714 1.14465 1.20335 1.02061 -0.082429 1.02061C-0.165388 1.02061 -0.206787 0.896402 -0.206787 0.64816C-0.206787 0.399919 -0.165388 0.275879 -0.082429 0.275879C0.912916 0.275879 2.09496 0.317281 3.46354 0.399922C4.87367 0.441322 6.32521 0.462101 7.81831 0.462101C9.39421 0.462101 10.8457 0.441322 12.1729 0.399922C13.5001 0.317281 14.682 0.275879 15.7189 0.275879C15.8432 0.275879 15.9054 0.399919 15.9054 0.64816C15.9054 0.896402 15.8432 1.02061 15.7189 1.02061C14.4747 1.02061 13.5207 1.14465 12.8572 1.39289C12.2351 1.59973 11.8203 2.01357 11.613 2.63409C11.4057 3.25461 11.3019 4.16478 11.3019 5.36459Z\" fill=\"#593E2E\" />\r\n<path d=\"M43.8948 39.807C41.6139 39.807 39.8097 39.0829 38.4825 37.6348C37.1969 36.1868 36.5542 34.3251 36.5542 32.0497V22.9271C36.5542 21.5618 36.3883 20.5482 36.0564 19.8863C35.7662 19.2242 35.2892 18.8933 34.6257 18.8933C34.1695 18.8933 33.6509 19.0382 33.0704 19.3278C32.9045 19.369 32.7593 19.2656 32.635 19.0174C32.552 18.7691 32.5726 18.6245 32.6972 18.5831L41.0332 14.6114C41.1577 14.57 41.2613 14.5492 41.3442 14.5492C41.5517 14.5492 41.759 14.6526 41.9663 14.8596C42.2152 15.0251 42.3396 15.1905 42.3396 15.3559V29.0709C42.3396 31.3049 42.7544 32.9806 43.5838 34.0976C44.4548 35.2146 45.7612 35.7731 47.503 35.7731C48.7056 35.7731 49.9085 35.4422 51.1111 34.7802C52.3138 34.0768 53.2677 33.2081 53.9728 32.1737L54.346 32.9184C52.9359 34.9457 51.36 36.6006 49.618 37.8831C47.8762 39.1657 45.9685 39.807 43.8948 39.807ZM58.5763 15.3559V31.8634C58.5763 33.2701 58.7006 34.263 58.9495 34.8423C59.2398 35.4215 59.696 35.7111 60.3181 35.7111C60.6084 35.7111 60.961 35.6491 61.3756 35.5249C61.8318 35.4008 62.3296 35.2352 62.8687 35.0284C63.0346 34.9457 63.1798 35.0284 63.3041 35.2766C63.4287 35.4835 63.4287 35.6283 63.3041 35.7111L54.7193 39.869C54.6363 39.9104 54.5326 39.931 54.4082 39.931C53.9936 39.931 53.6202 39.4139 53.2885 38.3796C52.9567 37.3452 52.7908 35.8765 52.7908 33.9734V22.9271C52.7908 21.5618 52.6248 20.5482 52.2932 19.8863C52.0027 19.2242 51.5259 18.8933 50.8622 18.8933C50.4061 18.8933 49.8669 19.0382 49.2448 19.3278C49.1204 19.369 48.9961 19.2656 48.8716 19.0174C48.7886 18.7691 48.8094 18.6245 48.9337 18.5831L57.2699 14.6114C57.3528 14.57 57.4564 14.5492 57.5809 14.5492C57.7883 14.5492 57.9956 14.6526 58.2031 14.8596C58.4518 15.0251 58.5763 15.1905 58.5763 15.3559Z\" fill=\"#593E2E\" />\r\n<path d=\"M98.0719 39.0623C97.9475 39.0623 97.8853 38.9381 97.8853 38.6899C97.8853 38.4416 97.9475 38.3176 98.0719 38.3176C99.3577 38.3176 100.228 38.0279 100.685 37.4488C101.182 36.8281 101.431 35.6905 101.431 34.0356V25.0992C101.431 20.7137 99.876 18.5209 96.7655 18.5209C95.4799 18.5209 94.2356 18.8313 93.033 19.4519C91.8303 20.0724 90.8556 20.9205 90.1091 21.9963L89.7981 21.2516C91.2082 19.183 92.7841 17.5281 94.5261 16.2869C96.3093 15.0043 98.2378 14.3632 100.311 14.3632C102.51 14.3632 104.21 15.0043 105.413 16.2869C106.615 17.5281 107.217 19.4725 107.217 22.1203V34.0356C107.217 35.6905 107.445 36.8281 107.901 37.4488C108.399 38.0279 109.29 38.3176 110.576 38.3176C110.742 38.3176 110.825 38.4416 110.825 38.6899C110.825 38.9381 110.742 39.0623 110.576 39.0623C109.747 39.0623 108.793 39.0415 107.714 39.0001C106.636 38.9589 105.496 38.9381 104.293 38.9381C103.132 38.9381 102.012 38.9589 100.934 39.0001C99.8552 39.0415 98.9015 39.0623 98.0719 39.0623ZM81.7731 39.0623C81.6486 39.0623 81.5864 38.9381 81.5864 38.6899C81.5864 38.4416 81.6486 38.3176 81.7731 38.3176C83.0587 38.3176 83.9297 38.0279 84.3859 37.4488C84.8835 36.8281 85.1324 35.6905 85.1324 34.0356V25.0992C85.1324 20.7137 83.5771 18.5209 80.4667 18.5209C79.1809 18.5209 77.9369 18.8313 76.7341 19.4519C75.5314 20.0724 74.5568 20.9205 73.8102 21.9963L73.4992 21.2516C74.9093 19.183 76.4853 17.5281 78.2272 16.2869C80.0105 15.0043 81.939 14.3632 84.0127 14.3632C86.2107 14.3632 87.9111 14.9631 89.1138 16.1627C90.3164 17.3625 90.9179 19.1208 90.9179 21.4378V34.0356C90.9179 35.6905 91.146 36.8281 91.6022 37.4488C92.0998 38.0279 92.9916 38.3176 94.2772 38.3176C94.4431 38.3176 94.5261 38.4416 94.5261 38.6899C94.5261 38.9381 94.4431 39.0623 94.2772 39.0623C93.4478 39.0623 92.4938 39.0415 91.4155 39.0001C90.3372 38.9589 89.1967 38.9381 87.9941 38.9381C86.8328 38.9381 85.7129 38.9589 84.6346 39.0001C83.5565 39.0415 82.6025 39.0623 81.7731 39.0623ZM65.7853 39.0623C65.6607 39.0623 65.5986 38.9381 65.5986 38.6899C65.5986 38.4416 65.6607 38.3176 65.7853 38.3176C67.0709 38.3176 67.9419 38.0279 68.3981 37.4488C68.8543 36.8281 69.0824 35.6905 69.0824 34.0356V22.3686C69.0824 21.0861 68.9372 20.1552 68.6469 19.5759C68.3565 18.9554 67.8589 18.6451 67.1538 18.6451C66.7806 18.6451 66.3452 18.7279 65.8474 18.8934C65.3499 19.0174 64.7899 19.2242 64.1678 19.5139C64.0019 19.5967 63.8775 19.5139 63.7946 19.2657C63.7116 19.0174 63.7116 18.8726 63.7946 18.8313L72.4416 14.6114C72.6905 14.5286 72.8356 14.4872 72.8772 14.4872C73.3334 14.4872 73.7896 14.9837 74.2458 15.9766C74.702 16.9696 74.9301 18.3969 74.9301 20.2586V34.0356C74.9301 35.6905 75.1582 36.8281 75.6144 37.4488C76.112 38.0279 77.0037 38.3176 78.2893 38.3176C78.4137 38.3176 78.476 38.4416 78.476 38.6899C78.476 38.9381 78.4137 39.0623 78.2893 39.0623C77.4599 39.0623 76.506 39.0415 75.4277 39.0001C74.3494 38.9589 73.2089 38.9381 72.0062 38.9381C70.845 38.9381 69.7252 38.9589 68.6469 39.0001C67.5686 39.0415 66.6147 39.0623 65.7853 39.0623Z\" fill=\"#593E2E\" />\r\n<path d=\"M126.336 39.807C123.641 39.807 121.339 39.2483 119.431 38.1313C117.565 37.0143 116.134 35.5457 115.139 33.7252C114.185 31.8634 113.708 29.8777 113.708 27.7677C113.708 25.3267 114.309 23.1133 115.512 21.1274C116.715 19.1416 118.374 17.5487 120.489 16.3489C122.604 15.1491 125.03 14.5492 127.767 14.5492C130.214 14.5492 132.163 15.1077 133.615 16.2249C135.108 17.3419 135.855 19.1622 135.855 21.686C135.855 22.2237 135.814 22.6788 135.73 23.0513C135.647 23.4235 135.46 23.6098 135.17 23.6098H129.198C129.281 21.2515 129.053 19.369 128.514 17.9624C127.975 16.5143 126.938 15.7904 125.403 15.7904C123.744 15.7904 122.417 16.6385 121.422 18.3348C120.468 20.0311 119.991 22.2858 119.991 25.0992C119.991 27.4987 120.364 29.5674 121.111 31.3049C121.857 33.0426 122.956 34.3872 124.408 35.3388C125.86 36.2902 127.643 36.7661 129.758 36.7661C131.002 36.7661 132.039 36.6213 132.868 36.3316C133.739 36.0007 134.694 35.5663 135.73 35.0284C135.814 34.9457 135.917 34.9872 136.04 35.1526C136.207 35.318 136.248 35.4629 136.166 35.5869C134.63 37.1177 133.055 38.2141 131.438 38.8761C129.862 39.4966 128.161 39.807 126.336 39.807ZM117.814 23.6718L117.751 22.4928L131.375 22.2445V23.6098L117.814 23.6718Z\" fill=\"#593E2E\" />\r\n</g>\r\n<defs>\r\n<clipPath id=\"clip0_2010_22\">\r\n<rect width=\"136\" height=\"67\" fill=\"white\" />\r\n</clipPath>\r\n</defs>\r\n",
	"styles": []
});
function isExternalHref(href) {
	try {
		const destination = new URL(href, site.url);
		return (destination.protocol === "http:" || destination.protocol === "https:") && destination.origin !== new URL(site.url).origin;
	} catch {
		return false;
	}
}
// src/components/ui/CtaLink.astro
createAstro("https://astro.build");
var $$CtaLink = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$CtaLink;
	const { href, label, variant = "solid", tone = "default", size = "md", fullWidth = false, class: className } = Astro.props;
	const external = isExternalHref(href);
	const isText = variant === "text";
	const controlClasses = "inline-flex items-center justify-center gap-2.5 rounded-sm font-body text-xs leading-none font-semibold tracking-[0.08em] uppercase whitespace-nowrap transition-colors duration-300";
	const textLinkClasses = "inline-flex items-center gap-2 font-body leading-6 font-medium transition-colors duration-300";
	const sizeClasses = {
		sm: "min-h-10 px-4.5",
		md: "min-h-12 px-5",
		lg: "min-h-14 px-6"
	};
	const variantClasses = isText ? {
		default: "text-primary underline decoration-primary decoration-1 underline-offset-4 hover:text-text hover:decoration-text",
		inverse: "text-accent-on-deep underline decoration-accent-on-deep decoration-1 underline-offset-4 hover:text-ink-on-deep hover:decoration-ink-on-deep",
		accent: "text-primary underline decoration-primary decoration-1 underline-offset-4 hover:text-text hover:decoration-text"
	}[tone] : variant === "outline" ? {
		default: "border border-line text-text hover:border-primary hover:text-primary",
		inverse: "border border-line-dark text-ink-on-deep hover:border-ink-on-deep hover:text-ink-on-deep",
		accent: "border border-accent-on-deep text-accent-on-deep hover:border-primary hover:text-primary"
	}[tone] : {
		default: "bg-text text-surface-warm hover:bg-primary hover:text-surface-warm",
		inverse: "bg-ink-on-deep text-surface-deep hover:bg-primary hover:text-surface-warm",
		accent: "bg-primary text-surface-warm hover:bg-text hover:text-surface-warm"
	}[tone];
	const classes = [
		isText ? textLinkClasses : controlClasses,
		isText ? void 0 : sizeClasses[size],
		variantClasses,
		fullWidth ? "w-full" : void 0,
		"group",
		className
	];
	return renderTemplate`${maybeRenderHead($$result)}<a${addAttribute(href, "href")}${addAttribute(external ? "_blank" : void 0, "target")}${addAttribute(external ? "noopener noreferrer" : void 0, "rel")}${addAttribute(classes, "class:list")}><span>${label}</span>${external && renderTemplate`<span class="sr-only"> (${"opens in a new tab"})</span>`}${renderComponent($$result, "FiArrowUpRight", FiArrowUpRight, {
		"aria-hidden": "true",
		"className": "size-4 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
	})}</a>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/ui/CtaLink.astro", void 0);
// src/static-data/site-content.ts
var siteContent = {
	meta: {
		source: "output/artefacts",
		artifactHash: "6487c9a4ef357557f0a57c444b3a75a3bcb219676ccde89753ad85c24b4657d7",
		generatedAt: "2026-11-26T17:10:46.198Z",
		extractor: "artifact-copy/v1",
		missingPages: []
	},
	pages: { index: {
		pageTitle: "Lume Studio | Pilates in Austin",
		metaDescription: "Small-group and private Pilates in Austin. A maximum of four people per class, attentive guidance, and a free first class.",
		sections: {
			header: {
				items: [
					{
						title: "Our studio",
						meta: "#about-introduction"
					},
					{
						title: "Classes",
						meta: "#about-classes"
					},
					{
						title: "Your first visit",
						meta: "#about-first-visit"
					},
					{
						title: "Instructors",
						meta: "#about-instructors"
					},
					{
						title: "Reviews",
						meta: "#about-testimonials"
					},
					{
						title: "Pricing",
						meta: "#pricing"
					},
					{
						title: "FAQ",
						meta: "#faq"
					},
					{
						title: "Visit",
						meta: "#visit-details"
					}
				],
				links: [
					{
						label: "Our studio",
						href: "#about-introduction"
					},
					{
						label: "Classes",
						href: "#about-classes"
					},
					{
						label: "Your first visit",
						href: "#about-first-visit"
					},
					{
						label: "Instructors",
						href: "#about-instructors"
					},
					{
						label: "Reviews",
						href: "#about-testimonials"
					},
					{
						label: "Pricing",
						href: "#pricing"
					},
					{
						label: "FAQ",
						href: "#faq"
					},
					{
						label: "Visit",
						href: "#visit-details"
					},
					{
						label: "Book a trial",
						href: "https://tally.so/r/1WVXyO"
					}
				],
				cta: {
					label: "Book a trial",
					href: "https://tally.so/r/1WVXyO"
				},
				ariaLabels: ["Lume Studio, back to the top of the page"],
				texts: [
					"About Us",
					"Classes",
					"Pricing",
					"FAQ",
					"Visit",
					"Book a trial"
				],
				guidance: "Logo assets/shared/logo.svg used unaltered, wordmark left. Nav links right at 13px. The About Us dropdown is mandatory; its items are listed in 'items' and each item's 'meta' holds its anchor href, in this exact order."
			},
			hero: {
				eyebrow: "PILATES THAT MEETS YOU WHERE YOU ARE.",
				headline: "A calmer way to move.",
				links: [{
					label: "Book a free first class",
					href: "https://tally.so/r/1WVXyO"
				}],
				cta: {
					label: "Book a free first class",
					href: "https://tally.so/r/1WVXyO"
				},
				texts: [
					"PILATES THAT MEETS YOU WHERE YOU ARE.",
					"A calmer way to move.",
					"A calmer way",
					"to move.",
					"Book a free first class",
					"Pause film",
					"PAUSE FILM"
				],
				supportLine: "Free first class in Austin. Small groups of four."
			},
			"about-introduction": {
				eyebrow: "OUR STUDIO",
				headline: "New to Pilates? You are welcome here.",
				body: "Lume began in a borrowed room with four mats and one rule: never more people than the teacher can see. The room changed; the rule did not. Classes stayed small, the pace stayed human, and there is always time to ask the question twice.",
				texts: [
					"OUR STUDIO",
					"New to Pilates? You are welcome here.",
					"You are welcome here.",
					"Lume began in a borrowed room with four mats and one rule: never more people than the teacher can see. The room changed; the rule did not. Classes stayed small, the pace stayed human, and there is always time to ask the question twice."
				],
				guidance: "Statement beat: one two-line thought alone at a 56% measure, nothing else. The four-photo contact strip (studio-structure.png, class-small-group.jpg, class-private.jpg, class-trial.jpg) follows immediately at 6px gutters, no captions."
			},
			"about-classes": {
				eyebrow: "CLASSES",
				headline: "Find a movement practice that fits your life.",
				body: "One instructor and up to four mats, so the guidance reaches everyone in the room. The pace is set by the people moving, and questions are welcome mid-movement.",
				paragraphs: [
					"One instructor and up to four mats, so the guidance reaches everyone in the room. The pace is set by the people moving, and questions are welcome mid-movement.",
					"One to one, built around where your body is today. A careful start or a specific goal, both are welcome here.",
					"Your first class at the studio. Come as you are, ask everything, and decide afterwards."
				],
				texts: [
					"CLASSES",
					"Find a movement practice that fits your life.",
					"Small Group",
					"One instructor and up to four mats, so the guidance reaches everyone in the room. The pace is set by the people moving, and questions are welcome mid-movement.",
					"Private Session",
					"One to one, built around where your body is today. A careful start or a specific goal, both are welcome here.",
					"Intro Trial",
					"Your first class at the studio. Come as you are, ask everything, and decide afterwards."
				],
				guidance: "Three ledger rows with ordinals 01, 02, 03. The active format's photograph is the only one visible, bleeding tracks 7 to 10."
			},
			"about-first-visit": {
				eyebrow: "+ YOUR FIRST VISIT",
				headline: "Your first class should feel clear, not intimidating.",
				body: "Four short steps from the door to your first movement.",
				items: [
					{
						title: "Arrive ten minutes early",
						body: "Come in, leave your bag, and take the room in. We start together, unhurried."
					},
					{
						title: "We ask three questions",
						body: "Anything we should know, anything you are hoping for. Short answers are completely fine."
					},
					{
						title: "You move at your pace",
						body: "The class is small, so the guidance adapts to you instead of the other way round."
					},
					{
						title: "We recommend a format",
						body: "After class we suggest where to begin, and you decide in your own time."
					}
				],
				texts: [
					"+ YOUR FIRST VISIT",
					"Your first class should feel clear, not intimidating.",
					"Four short steps from the door to your first movement.",
					"Arrive ten minutes early Come in, leave your bag, and take the room in. We start together, unhurried.",
					"Arrive ten minutes early",
					"Come in, leave your bag, and take the room in. We start together, unhurried.",
					"We ask three questions Anything we should know, anything you are hoping for. Short answers are completely fine.",
					"We ask three questions",
					"Anything we should know, anything you are hoping for. Short answers are completely fine.",
					"You move at your pace The class is small, so the guidance adapts to you instead of the other way round.",
					"You move at your pace",
					"The class is small, so the guidance adapts to you instead of the other way round.",
					"We recommend a format After class we suggest where to begin, and you decide in your own time.",
					"We recommend a format",
					"After class we suggest where to begin, and you decide in your own time."
				],
				guidance: "Steps are a real ordered list, separated by hairlines, no icons or cards.",
				cta: {
					label: "Book a free first class",
					href: "https://tally.so/r/1WVXyO"
				}
			},
			"about-instructors": {
				headline: "Who teaches here.",
				body: "FOUNDER",
				paragraphs: [
					"FOUNDER",
					"Matwork and the very first class.",
					"SENIOR INSTRUCTOR",
					"Reformer, the machine with springs, and people coming back to movement."
				],
				texts: [
					"Who teaches here.",
					"Emily Carter",
					"FOUNDER",
					"Matwork and the very first class.",
					"James Brooks",
					"SENIOR INSTRUCTOR",
					"Reformer, the machine with springs, and people coming back to movement."
				],
				guidance: "Names and roles sit above each portrait, left-aligned to its edge. One 14px line each, no biographies."
			},
			"about-testimonials": {
				headline: "In their words.",
				body: "Sample reviews, written for this concept project.",
				testimonials: [
					{
						quote: "I asked a hundred questions and the class just waited for me.",
						name: "ANNA R. FIRST CLASS, SMALL GROUP"
					},
					{
						quote: "The session bends around my week and my pace. I leave settled.",
						name: "DEVIN M. RETURNING CLIENT, PRIVATE SESSION"
					},
					{
						quote: "I came in knowing nothing and left knowing I would be back.",
						name: "MARA K. FIRST CLASS, INTRO TRIAL"
					}
				],
				texts: [
					"In their words.",
					"ANNA R. FIRST CLASS, SMALL GROUP",
					"FIRST CLASS, SMALL GROUP",
					"I asked a hundred questions and the class just waited for me.",
					"DEVIN M. RETURNING CLIENT, PRIVATE SESSION",
					"RETURNING CLIENT, PRIVATE SESSION",
					"The session bends around my week and my pace. I leave settled.",
					"MARA K. FIRST CLASS, INTRO TRIAL",
					"FIRST CLASS, INTRO TRIAL",
					"I came in knowing nothing and left knowing I would be back.",
					"Sample reviews, written for this concept project."
				],
				guidance: "Three sample reviews, fictional for this case study. No star ratings or aggregate scores. Attribution is an 11px caps line ending in the class booked.",
				cta: {
					label: "Book a free first class",
					href: "https://tally.so/r/1WVXyO"
				}
			},
			pricing: {
				eyebrow: "PRICING",
				headline: "Three ways to move. One free way to start.",
				body: "Start with the trial. Stay with the plan that fits your week.",
				paragraphs: [
					"Start with the trial. Stay with the plan that fits your week.",
					"One 50-minute small-group class and a welcome chat.",
					"Four classes a month, maximum four people.",
					"Eight classes a month, at a lower price per class than the 1x plan.",
					"One to one, at your pace.",
					"FIVE-SESSION PACK FOR $525",
					"Monthly plans can be paused or cancelled with seven days' notice."
				],
				links: [
					{
						label: "Book the free trial",
						href: "https://tally.so/r/1WVXyO"
					},
					{
						label: "Ask about this plan",
						href: "https://tally.so/r/1WVXyO"
					},
					{
						label: "Ask about this plan",
						href: "https://tally.so/r/1WVXyO"
					},
					{
						label: "Ask about this plan",
						href: "https://tally.so/r/1WVXyO"
					}
				],
				cta: {
					label: "Book the free trial",
					href: "https://tally.so/r/1WVXyO"
				},
				texts: [
					"PRICING",
					"Three ways to move. One free way to start.",
					"One free way to start.",
					"Start with the trial. Stay with the plan that fits your week.",
					"Free Intro Trial One 50-minute small-group class and a welcome chat. Book the free trial $0 one visit",
					"Free Intro Trial One 50-minute small-group class and a welcome chat. Book the free trial",
					"Free Intro Trial",
					"One 50-minute small-group class and a welcome chat.",
					"Book the free trial",
					"$0 ONE VISIT",
					"ONE VISIT",
					"Small Group 1x Four classes a month, maximum four people. Ask about this plan $189 PER MONTH",
					"Small Group 1x Four classes a month, maximum four people. Ask about this plan",
					"Small Group 1x",
					"Four classes a month, maximum four people.",
					"Ask about this plan",
					"$189 PER MONTH",
					"PER MONTH",
					"Small Group 2x Eight classes a month, at a lower price per class than the 1x plan. Ask about this plan $329 PER MONTH",
					"Small Group 2x Eight classes a month, at a lower price per class than the 1x plan. Ask about this plan",
					"Small Group 2x",
					"Eight classes a month, at a lower price per class than the 1x plan.",
					"$329 PER MONTH",
					"Private Session One to one, at your pace. FIVE-SESSION PACK FOR $525 Ask about this plan $115 PER SESSION",
					"Private Session One to one, at your pace. FIVE-SESSION PACK FOR $525 Ask about this plan",
					"Private Session",
					"One to one, at your pace.",
					"FIVE-SESSION PACK FOR $525",
					"$115 PER SESSION",
					"PER SESSION",
					"Monthly plans can be paused or cancelled with seven days' notice."
				],
				guidance: "Prices in USD. Monthly plans can be paused or cancelled with seven days' notice. The only dark surface on the page; the CTA is text with a 1px underline, and booking is a request, never a slot picker."
			},
			faq: {
				headline: "Before your first class.",
				body: "No. Most people at Lume started as beginners. The instructor walks you through every movement before you try it.",
				paragraphs: [
					"No. Most people at Lume started as beginners. The instructor walks you through every movement before you try it.",
					"Something comfortable you can move in. For reformer, the machine with springs, bring socks, and we keep a few pairs to borrow.",
					"A maximum of four people in a Small Group. Private sessions are one to one.",
					"Yes. Monthly plans can be paused or cancelled, as listed under Pricing.",
					"It is. One class and a welcome chat. After that you choose a plan only if you want one."
				],
				faq: [
					{
						question: "Do I need experience?",
						answer: "No. Most people at Lume started as beginners. The instructor walks you through every movement before you try it."
					},
					{
						question: "What should I wear?",
						answer: "Something comfortable you can move in. For reformer, the machine with springs, bring socks, and we keep a few pairs to borrow."
					},
					{
						question: "How many people are in a class?",
						answer: "A maximum of four people in a Small Group. Private sessions are one to one."
					},
					{
						question: "Can I pause or cancel?",
						answer: "Yes. Monthly plans can be paused or cancelled, as listed under Pricing."
					},
					{
						question: "Is the trial really free?",
						answer: "It is. One class and a welcome chat. After that you choose a plan only if you want one."
					}
				],
				texts: [
					"Before your first class.",
					"Do I need experience?",
					"No. Most people at Lume started as beginners. The instructor walks you through every movement before you try it.",
					"What should I wear?",
					"How many people are in a class?",
					"Can I pause or cancel?",
					"Is the trial really free?"
				],
				guidance: "Each question is a semantic disclosure control with aria-expanded and full keyboard operation. Questions and answers are fictional.",
				cta: {
					label: "Book a free first class",
					href: "https://tally.so/r/1WVXyO"
				}
			},
			"visit-details": {
				headline: "Come see the room.",
				body: "The studio is small on purpose. Call, write, or book the trial and we will reply to arrange your first visit.",
				items: [
					{
						title: "ADDRESS",
						body: "South Congress Ave, Suite 6, Austin, TX 78704"
					},
					{
						title: "OPENING HOURS",
						body: "Monday to Sunday, 7:00 to 19:00"
					},
					{
						title: "GETTING THERE",
						body: "Street parking nearby, a public lot one block away, and bus stops within a short walk."
					},
					{
						title: "PHONE",
						body: "(512) 555-0147"
					},
					{
						title: "EMAIL",
						body: "hello@lumestudio.example"
					}
				],
				links: [
					{
						label: "(512) 555-0147",
						href: "tel:+15125550147"
					},
					{
						label: "hello@lumestudio.example",
						href: "mailto:hello@lumestudio.example"
					},
					{
						label: "Book the free trial",
						href: "https://tally.so/r/1WVXyO"
					}
				],
				cta: {
					label: "Book the free trial",
					href: "https://tally.so/r/1WVXyO"
				},
				texts: [
					"Come see the room.",
					"The studio is small on purpose. Call, write, or book the trial and we will reply to arrange your first visit.",
					"ADDRESS",
					"South Congress Ave, Suite 6, Austin, TX 78704",
					"OPENING HOURS",
					"Monday to Sunday, 7:00 to 19:00",
					"GETTING THERE",
					"Street parking nearby, a public lot one block away, and bus stops within a short walk.",
					"PHONE",
					"(512) 555-0147",
					"EMAIL",
					"hello@lumestudio.example",
					"Book the free trial"
				],
				guidance: "The street address appears here and nowhere else on the page. Opening hours are the only schedule shown anywhere; booking stays a request. Map holds at 1.65:1 in the right four columns (assets/visit-details/map.svg)."
			},
			footer: {
				eyebrow: "EXPLORE",
				body: "A calmer way to move.",
				paragraphs: [
					"A calmer way to move.",
					"© 2026 Lume Studio",
					"Concept project. Names, prices, reviews and contact details are fictional."
				],
				items: [
					{
						title: "Classes",
						meta: "#about-classes"
					},
					{
						title: "Pricing",
						meta: "#pricing"
					},
					{
						title: "First visit",
						meta: "#about-first-visit"
					},
					{
						title: "FAQ",
						meta: "#faq"
					},
					{
						title: "Our studio",
						meta: "#about-introduction"
					},
					{
						title: "Your first visit",
						meta: "#about-first-visit"
					},
					{
						title: "Instructors",
						meta: "#about-instructors"
					},
					{
						title: "Reviews",
						meta: "#about-testimonials"
					}
				],
				links: [
					{
						label: "Classes",
						href: "#about-classes"
					},
					{
						label: "Pricing",
						href: "#pricing"
					},
					{
						label: "First visit",
						href: "#about-first-visit"
					},
					{
						label: "FAQ",
						href: "#faq"
					},
					{
						label: "Our studio",
						href: "#about-introduction"
					},
					{
						label: "Your first visit",
						href: "#about-first-visit"
					},
					{
						label: "Instructors",
						href: "#about-instructors"
					},
					{
						label: "Reviews",
						href: "#about-testimonials"
					},
					{
						label: "hello@lumestudio.example",
						href: "mailto:hello@lumestudio.example"
					},
					{
						label: "@lumestudio.atx",
						href: "https://www.instagram.com/lumestudio.atx"
					},
					{
						label: "Book a trial",
						href: "https://tally.so/r/1WVXyO"
					}
				],
				cta: {
					label: "Book a trial",
					href: "https://tally.so/r/1WVXyO"
				},
				ariaLabels: ["Lume Studio, back to the top of the page"],
				texts: [
					"A calmer way to move.",
					"EXPLORE",
					"Classes",
					"Pricing",
					"First visit",
					"FAQ",
					"ABOUT US",
					"Our studio",
					"Your first visit",
					"Instructors",
					"Reviews",
					"hello@lumestudio.example",
					"@lumestudio.atx",
					"Book a trial",
					"© 2026 Lume Studio",
					"Concept project. Names, prices, reviews and contact details are fictional."
				],
				guidance: "Compact two-column light footer. Left: logo.svg unaltered. Right: navigation. Beneath: email and Instagram with icons, then the legal line with the fiction disclosure."
			}
		},
		missingSections: []
	} },
	notFound: {
		title: "Page not found",
		description: "The page you are looking for does not exist or has moved.",
		backHome: "Back to home"
	}
};
// src/static-data/index.ts
var indexSections = siteContent.pages.index.sections;
var indexPageCopy = {
	header: indexSections.header,
	hero: indexSections.hero,
	aboutIntroduction: indexSections["about-introduction"],
	aboutClasses: indexSections["about-classes"],
	aboutFirstVisit: indexSections["about-first-visit"],
	aboutInstructors: indexSections["about-instructors"],
	aboutTestimonials: indexSections["about-testimonials"],
	pricing: indexSections.pricing,
	faq: indexSections.faq,
	visitDetails: indexSections["visit-details"],
	footer: indexSections.footer
};
siteContent.notFound;
var shellCopy = { skipToContent: "Skip to content" };
// src/components/sections/header/scripts/header-labels.ts
var headerLabels = {
	primaryNav: "Primary",
	mobileNav: "Mobile",
	menu: "Menu",
	openMenu: "Open menu",
	closeMenu: "Close menu"
};
// src/components/sections/header/components/MenuButton.astro
var $$MenuButton = createComponent(($$result, $$props, $$slots) => {
	return renderTemplate`${maybeRenderHead($$result)}<button type="button" data-menu-toggle aria-expanded="false" aria-controls="mobile-menu"${addAttribute(headerLabels.openMenu, "aria-label")} class="group inline-flex h-11 min-w-11 items-center justify-end gap-3 bg-transparent p-0 text-xs leading-3.5 font-semibold tracking-[0.08em]"><span class="hidden md:inline">${headerLabels.menu}</span><span aria-hidden="true" class="relative inline-block h-3 w-5"><span class="absolute top-0.75 left-0 h-px w-5 bg-current transition-all duration-300 group-aria-expanded:top-1.5 group-aria-expanded:rotate-45"></span><span class="absolute top-2.25 left-0 h-px w-5 bg-current transition-all duration-300 group-aria-expanded:top-1.5 group-aria-expanded:-rotate-45"></span></span></button>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/components/MenuButton.astro", void 0);
// src/components/sections/header/components/MobileMenu.astro
createAstro("https://astro.build");
var $$MobileMenu = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$MobileMenu;
	const { navigation } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<div id="mobile-menu" data-mobile-panel hidden class="absolute inset-x-0 top-full max-h-[calc(100svh-4rem)] overflow-y-auto border-b border-line bg-surface-warm px-5 pt-3 pb-9 md:max-h-[calc(100svh-4.75rem)] md:px-6 md:pt-5 lg:hidden"><nav${addAttribute(headerLabels.mobileNav, "aria-label")}><p class="mt-1.5 mb-1 text-xs font-semibold tracking-[0.08em] text-muted uppercase">${navigation.aboutLabel}</p><ul class="grid">${navigation.aboutLinks.map((link) => renderTemplate`<li><a${addAttribute(link.href, "href")} class="block border-l border-line py-2.75 pl-4 text-sm leading-6 tracking-[0.01em] hover:underline hover:decoration-primary hover:underline-offset-4">${link.label}</a></li>`)}</ul><ul class="mt-3 grid border-t border-line pt-3">${navigation.mobileLinks.map((link) => renderTemplate`<li><a${addAttribute(link.href, "href")} class="block py-2.75 text-sm leading-6 tracking-[0.01em] hover:underline hover:decoration-primary hover:underline-offset-4">${link.label}</a></li>`)}</ul><div class="mt-6 md:hidden">${renderComponent($$result, "CtaLink", $$CtaLink, {
		"href": navigation.cta.href,
		"label": navigation.cta.label,
		"fullWidth": true
	})}</div></nav></div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/components/MobileMenu.astro", void 0);
// src/components/sections/header/components/AboutDropdown.astro
createAstro("https://astro.build");
var $$AboutDropdown = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$AboutDropdown;
	const { label, links } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<div data-about-dropdown class="relative"><button type="button" data-about-toggle aria-expanded="false" aria-controls="about-menu" class="group relative inline-flex items-center gap-1.75 py-2 text-sm leading-4.5 tracking-[0.03em] text-text after:absolute after:inset-x-0 after:bottom-0.75 after:h-px after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 focus-visible:after:scale-x-100"><span>${label}</span>${renderComponent($$result, "FiChevronDown", FiChevronDown, {
		"aria-hidden": "true",
		"className": "size-3 shrink-0 transition-transform duration-300 group-aria-expanded:rotate-180"
	})}</button><div id="about-menu" data-about-panel hidden class="motion-drop-in absolute top-full -left-5.5 z-20 mt-2.5 min-w-72 rounded-xl border border-line bg-surface-warm py-1.25"><ul>${links.map((link, index) => renderTemplate`<li${addAttribute([index > 0 && "border-t border-line"], "class:list")}><a${addAttribute(link.href, "href")} class="group/item grid grid-cols-[1.75rem_minmax(0,1fr)] items-baseline gap-2.5 px-5 py-3 text-sm leading-4.5 tracking-[0.02em] text-text"><span aria-hidden="true" class="font-display text-sm leading-4.5 text-muted tabular-nums">${String(index + 1).padStart(2, "0")}</span><span class="group-hover/item:underline group-hover/item:decoration-primary group-hover/item:underline-offset-4 group-focus-visible/item:underline group-focus-visible/item:decoration-primary group-focus-visible/item:underline-offset-4">${link.label}</span></a></li>`)}</ul></div></div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/components/AboutDropdown.astro", void 0);
// src/components/sections/header/components/NavLink.astro
createAstro("https://astro.build");
var $$NavLink = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$NavLink;
	const { href, label } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<a${addAttribute(href, "href")} class="relative inline-flex items-center py-2 text-sm leading-4.5 tracking-[0.03em] text-text after:absolute after:inset-x-0 after:bottom-0.75 after:h-px after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 focus-visible:after:scale-x-100">${label}</a>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/components/NavLink.astro", void 0);
// src/components/sections/header/components/PrimaryNav.astro
createAstro("https://astro.build");
var $$PrimaryNav = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$PrimaryNav;
	const { navigation } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<nav${addAttribute(headerLabels.primaryNav, "aria-label")} class="hidden items-center gap-7.5 lg:flex">${renderComponent($$result, "AboutDropdown", $$AboutDropdown, {
		"label": navigation.aboutLabel,
		"links": navigation.aboutLinks
	})}${navigation.primaryLinks.map((link) => renderTemplate`${renderComponent($$result, "NavLink", $$NavLink, {
		"href": link.href,
		"label": link.label
	})}`)}<div class="ml-15">${renderComponent($$result, "CtaLink", $$CtaLink, {
		"href": navigation.cta.href,
		"label": navigation.cta.label,
		"size": "sm",
		"class": "normal-case!"
	})}</div></nav>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/components/PrimaryNav.astro", void 0);
// src/components/sections/header/scripts/navigation.ts
function buildHeaderNavigation(copy) {
	const aboutLinks = copy.items.flatMap((item) => item.meta ? [{
		label: item.title,
		href: item.meta
	}] : []);
	const aboutHrefs = new Set(aboutLinks.map((link) => link.href));
	const linkByLabel = new Map(copy.links.map((link) => [link.label, link]));
	const aboutLabel = copy.texts[0] ?? copy.cta.label;
	const primaryLinks = copy.texts.slice(1).filter((label) => label !== copy.cta.label).flatMap((label) => {
		const link = linkByLabel.get(label);
		return link ? [link] : [];
	});
	return {
		aboutLabel,
		aboutLinks,
		primaryLinks,
		mobileLinks: primaryLinks.filter((link) => !aboutHrefs.has(link.href)),
		cta: copy.cta
	};
}
// src/components/sections/header/index.astro
createAstro("https://astro.build");
var $$Index$10 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$10;
	const { copy } = Astro.props;
	const navigation = buildHeaderNavigation(copy);
	return renderTemplate`${maybeRenderHead($$result)}<header id="header" data-header data-section="header" data-scrolled="false" data-open="false" class="group fixed inset-x-0 top-0 z-40 border-b border-transparent bg-surface-warm text-text"><a href="#main" class="fixed top-3 left-3 z-50 -translate-y-[160%] border border-line bg-surface-warm px-5 py-3 text-sm tracking-wide transition-transform duration-200 focus:translate-y-0 focus:underline focus:decoration-primary focus:underline-offset-4">${shellCopy.skipToContent}</a><span aria-hidden="true" class="pointer-events-none absolute inset-x-0 top-0 -bottom-0.25 bg-[linear-gradient(180deg,#efece7_0%,#c9c3bc_100%)] transition-opacity duration-[0.35s] ease-[var(--ease)] group-data-[scrolled=true]:opacity-0 group-data-[open=true]:opacity-0"></span><span aria-hidden="true" class="pointer-events-none absolute inset-x-0 -bottom-0.25 h-px bg-transparent group-data-[open=true]:bg-line group-data-[scrolled=true]:bg-line"></span><div class="relative z-10 mx-auto flex h-16 w-full max-w-[calc(var(--container)+4.5rem)] items-center justify-between gap-5 px-5 md:h-19 md:gap-8 md:px-6 lg:px-9"><a href="#global"${addAttribute(copy.ariaLabels[0], "aria-label")} class="inline-flex shrink-0 items-center">${renderComponent($$result, "Image", $$Image, {
		"src": logo_default,
		"alt": site.name,
		"width": 136,
		"height": 67,
		"class": "h-auto w-18 md:w-21"
	})}</a><div class="flex items-center gap-7">${renderComponent($$result, "PrimaryNav", $$PrimaryNav, { "navigation": navigation })}<div class="flex items-center gap-7 lg:hidden"><span class="hidden md:block">${renderComponent($$result, "CtaLink", $$CtaLink, {
		"href": navigation.cta.href,
		"label": navigation.cta.label,
		"size": "sm",
		"class": "normal-case!"
	})}</span>${renderComponent($$result, "MenuButton", $$MenuButton, {})}</div></div></div>${renderComponent($$result, "MobileMenu", $$MobileMenu, { "navigation": navigation })}${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/index.astro?astro&type=script&index=0&lang.ts")}${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/index.astro?astro&type=script&index=1&lang.ts")}${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/index.astro?astro&type=script&index=2&lang.ts")}</header>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/header/index.astro", void 0);
// src/assets/hero/hero-presentation-video.mp4
var hero_presentation_video_default = "/_astro/hero-presentation-video.C2yJJ6OM.mp4";
// src/assets/hero/film-still.png
var film_still_default = createImageAsset({
	"src": "/_astro/film-still.BUA0d5Tm.png",
	"width": 1280,
	"height": 720,
	"format": "png"
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/assets/hero/film-still.png", false);
// src/assets/hero/fallback-poster.jpg
var fallback_poster_default = createImageAsset({
	"src": "/_astro/fallback-poster.BhRrMWx9.jpg",
	"width": 1280,
	"height": 1707,
	"format": "jpg",
	"orientation": 1
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/assets/hero/fallback-poster.jpg", false);
// src/components/sections/hero/components/FilmControl.astro
createAstro("https://astro.build");
var $$FilmControl = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$FilmControl;
	const { label } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<button type="button" data-hero-video-control aria-pressed="false" class="ml-auto inline-flex h-11 shrink-0 items-center gap-2.5 bg-transparent text-xs leading-none font-semibold tracking-[0.08em] text-[#f1e8dd] transition-colors duration-300 hover:text-ink-on-deep focus-visible:outline-offset-4 focus-visible:outline-ink-on-deep max-[27.1875rem]:ml-0 max-[27.1875rem]:self-start"><span aria-hidden="true" class="relative inline-flex size-3 shrink-0 items-center justify-center">${renderComponent($$result, "FiPause", FiPause, { "className": "absolute size-3 group-data-[paused=true]:hidden" })}${renderComponent($$result, "FiPlay", FiPlay, { "className": "absolute hidden size-3 group-data-[paused=true]:block" })}</span><span>${label}</span></button>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/hero/components/FilmControl.astro", void 0);
// src/components/sections/hero/components/HeroHeading.astro
createAstro("https://astro.build");
var $$HeroHeading = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$HeroHeading;
	const { heading } = Astro.props;
	const lineClasses = "motion-hero-in-heading inline-block text-[2.5rem] leading-[0.86] tracking-[var(--hero-track)] whitespace-nowrap min-[27.25rem]:text-[5rem] min-[56.3125rem]:text-[6.25rem] min-[64.0625rem]:text-[7.5rem] xl:text-[8.75rem] max-md:leading-[0.92] max-md:whitespace-normal";
	return renderTemplate`${maybeRenderHead($$result)}<h1 id="hero-title" class="mt-3.5 flex flex-wrap items-start gap-x-[0.3em] font-display font-medium text-ink-on-deep text-[5rem] min-[48rem]:text-[clamp(2.875rem,9.2vw,8.375rem)]"><span${addAttribute(lineClasses, "class")}>${heading.firstLine}</span><span${addAttribute([lineClasses, "mt-[0.3em]"], "class:list")}>${heading.secondLine}</span></h1>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/hero/components/HeroHeading.astro", void 0);
// src/components/sections/hero/components/HeroMedia.astro
createAstro("https://astro.build");
var $$HeroMedia = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$HeroMedia;
	const { poster, still, videoSrc } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<div aria-hidden="true" class="pointer-events-none absolute inset-0 origin-[50%_42%] scale-[var(--hero-scale)] will-change-transform max-md:scale-100"><video data-hero-video class="absolute inset-0 h-full w-full object-cover object-[50%_42%]" muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"><source${addAttribute(videoSrc, "src")} type="video/mp4"></video>${renderComponent($$result, "Image", $$Image, {
		"src": still,
		"alt": "",
		"aria-hidden": "true",
		"widths": [
			640,
			1024,
			1440
		],
		"sizes": "100vw",
		"loading": "lazy",
		"class": "absolute inset-0 z-10 h-full w-full object-cover object-[50%_42%] transition-opacity duration-500 group-data-[paused=false]:opacity-0"
	})}${renderComponent($$result, "Image", $$Image, {
		"src": poster,
		"alt": "",
		"aria-hidden": "true",
		"data-hero-poster": "true",
		"widths": [
			640,
			1024,
			1440,
			1920
		],
		"sizes": "100vw",
		"loading": "eager",
		"fetchpriority": "high",
		"class": "absolute inset-0 z-15 h-full w-full object-cover object-[50%_42%] transition-opacity duration-500 group-data-[poster=hidden]:opacity-0"
	})}<div aria-hidden="true"${addAttribute(["absolute inset-0 z-20", "bg-[linear-gradient(180deg,rgba(23,19,16,0.08)_0%,rgba(23,19,16,0.03)_20%,rgba(23,19,16,0.28)_38%,rgba(23,19,16,0.62)_50%,rgba(23,19,16,0.82)_66%,rgba(23,19,16,0.9)_84%,rgba(23,19,16,0.94)_100%)]"], "class:list")}></div><div aria-hidden="true"${addAttribute(["absolute inset-0 z-20", "bg-[linear-gradient(90deg,rgba(23,19,16,0.32)_0%,rgba(23,19,16,0.08)_58%,rgba(23,19,16,0)_100%)]"], "class:list")}></div></div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/hero/components/HeroMedia.astro", void 0);
// src/components/sections/hero/scripts/hero-content.ts
function splitHeroHeadline(headline) {
	const trimmed = headline.trim();
	const words = trimmed.split(/\s+/);
	if (words.length < 2) return {
		firstLine: trimmed,
		secondLine: ""
	};
	const middle = trimmed.length / 2;
	let width = 0;
	let splitIndex = 1;
	for (let index = 0; index < words.length - 1; index += 1) {
		width += words[index].length + (index > 0 ? 1 : 0);
		splitIndex = index + 1;
		if (width >= middle) break;
	}
	return {
		firstLine: words.slice(0, splitIndex).join(" "),
		secondLine: words.slice(splitIndex).join(" ")
	};
}
function resolveFilmControlLabel(copy) {
	const heading = splitHeroHeadline(copy.headline);
	const knownCopy = /* @__PURE__ */ new Set([
		copy.eyebrow,
		copy.headline,
		heading.firstLine,
		heading.secondLine,
		copy.cta.label
	]);
	const candidates = copy.texts.filter((text) => !knownCopy.has(text));
	return candidates.find((text) => text !== text.toUpperCase()) ?? candidates[0] ?? copy.cta.label;
}
function toSentenceCase(value) {
	const lowerCased = value.toLocaleLowerCase();
	return lowerCased.charAt(0).toLocaleUpperCase() + lowerCased.slice(1);
}
// src/components/sections/hero/index.astro
createAstro("https://astro.build");
var $$Index$9 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$9;
	const { copy } = Astro.props;
	const eyebrow = toSentenceCase(copy.eyebrow);
	const heading = splitHeroHeadline(copy.headline);
	const filmControlLabel = resolveFilmControlLabel(copy);
	return renderTemplate`${maybeRenderHead($$result)}<section id="hero" data-section="hero" data-hero data-poster="visible" data-paused="false" aria-labelledby="hero-title" class="group relative isolate flex min-h-svh items-end overflow-hidden bg-surface-deep">${renderComponent($$result, "HeroMedia", $$HeroMedia, {
		"poster": fallback_poster_default,
		"still": film_still_default,
		"videoSrc": hero_presentation_video_default
	})}<div aria-hidden="true" class="pointer-events-none absolute inset-x-0 top-0 z-20 h-40 bg-[linear-gradient(180deg,rgba(250,248,244,0.9)_0%,rgba(250,248,244,0.6)_40%,rgba(250,248,244,0.3)_60%,rgba(250,248,244,0.1)_80%,rgba(250,248,244,0)_100%)]"></div><div class="relative z-30 mx-auto flex w-[calc(100%-2.5rem)] max-w-[var(--container)] flex-col pt-26 pb-10 md:w-[calc(100%-3rem)] md:pt-33 md:pb-[clamp(2.25rem,6vh,4rem)] xl:w-[calc(100%-4.5rem)]"><div class="mx-auto w-max max-w-full max-md:w-full"><p class="motion-hero-in-eyebrow text-xs leading-[1.4] font-semibold tracking-[0.1em] text-[#f1e8dd]">${eyebrow}</p>${renderComponent($$result, "HeroHeading", $$HeroHeading, { "heading": heading })}<div class="mt-[clamp(1.75rem,4vh,2.75rem)] flex w-full flex-wrap items-center justify-between gap-x-9 gap-y-4 max-[27.1875rem]:flex-col max-[27.1875rem]:items-start max-[27.1875rem]:gap-4.5">${renderComponent($$result, "CtaLink", $$CtaLink, {
		"href": copy.cta.href,
		"label": copy.cta.label,
		"variant": "solid",
		"tone": "inverse",
		"size": "md",
		"class": "motion-hero-in-action normal-case! focus-visible:outline-ink-on-deep"
	})}${renderComponent($$result, "FilmControl", $$FilmControl, { "label": filmControlLabel })}</div></div></div><p class="sr-only">${"The background film shows a light-filled Pilates studio with mats on a pale wood floor, waiting for a small class."}</p>${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/hero/index.astro?astro&type=script&index=0&lang.ts")}${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/hero/index.astro?astro&type=script&index=1&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/hero/index.astro", void 0);
// src/components/ui/SectionHeading.astro
createAstro("https://astro.build");
var $$SectionHeading = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$SectionHeading;
	const { id, size = "fixed", tone = "default", class: className, ...rest } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<h2${addAttribute(id, "id")}${addAttribute([
		"font-display font-medium text-balance",
		{
			fixed: "text-5xl leading-none tracking-[-0.028em]",
			fluid: "text-[clamp(3rem,5.3vw,4.75rem)] leading-[0.95] tracking-[-0.033em]"
		}[size],
		{
			default: "text-text",
			inverse: "text-[#ded3c4]"
		}[tone],
		className
	], "class:list")}${spreadAttributes(rest)}>${renderSlot($$result, $$slots["default"])}</h2>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/ui/SectionHeading.astro", void 0);
// src/components/sections/about-introduction/components/IntroHeading.astro
createAstro("https://astro.build");
var $$IntroHeading = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$IntroHeading;
	const { heading } = Astro.props;
	return renderTemplate`${renderComponent($$result, "SectionHeading", $$SectionHeading, {
		"id": "intro-title",
		"data-reveal": true,
		"size": "fluid",
		"class": "motion-stagger-1 max-w-[50.375rem] min-[64.0625rem]:col-start-1 min-[64.0625rem]:max-w-none"
	}, { "default": ($$result) => renderTemplate`${heading.firstLine}${maybeRenderHead($$result)}<br><span class="inline-block pl-[clamp(1.5rem,5.6vw,5.5rem)] max-md:pl-0">${heading.secondLine}</span>` })}`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-introduction/components/IntroHeading.astro", void 0);
// src/assets/about-introduction/studio-structure.png
var studio_structure_default = createImageAsset({
	"src": "/_astro/studio-structure.DjETTR-r.png",
	"width": 1264,
	"height": 842,
	"format": "png"
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/assets/about-introduction/studio-structure.png", false);
// src/components/sections/about-introduction/components/StudioPlate.astro
createAstro("https://astro.build");
var $$StudioPlate = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$StudioPlate;
	const { alt } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<figure data-drift class="relative mx-auto mt-0 aspect-[2.1] w-[calc(100%-2.5rem)] max-w-[var(--container)] overflow-hidden min-[56.25rem]:w-[calc(100%-4.5rem)]">${renderComponent($$result, "Image", $$Image, {
		"src": studio_structure_default,
		"alt": alt,
		"format": "png",
		"loading": "lazy",
		"decoding": "async",
		"class": "absolute inset-0 size-full object-cover"
	})}</figure>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-introduction/components/StudioPlate.astro", void 0);
// src/components/sections/about-introduction/scripts/about-introduction-content.ts
function formatEyebrow(value) {
	const lowerCased = value.toLocaleLowerCase();
	return lowerCased.charAt(0).toLocaleUpperCase() + lowerCased.slice(1);
}
function splitIntroHeadline(copy) {
	const headline = copy.headline.trim();
	const secondLine = copy.texts.map((text) => text.trim()).find((text) => text.length > 0 && text !== headline && headline.endsWith(text));
	if (!secondLine) return {
		firstLine: headline,
		secondLine: ""
	};
	return {
		firstLine: headline.slice(0, headline.length - secondLine.length).trim(),
		secondLine
	};
}
var studioPlateAlt = "The Lume studio practice room in natural light.";
// src/components/sections/about-introduction/index.astro
createAstro("https://astro.build");
var $$Index$8 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$8;
	const { copy } = Astro.props;
	const eyebrow = formatEyebrow(copy.eyebrow);
	const heading = splitIntroHeadline(copy);
	return renderTemplate`${maybeRenderHead($$result)}<section id="about-introduction" data-section="about-introduction" aria-labelledby="intro-title" class="bg-surface pb-[clamp(3rem,6vw,5rem)]"><div${addAttribute("mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[56.25rem]:w-[calc(100%-4.5rem)]", "class")}><div class="flex min-h-[52svh] flex-col justify-center pt-24 pb-16 max-[56.25rem]:min-h-0 max-[56.25rem]:pt-22 max-md:pt-20 max-md:pb-12 min-[64.0625rem]:grid min-[64.0625rem]:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] min-[64.0625rem]:content-center min-[64.0625rem]:items-end min-[64.0625rem]:gap-x-[clamp(3rem,5.5vw,6rem)]"><p data-reveal class="mb-[clamp(2rem,5vh,3.5rem)] text-[0.6875rem] leading-3.5 font-semibold tracking-[0.08em] text-muted uppercase min-[64.0625rem]:col-span-full">${eyebrow}</p>${renderComponent($$result, "IntroHeading", $$IntroHeading, { "heading": heading })}<p data-reveal class="motion-stagger-2 mt-7 max-w-[40rem] text-[0.9375rem] leading-[1.6] text-body-ink min-[64.0625rem]:col-start-2 min-[64.0625rem]:mt-0 min-[64.0625rem]:max-w-none min-[64.0625rem]:pb-1.5">${copy.body}</p></div></div>${renderComponent($$result, "StudioPlate", $$StudioPlate, { "alt": studioPlateAlt })}${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-introduction/index.astro?astro&type=script&index=0&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-introduction/index.astro", void 0);
// src/components/sections/about-classes/components/ClassRow.astro
createAstro("https://astro.build");
var $$ClassRow = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$ClassRow;
	const { format: classFormat, secondary = false } = Astro.props;
	const bodyClasses = classFormat.reversed ? "col-start-4 col-span-5 row-start-1 min-[80rem]:col-start-6 max-[56.1875rem]:col-span-full" : "col-start-1 col-span-5 min-[80rem]:col-start-1";
	const mediaClasses = classFormat.reversed ? "col-start-1 col-span-3 row-start-1 min-[80rem]:col-span-4" : "col-start-6 col-span-3 min-[80rem]:col-start-7 min-[80rem]:col-span-4";
	return renderTemplate`${maybeRenderHead($$result)}<article data-reveal class="grid grid-cols-8 items-center gap-6 border-b border-line py-7.5 min-[80rem]:grid-cols-10 min-[80rem]:gap-9 min-[80rem]:py-9 max-[56.1875rem]:block max-[56.1875rem]:py-7"><div${addAttribute([bodyClasses], "class:list")}><h3 class="font-display text-[2.5rem] leading-[1.05] font-medium tracking-[-0.033em] text-text max-[79.9375rem]:text-4xl max-[56.1875rem]:text-[2.125rem] max-md:text-[2rem]">${classFormat.title}</h3><p class="mt-3 max-w-[26.25rem] text-[0.9375rem] leading-[1.6] text-body-ink max-[79.9375rem]:max-w-xs max-[63.9375rem]:max-w-75 max-[56.1875rem]:max-w-none">${classFormat.description}</p></div><figure data-drift${addAttribute([
		mediaClasses,
		"relative aspect-[1.33] overflow-hidden bg-[#e9e3da] max-[56.1875rem]:mt-5.5 max-[56.1875rem]:w-full max-md:mt-5",
		secondary ? "md:max-lg:hidden" : void 0
	], "class:list")}>${renderComponent($$result, "Image", $$Image, {
		"src": classFormat.image,
		"alt": classFormat.alt,
		"loading": "lazy",
		"decoding": "async",
		"class": "absolute inset-0 size-full object-cover"
	})}</figure></article>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-classes/components/ClassRow.astro", void 0);
// src/assets/about-classes/class-small-group.jpg
var class_small_group_default = createImageAsset({
	"src": "/_astro/class-small-group.CSLEi_CX.jpg",
	"width": 1280,
	"height": 853,
	"format": "jpg",
	"orientation": 1
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/assets/about-classes/class-small-group.jpg", false);
// src/assets/about-classes/class-private.jpg
var class_private_default = createImageAsset({
	"src": "/_astro/class-private.STbPsSYr.jpg",
	"width": 1280,
	"height": 714,
	"format": "jpg"
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/assets/about-classes/class-private.jpg", false);
// src/assets/about-classes/class-trial.jpg
var class_trial_default = createImageAsset({
	"src": "/_astro/class-trial.ChFRSgL2.jpg",
	"width": 1280,
	"height": 853,
	"format": "jpg",
	"orientation": 1
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/assets/about-classes/class-trial.jpg", false);
// src/components/sections/about-classes/scripts/about-classes-content.ts
var classMedia = [
	{
		image: class_small_group_default,
		alt: "A small group class practising on mats with an instructor nearby.",
		reversed: false
	},
	{
		image: class_private_default,
		alt: "A one-to-one Pilates session in the studio.",
		reversed: true
	},
	{
		image: class_trial_default,
		alt: "A first class at Lume Studio.",
		reversed: false
	}
];
function resolveFormatTitles(copy) {
	const reserved = new Set([
		copy.eyebrow,
		copy.headline,
		copy.body,
		...copy.paragraphs
	].map((value) => value.trim()));
	return copy.texts.map((value) => value.trim()).filter((value) => value.length > 0 && !reserved.has(value));
}
function resolveClassFormats(copy) {
	const titles = resolveFormatTitles(copy);
	return classMedia.map((media, index) => ({
		...media,
		title: titles[index] ?? "",
		description: copy.paragraphs[index] ?? ""
	}));
}
// src/components/sections/about-classes/index.astro
createAstro("https://astro.build");
var $$Index$7 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$7;
	const { copy } = Astro.props;
	const classFormats = resolveClassFormats(copy);
	return renderTemplate`${maybeRenderHead($$result)}<section id="about-classes" data-section="about-classes" aria-labelledby="classes-title" class="bg-surface-warm py-[clamp(5rem,9vw,8rem)] max-md:pt-18 max-md:pb-20"><div${addAttribute("mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[56.25rem]:w-[calc(100%-3rem)] min-[80rem]:w-[calc(100%-4.5rem)]", "class")}><p data-reveal class="mb-[clamp(2.25rem,5vw,4rem)] text-[0.6875rem] leading-3.5 font-semibold tracking-[0.08em] text-muted uppercase max-md:mb-8">${copy.eyebrow}</p>${renderComponent($$result, "SectionHeading", $$SectionHeading, {
		"id": "classes-title",
		"data-reveal": true,
		"class": "max-w-[55rem]"
	}, { "default": ($$result) => renderTemplate`${copy.headline}` })}<div class="mt-[clamp(3rem,6vw,4.5rem)] border-t border-line max-md:mt-9">${classFormats.map((classFormat, index) => renderTemplate`${renderComponent($$result, "ClassRow", $$ClassRow, {
		"format": classFormat,
		"secondary": index > 0
	})}`)}</div></div>${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-classes/index.astro?astro&type=script&index=0&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-classes/index.astro", void 0);
// src/components/sections/about-first-visit/components/FirstVisitStep.astro
createAstro("https://astro.build");
var $$FirstVisitStep = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$FirstVisitStep;
	const { step } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<li data-reveal class="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-6 border-b border-line py-8 max-md:grid-cols-[2.5rem_minmax(0,1fr)] max-md:gap-4 max-md:py-6.5"><span aria-hidden="true" class="font-display text-[2.5rem] leading-[0.9] font-medium tracking-[-0.03em] text-muted max-md:text-3xl">${step.number}</span><div><h3 class="text-3xl leading-[1.3] font-normal tracking-[0.005em] text-balance text-text">${step.title}</h3><p class="mt-2.5 max-w-[35rem] text-[0.9375rem] leading-[1.6] text-body-ink">${step.body}</p></div></li>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-first-visit/components/FirstVisitStep.astro", void 0);
// src/components/sections/about-first-visit/scripts/about-first-visit-content.ts
function formatStepNumber(index) {
	return String(index + 1).padStart(2, "0");
}
function resolveFirstVisitSteps(copy) {
	return copy.items.map((item, index) => ({
		number: formatStepNumber(index),
		title: item.title,
		body: item.body ?? ""
	}));
}
// src/components/sections/about-first-visit/index.astro
createAstro("https://astro.build");
var $$Index$6 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$6;
	const { copy } = Astro.props;
	const steps = resolveFirstVisitSteps(copy);
	return renderTemplate`${maybeRenderHead($$result)}<section id="about-first-visit" data-section="about-first-visit" aria-labelledby="first-visit-title" class="bg-surface pt-[clamp(5rem,9vw,7.5rem)] pb-[clamp(5.5rem,10vw,8.25rem)]"><div${addAttribute(["mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[56.25rem]:w-[calc(100%-3rem)] min-[80rem]:w-[calc(100%-4.5rem)]", "min-[64.0625rem]:grid min-[64.0625rem]:grid-cols-10 min-[64.0625rem]:gap-6 min-[80rem]:gap-9"], "class:list")}><div class="min-[64.0625rem]:col-span-6"><p data-reveal class="mb-[clamp(2rem,4vw,3rem)] text-[0.6875rem] leading-3.5 font-semibold tracking-[0.12em] text-muted uppercase">${copy.eyebrow}</p>${renderComponent($$result, "SectionHeading", $$SectionHeading, {
		"id": "first-visit-title",
		"data-reveal": true,
		"class": "max-w-[50.375rem]"
	}, { "default": ($$result) => renderTemplate`${copy.headline}` })}<p data-reveal class="mt-5 max-w-[27.5rem] text-[0.9375rem] leading-[1.6] text-body-ink">${copy.body}</p><ol class="mt-[clamp(2.5rem,5vw,4rem)] max-w-[56.25rem] border-t border-line">${steps.map((step) => renderTemplate`${renderComponent($$result, "FirstVisitStep", $$FirstVisitStep, { "step": step })}`)}</ol></div></div>${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-first-visit/index.astro?astro&type=script&index=0&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-first-visit/index.astro", void 0);
// src/components/sections/about-instructors/components/InstructorProfile.astro
createAstro("https://astro.build");
var $$InstructorProfile = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$InstructorProfile;
	const { profile, staggered = false } = Astro.props;
	const articleClasses = profile.position === "founder" ? "min-[48rem]:ml-[clamp(0.75rem,1.6vw,1.75rem)]" : "min-[48rem]:justify-self-end";
	const imageClasses = profile.position === "founder" ? "object-[50%_16%]" : "object-[50%_40%]";
	return renderTemplate`${maybeRenderHead($$result)}<article data-reveal${addAttribute([
		articleClasses,
		staggered ? "motion-stagger-3" : void 0,
		"w-full max-w-[28.75rem] max-md:max-w-none"
	], "class:list")}><header class="mb-5"><h3 class="font-display text-[2.5rem] leading-[1.05] font-medium tracking-[-0.033em] text-text">${profile.name}</h3><p class="mt-2 flex items-center gap-2.5 text-[0.6875rem] leading-3.5 font-semibold tracking-[0.08em] text-muted uppercase"><span aria-hidden="true" class="h-px w-5.5 flex-none bg-line"></span>${profile.role}</p><p class="mt-2.5 max-w-[26.25rem] text-[0.9375rem] leading-[1.6] text-body-ink">${profile.description}</p></header><figure data-drift class="relative aspect-[5/6] overflow-hidden bg-[#e9e3da] max-md:aspect-[4/5]">${renderComponent($$result, "Image", $$Image, {
		"src": profile.image,
		"alt": profile.alt,
		"loading": "lazy",
		"decoding": "async",
		"class:list": ["absolute inset-0 size-full object-cover", imageClasses]
	})}</figure></article>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-instructors/components/InstructorProfile.astro", void 0);
// src/assets/about-instructors/instructor-founder.jpg
var instructor_founder_default = createImageAsset({
	"src": "/_astro/instructor-founder.DcoBzgcY.jpg",
	"width": 1920,
	"height": 2880,
	"format": "jpg"
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/assets/about-instructors/instructor-founder.jpg", false);
// src/assets/about-instructors/instructor-senior.jpg
var instructor_senior_default = createImageAsset({
	"src": "/_astro/instructor-senior.B68mUh1K.jpg",
	"width": 1920,
	"height": 2131,
	"format": "jpg"
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/assets/about-instructors/instructor-senior.jpg", false);
// src/components/sections/about-instructors/scripts/about-instructors-content.ts
var instructorMedia = [{
	position: "founder",
	image: instructor_founder_default
}, {
	position: "senior",
	image: instructor_senior_default
}];
function resolveInstructorNames(copy) {
	const reserved = new Set([
		copy.headline,
		copy.body,
		...copy.paragraphs
	].map((value) => value.trim()));
	return copy.texts.map((value) => value.trim()).filter((value) => value.length > 0 && !reserved.has(value));
}
function createAltText(name, role) {
	return `Portrait of ${name}, ${role.toLowerCase()}.`;
}
function resolveInstructorProfiles(copy) {
	const names = resolveInstructorNames(copy);
	return instructorMedia.map((media, index) => {
		const name = names[index] ?? "";
		const role = copy.paragraphs[index * 2] ?? "";
		const description = copy.paragraphs[index * 2 + 1] ?? "";
		return {
			...media,
			name,
			role,
			description,
			alt: createAltText(name, role)
		};
	});
}
// src/components/sections/about-instructors/index.astro
createAstro("https://astro.build");
var $$Index$5 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$5;
	const { copy } = Astro.props;
	const profiles = resolveInstructorProfiles(copy);
	return renderTemplate`${maybeRenderHead($$result)}<section id="about-instructors" data-section="about-instructors" aria-labelledby="instructors-title" class="bg-surface-warm py-[clamp(5rem,9vw,8rem)] max-md:pt-18 max-md:pb-20"><div${addAttribute("mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[56.25rem]:w-[calc(100%-3rem)] min-[80rem]:w-[calc(100%-4.5rem)]", "class")}>${renderComponent($$result, "SectionHeading", $$SectionHeading, {
		"id": "instructors-title",
		"data-reveal": true
	}, { "default": ($$result) => renderTemplate`${copy.headline}` })}<div class="mt-8 grid grid-cols-1 justify-items-start gap-12 min-[48rem]:mt-[clamp(3rem,5vw,5rem)] min-[48rem]:grid-cols-2 min-[48rem]:gap-[clamp(3.5rem,6vw,7rem)] max-md:justify-items-stretch">${profiles.map((profile, index) => renderTemplate`${renderComponent($$result, "InstructorProfile", $$InstructorProfile, {
		"profile": profile,
		"staggered": index > 0
	})}`)}</div></div>${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-instructors/index.astro?astro&type=script&index=0&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-instructors/index.astro", void 0);
// src/components/sections/about-testimonials/components/TestimonialQuote.astro
createAstro("https://astro.build");
var $$TestimonialQuote = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$TestimonialQuote;
	const { testimonial, layout } = Astro.props;
	const layoutClasses = {
		lead: "min-[64.0625rem]:col-span-5 min-[64.0625rem]:col-start-6 min-[64.0625rem]:row-start-1",
		left: "min-[64.0625rem]:col-span-5 min-[64.0625rem]:col-start-1 min-[64.0625rem]:row-start-2",
		right: "min-[64.0625rem]:col-span-5 min-[64.0625rem]:col-start-6 min-[64.0625rem]:row-start-3"
	};
	const captionClasses = layout === "lead" ? "mb-5 text-[0.6875rem] leading-3.5 font-semibold tracking-[0.09em] text-muted uppercase" : "mb-4 text-[0.6875rem] leading-3.5 font-semibold tracking-[0.09em] text-muted uppercase";
	const quoteClasses = layout === "lead" ? "font-display text-[clamp(1.6875rem,3.3vw,2.875rem)] leading-[1.04] font-medium tracking-[-0.03em] text-balance text-muted max-md:text-[1.5rem]" : "font-display text-[clamp(1.375rem,2.5vw,2.25rem)] leading-[1.04] font-medium tracking-[-0.03em] text-balance text-muted max-md:text-[1.25rem]";
	return renderTemplate`${maybeRenderHead($$result)}<figure data-reveal${addAttribute([layoutClasses[layout], "border-t border-line py-9 max-md:py-7"], "class:list")}><figcaption${addAttribute(captionClasses, "class")}>${testimonial.speaker}${testimonial.detail && renderTemplate`<span class="whitespace-pre before:content-['_·_'] min-[48rem]:before:content-['__·__']">${testimonial.detail}</span>`}</figcaption><blockquote><p${addAttribute([quoteClasses, "before:content-['“'] after:content-['”']"], "class:list")}>${testimonial.quote}</p></blockquote></figure>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-testimonials/components/TestimonialQuote.astro", void 0);
// src/components/sections/about-testimonials/scripts/testimonials-content.ts
function resolveDetail(name, texts) {
	return texts.map((value) => value.trim()).filter((value) => value.length > 0 && value !== name && name.endsWith(value)).sort((left, right) => right.length - left.length)[0] ?? "";
}
function resolveSpeaker(name, detail) {
	if (detail.length === 0) return name;
	return name.slice(0, name.length - detail.length).trim();
}
function resolveTestimonials(copy) {
	return copy.testimonials.map((testimonial) => {
		const name = testimonial.name.trim();
		const detail = resolveDetail(name, copy.texts);
		return {
			quote: testimonial.quote,
			speaker: resolveSpeaker(name, detail),
			detail
		};
	});
}
// src/components/sections/about-testimonials/index.astro
createAstro("https://astro.build");
var $$Index$4 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$4;
	const { copy } = Astro.props;
	const testimonials = resolveTestimonials(copy);
	const layouts = [
		"lead",
		"left",
		"right"
	];
	return renderTemplate`${maybeRenderHead($$result)}<section id="about-testimonials" data-section="about-testimonials" aria-labelledby="testimonials-title" class="flex min-h-[85svh] items-center bg-surface py-[clamp(5rem,9vw,7.5rem)] max-md:min-h-0"><div${addAttribute("mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[48rem]:w-[calc(100%-3rem)] min-[64.0625rem]:w-[calc(100%-4.5rem)]", "class")}><div${addAttribute("min-[64.0625rem]:grid min-[64.0625rem]:grid-cols-10 min-[64.0625rem]:gap-x-9", "class")}>${renderComponent($$result, "SectionHeading", $$SectionHeading, {
		"id": "testimonials-title",
		"data-reveal": true,
		"size": "fluid",
		"class": "min-[64.0625rem]:col-span-5 min-[64.0625rem]:col-start-1 min-[64.0625rem]:row-start-1"
	}, { "default": ($$result) => renderTemplate`${copy.headline}` })}<div class="mt-8 min-[64.0625rem]:contents">${testimonials.map((testimonial, index) => renderTemplate`${renderComponent($$result, "TestimonialQuote", $$TestimonialQuote, {
		"testimonial": testimonial,
		"layout": layouts[index] ?? "left"
	})}`)}</div><p class="mt-8 text-[0.8125rem] leading-5 tracking-[0.01em] text-muted min-[64.0625rem]:col-span-5 min-[64.0625rem]:col-start-1 min-[64.0625rem]:row-start-4 min-[64.0625rem]:mt-10">${copy.body}</p></div></div>${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-testimonials/index.astro?astro&type=script&index=0&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/about-testimonials/index.astro", void 0);
// src/components/sections/pricing/components/PriceRow.astro
createAstro("https://astro.build");
var $$PriceRow = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$PriceRow;
	const { plan } = Astro.props;
	const external = isExternalHref(plan.link.href);
	const rowClasses = [
		"grid items-baseline border-b border-line-dark max-md:block",
		"grid-cols-[minmax(0,1fr)_15rem] gap-x-5 min-[56.25rem]:gap-x-6 min-[80rem]:grid-cols-[minmax(0,1fr)_17.5rem] min-[80rem]:gap-x-9",
		plan.featured ? "py-8.5 max-md:py-6.5" : "py-8 max-md:py-6.5"
	];
	return renderTemplate`${maybeRenderHead($$result)}<article data-reveal${addAttribute(rowClasses, "class:list")}><div><h3${addAttribute(["text-[0.9375rem] leading-6 font-semibold text-[#ded3c4]", plan.featured ? "tracking-[0.05em]" : "tracking-[0.02em]"], "class:list")}>${plan.name}</h3><p class="mt-1.5 max-w-[27.5rem] text-[0.9375rem] leading-6 text-[#ded3c4]/80">${plan.description}</p>${plan.detail && renderTemplate`<p class="mt-2 text-[0.6875rem] leading-3.5 font-semibold tracking-[0.06em] text-[#ded3c4]/80 uppercase">${plan.detail}</p>`}${plan.featured ? renderTemplate`${renderComponent($$result, "CtaLink", $$CtaLink, {
		"href": plan.link.href,
		"label": plan.link.label,
		"variant": "solid",
		"tone": "inverse",
		"size": "sm",
		"class": "mt-4.5 max-md:min-h-11 normal-case!"
	})}` : renderTemplate`<a${addAttribute(plan.link.href, "href")}${addAttribute(external ? "_blank" : void 0, "target")}${addAttribute(external ? "noopener noreferrer" : void 0, "rel")} class="mt-3.5 inline-block text-[0.8125rem] leading-5 font-semibold tracking-[0.02em] text-[#ded3c4] underline decoration-1 underline-offset-4 transition-colors duration-300 hover:text-accent-on-deep">${plan.link.label}${external && renderTemplate`<span class="sr-only"> (${"opens in a new tab"})</span>`}</a>`}</div><div class="text-right max-md:mt-3 max-md:flex max-md:items-baseline max-md:gap-3 max-md:text-left"><span data-plan-amount class="block font-display text-5xl leading-[0.9] font-medium tracking-[-0.03em] text-accent-on-deep tabular-nums max-md:text-[2.5rem]">${plan.amount}</span><span class="mt-2 block text-[0.6875rem] leading-3.5 font-semibold tracking-[0.06em] text-[#ded3c4]/55 uppercase max-md:mt-0">${plan.period}</span></div></article>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/pricing/components/PriceRow.astro", void 0);
// src/components/sections/pricing/scripts/pricing-content.ts
var AMOUNT_PATTERN = /^(\$\d[\d,]*)\s+(.+)$/;
var CAPS_PATTERN = /^[A-Z0-9$.,\s&'-]+$/;
var DESCRIPTION_OFFSET = 1;
function normalize(values) {
	return values.map((value) => value.trim()).filter((value) => value.length > 0);
}
function resolveFragments(copy) {
	return normalize([
		copy.body,
		...copy.paragraphs,
		...copy.links.map((link) => link.label)
	]);
}
function resolvePlanNames(copy) {
	const fragments = resolveFragments(copy);
	const reserved = /* @__PURE__ */ new Set([
		...fragments,
		copy.eyebrow.trim(),
		copy.headline.trim()
	]);
	return normalize(copy.texts).filter((value) => !reserved.has(value) && !value.startsWith("$") && !CAPS_PATTERN.test(value) && !value.endsWith(".") && !fragments.some((fragment) => value.includes(fragment)));
}
function resolvePlanPrices(copy) {
	const prices = [];
	for (const value of normalize(copy.texts)) {
		const match = AMOUNT_PATTERN.exec(value);
		if (match) prices.push({
			amount: match[1] ?? "",
			period: match[2] ?? ""
		});
	}
	return prices;
}
function resolveHeadline(copy) {
	const headline = copy.headline.trim();
	const accent = normalize(copy.texts).filter((value) => value !== headline && headline.endsWith(value)).sort((left, right) => right.length - left.length)[0] ?? "";
	if (accent.length === 0) return {
		lead: headline,
		accent: ""
	};
	return {
		lead: headline.slice(0, headline.length - accent.length).trim(),
		accent
	};
}
function resolvePlanCount(copy) {
	return Math.min(resolvePlanNames(copy).length, resolvePlanPrices(copy).length);
}
function resolveNote(copy, planCount) {
	const nextParagraph = copy.paragraphs[DESCRIPTION_OFFSET + planCount + 1]?.trim();
	if (nextParagraph) return nextParagraph;
	return copy.paragraphs[copy.paragraphs.length - 1]?.trim() ?? copy.body.trim();
}
function resolvePricingContent(copy) {
	const names = resolvePlanNames(copy);
	const prices = resolvePlanPrices(copy);
	const planCount = resolvePlanCount(copy);
	const feature = copy.paragraphs[DESCRIPTION_OFFSET + planCount]?.trim() ?? "";
	const plans = Array.from({ length: planCount }, (_, index) => {
		const price = prices[index];
		return {
			name: names[index] ?? "",
			description: copy.paragraphs[DESCRIPTION_OFFSET + index]?.trim() ?? "",
			detail: index === planCount - 1 ? feature : "",
			amount: price?.amount ?? "",
			period: price?.period ?? "",
			link: copy.links[index] ?? copy.cta,
			featured: index === 0
		};
	});
	return {
		headline: resolveHeadline(copy),
		lede: copy.body.trim(),
		plans,
		note: resolveNote(copy, planCount),
		cta: copy.cta
	};
}
// src/components/sections/pricing/index.astro
createAstro("https://astro.build");
var $$Index$3 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$3;
	const { copy } = Astro.props;
	const content = resolvePricingContent(copy);
	return renderTemplate`${maybeRenderHead($$result)}<section id="pricing" data-section="pricing" aria-labelledby="pricing-title" class="flex min-h-svh items-center bg-surface-deep py-[clamp(6rem,11vw,9.5rem)] text-[#ded3c4] max-md:min-h-0 max-md:pt-20 max-md:pb-22"><div${addAttribute("mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[56.25rem]:w-[calc(100%-3rem)] min-[80rem]:w-[calc(100%-4.5rem)]", "class")}><p data-reveal class="mb-[clamp(2.25rem,5vw,4rem)] text-[0.6875rem] leading-3.5 font-semibold tracking-[0.08em] text-[#ded3c4]/55 uppercase max-md:mb-8">${copy.eyebrow}</p>${renderComponent($$result, "SectionHeading", $$SectionHeading, {
		"id": "pricing-title",
		"data-reveal": true,
		"size": "fluid",
		"tone": "inverse",
		"class": "max-w-[56.25rem]"
	}, { "default": ($$result) => renderTemplate`${content.headline.lead}<br>${content.headline.accent && renderTemplate`<span class="inline-block pl-[clamp(1.5rem,5.6vw,5.5rem)] max-md:pl-0">${content.headline.accent}</span>`}` })}<p data-reveal class="mt-5 max-w-[28.75rem] text-[0.9375rem] leading-6 text-[#ded3c4]/80">${content.lede}</p><div class="mt-[clamp(3rem,6vw,4.5rem)] border-t border-line-dark">${content.plans.map((plan) => renderTemplate`${renderComponent($$result, "PriceRow", $$PriceRow, { "plan": plan })}`)}</div><p class="mt-10 max-w-[32.5rem] text-[0.9375rem] leading-6 text-[#ded3c4]/80 max-md:mt-8">${content.note}</p>${renderComponent($$result, "CtaLink", $$CtaLink, {
		"href": content.cta.href,
		"label": content.cta.label,
		"variant": "solid",
		"tone": "inverse",
		"size": "sm",
		"class": "mt-12 max-md:min-h-11 normal-case!"
	})}</div>${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/pricing/index.astro?astro&type=script&index=0&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/pricing/index.astro", void 0);
// src/components/sections/faq/components/FaqRow.astro
createAstro("https://astro.build");
var $$FaqRow = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$FaqRow;
	const { item, open } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<div data-faq-row${addAttribute(open ? "true" : "false", "data-open")} data-reveal class="group border-b border-line last:border-b-0"><h3><button type="button" data-faq-btn${addAttribute(open ? "true" : "false", "aria-expanded")}${addAttribute(item.panelId, "aria-controls")} class="group grid min-h-18 w-full grid-cols-[minmax(0,1fr)_3.5rem_1.25rem] items-center gap-3 py-3 text-left text-[0.9375rem] leading-6 text-body-ink transition-colors duration-300 group-data-[open=true]:text-text hover:text-text max-md:min-h-16 max-md:grid-cols-[minmax(0,1fr)_2.75rem_1.125rem] max-md:gap-2"><span data-faq-question class="pr-6 group-hover:underline group-focus-visible:underline decoration-primary decoration-1 underline-offset-[0.3125rem] max-md:pr-2">${item.question}</span><span aria-hidden="true" class="text-right font-display text-xl leading-none font-medium tracking-[-0.02em] text-muted transition-[font-size,color] duration-[350ms] ease-[var(--ease)] group-data-[open=true]:text-[2.75rem] group-aria-expanded:text-primary">${item.folio}</span><span aria-hidden="true" class="text-right text-lg leading-6 transition-colors duration-300 group-data-[open=true]:text-primary"><span class="group-data-[open=true]:hidden">+</span><span class="hidden group-data-[open=true]:inline">&minus;</span></span></button></h3><div${addAttribute(item.panelId, "id")} data-faq-panel${addAttribute(open ? "false" : "true", "aria-hidden")}${addAttribute(!open, "inert")} class="grid grid-rows-[0fr] transition-[grid-template-rows] duration-[400ms] ease-[var(--ease)] group-data-[open=true]:grid-rows-[1fr]"><div class="overflow-hidden"><p class="max-w-[35rem] border-l border-line pt-0 pr-0 pb-8 pl-5.5 text-[0.9375rem] leading-[1.6] text-body-ink max-md:max-w-none max-md:pb-6.5 max-md:pl-4">${item.answer}</p></div></div></div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/faq/components/FaqRow.astro", void 0);
// src/components/sections/faq/scripts/faq-content.ts
function resolveFaqItems(copy) {
	return copy.faq.map((entry, index) => ({
		folio: String(index + 1).padStart(2, "0"),
		question: entry.question,
		answer: entry.answer,
		panelId: `faq-panel-${index + 1}`
	}));
}
// src/components/sections/faq/index.astro
createAstro("https://astro.build");
var $$Index$2 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$2;
	const { copy } = Astro.props;
	const items = resolveFaqItems(copy);
	return renderTemplate`${maybeRenderHead($$result)}<section id="faq" data-section="faq" aria-labelledby="faq-title" class="min-h-[90svh] bg-surface py-[clamp(5.5rem,10vw,8.5rem)] max-md:min-h-0 max-md:pt-20 max-md:pb-22"><div${addAttribute("mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[48rem]:w-[calc(100%-3rem)] min-[64.0625rem]:w-[calc(100%-4.5rem)]", "class")}><div${addAttribute("min-[64.0625rem]:grid min-[64.0625rem]:grid-cols-10 min-[64.0625rem]:gap-x-9", "class")}><div class="min-[64.0625rem]:col-span-6">${renderComponent($$result, "SectionHeading", $$SectionHeading, {
		"id": "faq-title",
		"data-reveal": true,
		"size": "fluid"
	}, { "default": ($$result) => renderTemplate`${copy.headline}` })}<div class="mt-9 border-t border-line min-[64.0625rem]:mt-[clamp(2.25rem,4vw,3.5rem)]">${items.map((item, index) => renderTemplate`${renderComponent($$result, "FaqRow", $$FaqRow, {
		"item": item,
		"open": index === 0
	})}`)}</div></div></div></div>${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/faq/index.astro?astro&type=script&index=0&lang.ts")}${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/faq/index.astro?astro&type=script&index=1&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/faq/index.astro", void 0);
// src/components/sections/visit-details/components/VisitDetailRow.astro
createAstro("https://astro.build");
var $$VisitDetailRow = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$VisitDetailRow;
	const { detail } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<div class="grid grid-cols-[8.25rem_minmax(0,1fr)] gap-5 py-3.5 max-[47.9375rem]:grid-cols-1 max-[47.9375rem]:gap-1"><dt class="pt-[0.1875rem] text-[0.6875rem] leading-[0.875rem] font-semibold tracking-[0.06em] text-muted uppercase max-[47.9375rem]:pt-0">${detail.label}</dt><dd class="text-[0.9375rem] leading-[1.6] text-text">${detail.href ? renderTemplate`<a${addAttribute(detail.href, "href")} class="underline decoration-line decoration-1 underline-offset-[0.1875rem] transition-colors duration-300 hover:decoration-primary focus-visible:decoration-primary">${detail.value}</a>` : detail.value}</dd></div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/visit-details/components/VisitDetailRow.astro", void 0);
// src/components/sections/visit-details/components/VisitDetailList.astro
createAstro("https://astro.build");
var $$VisitDetailList = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$VisitDetailList;
	const { details } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<dl data-reveal class="mt-[clamp(1.75rem,4vw,2.5rem)]">${details.map((detail) => renderTemplate`${renderComponent($$result, "VisitDetailRow", $$VisitDetailRow, { "detail": detail })}`)}</dl>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/visit-details/components/VisitDetailList.astro", void 0);
// src/assets/visit-details/map.svg
var map_default = createSvgComponent({
	"meta": {
		"src": "/_astro/map.TqMGR-17.svg",
		"width": 480,
		"height": 360,
		"format": "svg"
	},
	"attributes": {
		"viewBox": "0 0 480 360",
		"fill": "none",
		"role": "img",
		"aria-label": "Map placeholder marking the studio on South Congress Avenue in Austin"
	},
	"children": "\r\n  <g stroke=\"#8C5B3E\" stroke-opacity=\"0.34\" stroke-width=\"1\">\r\n    <path d=\"M0 56h480\" />\r\n    <path d=\"M0 118h480\" />\r\n    <path d=\"M0 186h480\" />\r\n    <path d=\"M0 250h480\" />\r\n    <path d=\"M0 312h480\" />\r\n    <path d=\"M64 0v360\" />\r\n    <path d=\"M124 0v56\" />\r\n    <path d=\"M124 118v68\" />\r\n    <path d=\"M124 250v62\" />\r\n    <path d=\"M330 0v118\" />\r\n    <path d=\"M330 186v174\" />\r\n    <path d=\"M404 0v56\" />\r\n    <path d=\"M404 118v132\" />\r\n    <path d=\"M404 312v48\" />\r\n    <path d=\"M0 20L480 344\" />\r\n  </g>\r\n  <path d=\"M198 0C193 118 208 236 224 360\" stroke=\"#8C5B3E\" stroke-width=\"2\" stroke-opacity=\"0.55\" />\r\n  <g fill=\"#8C5B3E\" fill-opacity=\"0.10\">\r\n    <rect x=\"132\" y=\"66\" width=\"58\" height=\"44\" />\r\n    <rect x=\"212\" y=\"66\" width=\"108\" height=\"44\" />\r\n    <rect x=\"212\" y=\"128\" width=\"108\" height=\"50\" />\r\n    <rect x=\"132\" y=\"196\" width=\"58\" height=\"46\" />\r\n    <rect x=\"340\" y=\"196\" width=\"56\" height=\"46\" />\r\n  </g>\r\n  <circle cx=\"215\" cy=\"186\" r=\"14\" stroke=\"#8C5B3E\" stroke-width=\"1\" stroke-opacity=\"0.5\" />\r\n  <circle cx=\"215\" cy=\"186\" r=\"5\" fill=\"#8C5B3E\" />\r\n  <text x=\"240\" y=\"182\" fill=\"#8C5B3E\" font-family=\"Montserrat, sans-serif\" font-size=\"9\" font-weight=\"600\" letter-spacing=\"1.6\">LUME STUDIO</text>\r\n  <text x=\"240\" y=\"196\" fill=\"#5A514B\" font-family=\"Montserrat, sans-serif\" font-size=\"8\" letter-spacing=\"1.2\">SOUTH CONGRESS AVE</text>\r\n  <text x=\"18\" y=\"340\" fill=\"#5A514B\" font-family=\"Montserrat, sans-serif\" font-size=\"7\" letter-spacing=\"1.4\">MAP PLACEHOLDER</text>\r\n",
	"styles": []
});
// src/components/sections/visit-details/scripts/visit-details-content.ts
var visitMapAlt = "Illustrated map marking Lume Studio on South Congress Avenue in Austin.";
function resolveVisitDetails$1(copy) {
	const linkByLabel = new Map(copy.links.map((link) => [link.label, link]));
	return copy.items.map((item) => {
		const value = item.body ?? item.title;
		const link = linkByLabel.get(value);
		return link ? {
			label: item.title,
			value,
			href: link.href
		} : {
			label: item.title,
			value
		};
	});
}
// src/components/sections/visit-details/components/VisitMap.astro
var $$VisitMap = createComponent(($$result, $$props, $$slots) => {
	return renderTemplate`${maybeRenderHead($$result)}<figure data-drift class="mt-10 aspect-[1.65] overflow-hidden bg-surface min-[64.0625rem]:col-span-5 min-[64.0625rem]:mt-0">${renderComponent($$result, "Image", $$Image, {
		"src": map_default,
		"alt": visitMapAlt,
		"loading": "lazy",
		"decoding": "async",
		"class": "size-full object-cover"
	})}</figure>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/visit-details/components/VisitMap.astro", void 0);
// src/components/sections/visit-details/index.astro
createAstro("https://astro.build");
var $$Index$1 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index$1;
	const { copy } = Astro.props;
	const details = resolveVisitDetails$1(copy);
	return renderTemplate`${maybeRenderHead($$result)}<section id="visit-details" data-section="visit-details" aria-labelledby="visit-title" class="bg-surface-warm pb-[clamp(5rem,9vw,8rem)]"><div${addAttribute(["mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[56.25rem]:w-[calc(100%-4.5rem)]", "pt-[clamp(4rem,8vw,6.5rem)] min-[64.0625rem]:grid min-[64.0625rem]:grid-cols-10 min-[64.0625rem]:items-center min-[64.0625rem]:gap-9"], "class:list")}><div class="min-[64.0625rem]:col-span-5">${renderComponent($$result, "SectionHeading", $$SectionHeading, {
		"id": "visit-title",
		"data-reveal": true
	}, { "default": ($$result) => renderTemplate`${copy.headline}` })}<p data-reveal class="mt-5 max-w-[30rem] text-[0.9375rem] leading-[1.6] text-body-ink">${copy.body}</p>${renderComponent($$result, "VisitDetailList", $$VisitDetailList, { "details": details })}<div data-reveal class="mt-8">${renderComponent($$result, "CtaLink", $$CtaLink, {
		"href": copy.cta.href,
		"label": copy.cta.label,
		"variant": "solid",
		"size": "sm",
		"class": "max-[47.9375rem]:min-h-11"
	})}</div></div>${renderComponent($$result, "VisitMap", $$VisitMap, {})}</div>${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/visit-details/index.astro?astro&type=script&index=0&lang.ts")}${renderScript($$result, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/visit-details/index.astro?astro&type=script&index=1&lang.ts")}</section>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/visit-details/index.astro", void 0);
// src/components/sections/footer/components/FooterBrand.astro
createAstro("https://astro.build");
var $$FooterBrand = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$FooterBrand;
	const { ariaLabel, tagline, brandName } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<div class="col-start-1 row-start-1"><a href="#global"${addAttribute(ariaLabel, "aria-label")} class="inline-block">${renderComponent($$result, "Image", $$Image, {
		"src": logo_default,
		"alt": brandName,
		"width": 136,
		"height": 67,
		"class": "h-auto w-23 min-[48rem]:w-24"
	})}</a><p class="mt-4.5 font-display text-xl leading-[1.3] font-medium tracking-[-0.01em] text-muted max-[47.9375rem]:hidden">${tagline}</p></div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/footer/components/FooterBrand.astro", void 0);
// src/components/sections/footer/components/FooterContact.astro
createAstro("https://astro.build");
var $$FooterContact = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$FooterContact;
	const { contacts, cta } = Astro.props;
	const contactIcons = {
		email: FiMail,
		instagram: FiInstagram
	};
	const contactLinkClasses = "group inline-flex min-h-5 items-center gap-2.5 text-sm leading-[1.5] tracking-[0.01em] text-body-ink";
	const contactLabelClasses = "max-[47.9375rem]:sr-only group-hover:underline group-hover:decoration-primary group-hover:underline-offset-4 group-focus-visible:underline group-focus-visible:decoration-primary group-focus-visible:underline-offset-4";
	return renderTemplate`${maybeRenderHead($$result)}<div class="col-start-2 row-start-1 flex flex-col items-center min-[48rem]:items-start min-[64.0625rem]:col-start-3"><div class="flex flex-row items-center gap-4 min-[48rem]:w-full min-[48rem]:flex-col min-[48rem]:items-start min-[48rem]:gap-2.5">${contacts.map((contact) => {
		const Icon = contactIcons[contact.kind];
		const external = isExternalHref(contact.href);
		return renderTemplate`<a${addAttribute(contact.href, "href")}${addAttribute(external ? "_blank" : void 0, "target")}${addAttribute(external ? "noopener noreferrer" : void 0, "rel")}${addAttribute(contactLinkClasses, "class")}>${renderComponent($$result, "Icon", Icon, {
			"aria-hidden": "true",
			"className": "size-5 shrink-0 text-primary transition-colors duration-300 group-hover:text-text"
		})}<span${addAttribute(contactLabelClasses, "class")}>${contact.label}</span>${external && renderTemplate`<span class="sr-only"> (${"opens in a new tab"})</span>`}</a>`;
	})}</div>${renderComponent($$result, "CtaLink", $$CtaLink, {
		"href": cta.href,
		"label": cta.label,
		"variant": "solid",
		"size": "sm",
		"fullWidth": true,
		"class": "mt-4 text-[0.6875rem] normal-case! max-[47.9375rem]:min-h-11 max-[47.9375rem]:w-auto min-[48rem]:mt-6 min-[48rem]:justify-between"
	})}</div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/footer/components/FooterContact.astro", void 0);
// src/components/sections/footer/components/FooterLegal.astro
createAstro("https://astro.build");
var $$FooterLegal = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$FooterLegal;
	const { copyright, disclosure } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<div class="mt-11 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 border-t border-line pt-6 pb-10 text-[0.8125rem] leading-5 tracking-[0.01em] text-muted max-[47.9375rem]:block max-[47.9375rem]:pb-8"><p>${copyright}</p><p class="max-[47.9375rem]:mt-1.5">${disclosure}</p></div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/footer/components/FooterLegal.astro", void 0);
// src/components/sections/footer/components/FooterNavigation.astro
createAstro("https://astro.build");
var $$FooterNavigation = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$FooterNavigation;
	const { columns } = Astro.props;
	const labelClasses = "mb-4 block text-[0.6875rem] leading-3.5 font-semibold tracking-[0.1em] text-muted";
	const linkClasses = "text-sm leading-[1.5] tracking-[0.01em] hover:underline hover:decoration-primary hover:underline-offset-4 focus-visible:underline focus-visible:decoration-primary focus-visible:underline-offset-4";
	return renderTemplate`${maybeRenderHead($$result)}<nav aria-label="Footer" class="col-span-2 col-start-1 row-start-2 mt-6 grid grid-cols-[max-content_max-content] justify-between gap-8 min-[64.0625rem]:col-span-1 min-[64.0625rem]:col-start-2 min-[64.0625rem]:row-start-1 min-[64.0625rem]:mt-0 min-[64.0625rem]:justify-center min-[64.0625rem]:gap-22">${columns.map((column) => renderTemplate`<div><span${addAttribute(labelClasses, "class")}>${column.label}</span><ul class="grid gap-2.5">${column.links.map((link) => renderTemplate`<li><a${addAttribute(link.href, "href")}${addAttribute(linkClasses, "class")}>${link.label}</a></li>`)}</ul></div>`)}</nav>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/footer/components/FooterNavigation.astro", void 0);
// src/components/sections/footer/scripts/footer-content.ts
function toTitleCase(value) {
	return value.toLocaleLowerCase().split(/\s+/).map((word) => word ? word.charAt(0).toLocaleUpperCase() + word.slice(1) : word).join(" ");
}
function toNavigationLinks(items) {
	return items.flatMap((item) => item.meta ? [{
		label: item.title,
		href: item.meta
	}] : []);
}
function resolveAboutLabel(copy) {
	return toTitleCase(copy.texts.find((text) => text === text.toLocaleUpperCase() && text !== copy.eyebrow && !copy.items.some((item) => item.title === text) && !copy.links.some((link) => link.label === text)) ?? copy.eyebrow);
}
function resolveContacts(copy) {
	const email = copy.links.find((link) => link.href.startsWith("mailto:"));
	const instagram = copy.links.find((link) => link.href.startsWith("https://www.instagram.com"));
	return [...email ? [{
		...email,
		kind: "email"
	}] : [], ...instagram ? [{
		...instagram,
		kind: "instagram"
	}] : []];
}
function resolveFooterContent(copy) {
	const links = toNavigationLinks(copy.items);
	const [classes, , , , studio, yourFirstVisit, instructors, reviews] = links;
	const aboutLinks = [
		studio,
		classes,
		yourFirstVisit,
		instructors,
		reviews
	].filter((link) => Boolean(link));
	return {
		explore: {
			label: toTitleCase(copy.eyebrow),
			links: links.slice(0, 4)
		},
		about: {
			label: resolveAboutLabel(copy),
			links: aboutLinks
		},
		contacts: resolveContacts(copy),
		cta: copy.cta,
		copyright: copy.paragraphs[1] ?? copy.paragraphs[0] ?? "",
		disclosure: copy.paragraphs[2] ?? ""
	};
}
// src/components/sections/footer/index.astro
createAstro("https://astro.build");
var $$Index = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const { copy } = Astro.props;
	const content = resolveFooterContent(copy);
	const brandName = copy.ariaLabels[0]?.split(",")[0]?.trim() || site.name;
	return renderTemplate`${maybeRenderHead($$result)}<footer id="footer" data-section="footer" aria-labelledby="footer-title" class="bg-surface pt-[clamp(4rem,7vw,6rem)] text-text"><div${addAttribute("mx-auto w-[calc(100%-2.5rem)] max-w-[var(--container)] min-[28.75rem]:px-[clamp(2rem,6vw,3rem)] min-[48rem]:px-[clamp(4rem,9vw,6rem)] min-[56.3125rem]:w-[calc(100%-3rem)] min-[56.3125rem]:px-0 min-[80rem]:w-[calc(100%-4.5rem)]", "class")}><h2 id="footer-title" class="sr-only">${brandName}</h2><div${addAttribute("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-7 pb-14 min-[48rem]:items-start min-[48rem]:gap-x-8 min-[48rem]:gap-y-10 min-[64.0625rem]:grid-cols-[minmax(15rem,20rem)_minmax(0,1fr)_max-content] min-[64.0625rem]:gap-x-12", "class")}>${renderComponent($$result, "FooterBrand", $$FooterBrand, {
		"ariaLabel": copy.ariaLabels[0] ?? brandName,
		"brandName": brandName,
		"tagline": copy.body
	})}${renderComponent($$result, "FooterNavigation", $$FooterNavigation, { "columns": [content.explore, content.about] })}${renderComponent($$result, "FooterContact", $$FooterContact, {
		"contacts": content.contacts,
		"cta": content.cta
	})}</div>${renderComponent($$result, "FooterLegal", $$FooterLegal, {
		"copyright": content.copyright,
		"disclosure": content.disclosure
	})}</div></footer>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/components/sections/footer/index.astro", void 0);
// src/sanity/preview/links.ts
var LINK_FIELDS = /* @__PURE__ */ new Set(["href", "meta"]);
function isInternalLink(field, value) {
	if (field === null || !LINK_FIELDS.has(field)) return false;
	if (!value.startsWith("/") || value.startsWith("//")) return false;
	return !value.startsWith(SANITY_PREVIEW_PATH);
}
function prefixValue(value, field) {
	if (typeof value === "string") return isInternalLink(field, value) ? `${SANITY_PREVIEW_PATH}${value}` : value;
	if (Array.isArray(value)) return value.map((item) => prefixValue(item, null));
	if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, prefixValue(nested, key)]));
	return value;
}
function prefixPreviewLinks(content) {
	return prefixValue(content, null);
}
// src/sanity/preview/messages.ts
var previewMessages = { banner: "Unpublished preview" };
// src/sanity/preview/PreviewBanner.astro
var $$PreviewBanner = createComponent(($$result, $$props, $$slots) => {
	return renderTemplate`${maybeRenderHead($$result)}<div role="status" class="fixed bottom-4 left-4 z-50 rounded-xs border border-line bg-surface-warm px-4 py-2 text-xs font-semibold tracking-wide text-text shadow-lg">${previewMessages.banner}</div>`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/sanity/preview/PreviewBanner.astro", void 0);
// src/sanity/client.ts
var readClient;
function readEnvironment(name) {
	const value = process.env[name];
	if (typeof value !== "string") return void 0;
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : void 0;
}
function getSanityReadClient() {
	if (readClient !== void 0) return readClient;
	const token = readEnvironment(SANITY_READ_TOKEN_ENV);
	const projectId = readEnvironment("SANITY_PROJECT_ID") ?? "zpus3dpa";
	const dataset = readEnvironment("SANITY_DATASET") ?? "production";
	const apiVersion = readEnvironment("SANITY_API_VERSION") ?? "2026-01-01";
	readClient = token === void 0 ? null : createClient({
		projectId,
		dataset,
		apiVersion,
		token,
		useCdn: false
	});
	return readClient;
}
// src/sanity/content.ts
var SANITY_SITE_CONTENT_QUERY = `*[_type == $documentType][0]`;
async function loadSanitySiteContent(preview) {
	const client = getSanityReadClient();
	if (!client) return null;
	return client.withConfig({ perspective: preview ? "previewDrafts" : "published" }).fetch(SANITY_SITE_CONTENT_QUERY, { documentType: SANITY_DOCUMENT_TYPE });
}
// src/sanity/allowlist.ts
var SANITY_ALLOWLIST = {
	header: {
		itemTitle: 80,
		linkLabel: 80,
		ctaLabel: 80
	},
	hero: {
		eyebrow: 90,
		headline: 160,
		supportLine: 220,
		linkLabel: 80,
		ctaLabel: 80
	},
	aboutIntroduction: {
		eyebrow: 60,
		headline: 160,
		body: 1200
	},
	aboutClasses: {
		eyebrow: 60,
		headline: 160,
		body: 800,
		paragraph: 800
	},
	aboutFirstVisit: {
		eyebrow: 80,
		headline: 180,
		body: 400,
		itemTitle: 80,
		itemBody: 400,
		ctaLabel: 80
	},
	aboutInstructors: {
		headline: 160,
		body: 80,
		paragraph: 400
	},
	aboutTestimonials: {
		headline: 160,
		body: 240,
		quote: 400,
		name: 120,
		ctaLabel: 80
	},
	pricing: {
		eyebrow: 60,
		headline: 180,
		body: 240,
		paragraph: 400,
		linkLabel: 80,
		ctaLabel: 80
	},
	faq: {
		headline: 160,
		body: 800,
		paragraph: 800,
		question: 160,
		answer: 800,
		ctaLabel: 80
	},
	visitDetails: {
		headline: 160,
		body: 400,
		itemTitle: 80,
		itemBody: 400,
		linkLabel: 120,
		ctaLabel: 80
	},
	footer: {
		eyebrow: 60,
		body: 160,
		paragraph: 400,
		itemTitle: 80,
		linkLabel: 80,
		ctaLabel: 80
	}
};
// src/sanity/validation.ts
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function toRecord(value) {
	return isRecord(value) ? value : {};
}
function readArray(value) {
	return Array.isArray(value) ? value : [];
}
function readOptionalText(value, fallback, maxLength) {
	if (typeof value !== "string") return fallback;
	const text = value.trim();
	if (text.length === 0 || text.length > maxLength) return fallback;
	if (text.includes("<") || text.includes(">")) return fallback;
	return text;
}
function readText(value, fallback, maxLength) {
	return readOptionalText(value, fallback, maxLength) ?? fallback;
}
function readTextList(value, fallback, maxLength) {
	const candidates = readArray(value);
	return fallback.map((item, index) => readText(candidates[index], item, maxLength));
}
// src/sanity/overrides.ts
function mergeLink(base, value, maxLength) {
	const source = toRecord(value);
	return {
		...base,
		label: readText(source.label, base.label, maxLength)
	};
}
function mergeLinks(base, value, maxLength) {
	const sources = readArray(value);
	return base.map((link, index) => mergeLink(link, sources[index], maxLength));
}
function mergeTitleItems(base, value, titleMaxLength) {
	const sources = readArray(value);
	return base.map((item, index) => {
		const source = toRecord(sources[index]);
		return {
			...item,
			title: readText(source.title, item.title, titleMaxLength)
		};
	});
}
function mergeDetailItems(base, value, titleMaxLength, bodyMaxLength) {
	const sources = readArray(value);
	return base.map((item, index) => {
		const source = toRecord(sources[index]);
		return {
			...item,
			title: readText(source.title, item.title, titleMaxLength),
			body: readText(source.body, item.body ?? "", bodyMaxLength)
		};
	});
}
function mergeTestimonials(base, value, quoteMaxLength, nameMaxLength) {
	const sources = readArray(value);
	return base.map((testimonial, index) => {
		const source = toRecord(sources[index]);
		return {
			...testimonial,
			quote: readText(source.quote, testimonial.quote, quoteMaxLength),
			name: readText(source.name, testimonial.name, nameMaxLength)
		};
	});
}
function mergeFaqEntries(base, value, questionMaxLength, answerMaxLength) {
	const sources = readArray(value);
	return base.map((entry, index) => {
		const source = toRecord(sources[index]);
		return {
			...entry,
			question: readText(source.question, entry.question, questionMaxLength),
			answer: readText(source.answer, entry.answer, answerMaxLength)
		};
	});
}
function resolveHeader(base, value) {
	const source = toRecord(value);
	return {
		...base,
		items: mergeTitleItems(base.items, source.items, SANITY_ALLOWLIST.header.itemTitle),
		links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.header.linkLabel),
		cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.header.ctaLabel)
	};
}
function resolveHero(base, value) {
	const source = toRecord(value);
	return {
		...base,
		eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.hero.eyebrow),
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.hero.headline),
		supportLine: readText(source.supportLine, base.supportLine, SANITY_ALLOWLIST.hero.supportLine),
		links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.hero.linkLabel),
		cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.hero.ctaLabel)
	};
}
function resolveAboutIntroduction(base, value) {
	const source = toRecord(value);
	return {
		...base,
		eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.aboutIntroduction.eyebrow),
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutIntroduction.headline),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutIntroduction.body)
	};
}
function resolveAboutClasses(base, value) {
	const source = toRecord(value);
	return {
		...base,
		eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.aboutClasses.eyebrow),
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutClasses.headline),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutClasses.body),
		paragraphs: readTextList(source.paragraphs, base.paragraphs, SANITY_ALLOWLIST.aboutClasses.paragraph)
	};
}
function resolveAboutFirstVisit(base, value) {
	const source = toRecord(value);
	return {
		...base,
		eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.aboutFirstVisit.eyebrow),
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutFirstVisit.headline),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutFirstVisit.body),
		items: mergeDetailItems(base.items, source.items, SANITY_ALLOWLIST.aboutFirstVisit.itemTitle, SANITY_ALLOWLIST.aboutFirstVisit.itemBody),
		cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.aboutFirstVisit.ctaLabel)
	};
}
function resolveAboutInstructors(base, value) {
	const source = toRecord(value);
	return {
		...base,
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutInstructors.headline),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutInstructors.body),
		paragraphs: readTextList(source.paragraphs, base.paragraphs, SANITY_ALLOWLIST.aboutInstructors.paragraph)
	};
}
function resolveAboutTestimonials(base, value) {
	const source = toRecord(value);
	return {
		...base,
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.aboutTestimonials.headline),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.aboutTestimonials.body),
		testimonials: mergeTestimonials(base.testimonials, source.testimonials, SANITY_ALLOWLIST.aboutTestimonials.quote, SANITY_ALLOWLIST.aboutTestimonials.name),
		cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.aboutTestimonials.ctaLabel)
	};
}
function resolvePricing(base, value) {
	const source = toRecord(value);
	return {
		...base,
		eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.pricing.eyebrow),
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.pricing.headline),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.pricing.body),
		paragraphs: readTextList(source.paragraphs, base.paragraphs, SANITY_ALLOWLIST.pricing.paragraph),
		links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.pricing.linkLabel),
		cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.pricing.ctaLabel)
	};
}
function resolveFaq(base, value) {
	const source = toRecord(value);
	return {
		...base,
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.faq.headline),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.faq.body),
		paragraphs: readTextList(source.paragraphs, base.paragraphs, SANITY_ALLOWLIST.faq.paragraph),
		faq: mergeFaqEntries(base.faq, source.faq, SANITY_ALLOWLIST.faq.question, SANITY_ALLOWLIST.faq.answer),
		cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.faq.ctaLabel)
	};
}
function resolveVisitDetails(base, value) {
	const source = toRecord(value);
	return {
		...base,
		headline: readText(source.headline, base.headline, SANITY_ALLOWLIST.visitDetails.headline),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.visitDetails.body),
		items: mergeDetailItems(base.items, source.items, SANITY_ALLOWLIST.visitDetails.itemTitle, SANITY_ALLOWLIST.visitDetails.itemBody),
		links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.visitDetails.linkLabel),
		cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.visitDetails.ctaLabel)
	};
}
function resolveFooter(base, value) {
	const source = toRecord(value);
	return {
		...base,
		eyebrow: readText(source.eyebrow, base.eyebrow, SANITY_ALLOWLIST.footer.eyebrow),
		body: readText(source.body, base.body, SANITY_ALLOWLIST.footer.body),
		paragraphs: readTextList(source.paragraphs, base.paragraphs, SANITY_ALLOWLIST.footer.paragraph),
		items: mergeTitleItems(base.items, source.items, SANITY_ALLOWLIST.footer.itemTitle),
		links: mergeLinks(base.links, source.links, SANITY_ALLOWLIST.footer.linkLabel),
		cta: mergeLink(base.cta, source.cta, SANITY_ALLOWLIST.footer.ctaLabel)
	};
}
function applySanityOverrides(base, value) {
	const source = toRecord(value);
	return {
		header: resolveHeader(base.header, source.header),
		hero: resolveHero(base.hero, source.hero),
		aboutIntroduction: resolveAboutIntroduction(base.aboutIntroduction, source.aboutIntroduction),
		aboutClasses: resolveAboutClasses(base.aboutClasses, source.aboutClasses),
		aboutFirstVisit: resolveAboutFirstVisit(base.aboutFirstVisit, source.aboutFirstVisit),
		aboutInstructors: resolveAboutInstructors(base.aboutInstructors, source.aboutInstructors),
		aboutTestimonials: resolveAboutTestimonials(base.aboutTestimonials, source.aboutTestimonials),
		pricing: resolvePricing(base.pricing, source.pricing),
		faq: resolveFaq(base.faq, source.faq),
		visitDetails: resolveVisitDetails(base.visitDetails, source.visitDetails),
		footer: resolveFooter(base.footer, source.footer)
	};
}
// src/sanity/resolver.ts
function warnFallback(message) {
	console.warn(`[sanity] ${message}; using static copy.`);
}
async function resolveSiteContent({ preview }, loadDocument = loadSanitySiteContent) {
	let document;
	try {
		document = await loadDocument(preview);
	} catch {
		warnFallback("Sanity content request failed");
		return indexPageCopy;
	}
	if (!document) {
		warnFallback("Sanity content unavailable");
		return indexPageCopy;
	}
	return applySanityOverrides(indexPageCopy, document);
}
// src/pages/preview/[...path].astro
var ____path__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Component,
	file: () => $$file,
	prerender: () => prerender,
	url: () => $$url
});
createAstro("https://astro.build");
var prerender = false;
var $$Component = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Component;
	const previewSecret = getPreviewSecret();
	const previewToken = Astro.cookies.get(PREVIEW_COOKIE_NAME)?.value;
	if (!(isPreviewRequestAllowed(Astro.request.url) && verifyPreviewSession(previewToken, previewSecret))) return new Response(null, {
		status: 404,
		headers: {
			"Cache-Control": "no-store",
			"X-Robots-Tag": "noindex"
		}
	});
	Astro.response.headers.set("Cache-Control", "no-store, private");
	Astro.response.headers.set("X-Robots-Tag", "noindex");
	const content = prefixPreviewLinks(await resolveSiteContent({ preview: true }));
	return renderTemplate`${renderComponent($$result, "Default", $$Default, {
		"robots": "noindex,nofollow",
		"skipLinkLabel": shellCopy.skipToContent
	}, { "default": ($$result) => renderTemplate`${renderComponent($$result, "PreviewBanner", $$PreviewBanner, {})}${renderComponent($$result, "Header", $$Index$10, { "copy": content.header })}${maybeRenderHead($$result)}<main id="main" class="flex-1">${renderComponent($$result, "Hero", $$Index$9, { "copy": content.hero })}${renderComponent($$result, "AboutIntroduction", $$Index$8, { "copy": content.aboutIntroduction })}${renderComponent($$result, "AboutClasses", $$Index$7, { "copy": content.aboutClasses })}${renderComponent($$result, "AboutFirstVisit", $$Index$6, { "copy": content.aboutFirstVisit })}${renderComponent($$result, "AboutInstructors", $$Index$5, { "copy": content.aboutInstructors })}${renderComponent($$result, "AboutTestimonials", $$Index$4, { "copy": content.aboutTestimonials })}${renderComponent($$result, "Pricing", $$Index$3, { "copy": content.pricing })}${renderComponent($$result, "Faq", $$Index$2, { "copy": content.faq })}${renderComponent($$result, "VisitDetails", $$Index$1, { "copy": content.visitDetails })}</main>${renderComponent($$result, "Footer", $$Index, { "copy": content.footer })}` })}`;
}, "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/pages/preview/[...path].astro", void 0);
var $$file = "C:/Users/Administrador/Documents/Projects/Workflow Websites/websites-template/worktrees/add-lume-studio-landing-18-architecture-refactor/src/pages/preview/[...path].astro";
var $$url = "/preview/[...path]";
// \0virtual:astro:page:src/pages/preview/[...path]@_@astro
var page = () => ____path__exports;
export { page };
