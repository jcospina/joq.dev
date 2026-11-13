import { apps } from "../site/desktop/catalog";
export function GET() {
	const paths = ["/", ...apps.map((app) => app.path)];
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((path) => `<url><loc>https://joq.dev${path}</loc></url>`).join("")}</urlset>`,
		{ headers: { "Content-Type": "application/xml" } },
	);
}
