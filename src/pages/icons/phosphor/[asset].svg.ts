import type { APIRoute } from "astro";
import { apps } from "../../../apps/catalog";
import { markIcons, phosphorIcon, systemIcons } from "../../../site/desktop/appearance/icons";

export function getStaticPaths() {
	const icons = [...systemIcons, ...markIcons, ...apps.map((app) => app.icon)].map(phosphorIcon);
	return [...new Map(icons.map((icon) => [icon.asset, icon])).values()].map(({ asset, svg }) => ({
		params: { asset },
		props: { svg },
	}));
}
export const GET: APIRoute = ({ props }) =>
	new Response(props.svg, { headers: { "Content-Type": "image/svg+xml" } });
