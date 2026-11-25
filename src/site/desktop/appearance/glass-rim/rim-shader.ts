/**
 * GLSL for the rounded glass rim. The geometry covers only the rim band (rim-gl.ts), and
 * pixels inside it but past the rim are discarded, so a draw touches a thin ring of pixels.
 *
 * Optics, per rim pixel (x = 0 at the outer edge, 1 where the flat face begins):
 * a straight-down view ray meets the convex shoulder (height h(x)), bends toward the plate's
 * centre entering glass (n = 1.5), bends again leaving the flat underside and crosses the
 * air gap to the desktop. The inward offset grows toward the edge, so a floating pane shows a
 * squeezed, mirrored strip of what lies under its face. Red, green and blue bend slightly
 * differently (dispersion).
 *
 * Seen through the rim, the desktop grows blurrier from the polished outer edge inward until it
 * matches the frosted face's blur, saturation and tint where the rim ends, and the lens fades
 * out there, so the browser's own frost (which blurs the real backdrop) takes over without a
 * seam. The lens knows only the wallpaper, so wherever the rim would show a window lying
 * beneath, it turns transparent and the real backdrop shows through instead. The rim also takes
 * its tint (day or night, easing into the face's) and four
 * inset-shadow layers of light, composited exactly as CSS paints inset box-shadows: a layer
 * with offset o, blur b and spread s covers Φ(−(d + o·n − s) / (b / 2)) at inward distance d.
 */
export const vertexShader = `#version 300 es
in vec2 corner;         // CSS px within the surface
uniform vec2 buffer;    // the drawing buffer in CSS px, at least the surface's size
void main() {
	gl_Position = vec4(corner / buffer * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

export const fragmentShader = `#version 300 es
precision highp float;

const float INDEX = 1.5;
const float STEEPEST = 1.2217; // 70 degrees: steeper exits are treated as grazing.
const int GHOSTS = 8;

uniform vec2 size;          // surface layout size, CSS px
uniform vec2 buffer;        // the drawing buffer in CSS px, at least the surface's size
uniform float density;      // device px per CSS px
uniform vec4 box;           // surface on the desktop: x, y, width, height (CSS px, transformed)
uniform float radius;
uniform bool bottomOnly;
uniform vec4 hole;          // the content pane cut out of a window frame
uniform float holeRadius;
uniform vec4 rim;           // width, depth, gap, softness
uniform bool softProfile;
uniform float dispersion;
uniform float reach;        // furthest a sample may land from the outer edge
uniform float faceBlur;     // the frosted face's blur (CSS px), reached where the rim ends
uniform float saturation;   // the face's saturate() amount
uniform float texelScale;   // wallpaper texels per CSS px

uniform vec2 world;         // desktop size, CSS px
uniform sampler2D wallpaper;
uniform sampler2D frostA;   // the wallpaper blurred by frostSigmas.x and .y (Gaussian)
uniform sampler2D frostB;
uniform vec2 frostSigmas;
uniform vec3 wallpaperFx;   // sepia, invert, opacity
uniform float origin;       // light origin, CSS px from the desktop's top-left on both axes
uniform vec4 stops;         // ground gradient stop distances
uniform vec3 ground[4];     // night, sunset, gold, day

uniform vec4 tintDay;       // rim tint, straight RGBA
uniform vec4 tintNight;
uniform vec4 faceTintDay;   // the frosted face's tint, which the rim eases into
uniform vec4 faceTintNight;
uniform float nightRadius;
uniform vec4 layerShapes[4];  // inset shadows, top first: offset x, offset y, blur, spread
uniform vec4 layerColors[4];  // straight RGBA

uniform int ghostCount;
uniform vec4 ghosts[GHOSTS];        // windows beneath: x, y, width, height
uniform float ghostRadii[GHOSTS];

out vec4 color;

float height(float x) {
	float t = 1.0 - clamp(x, 0.0, 1.0);
	return softProfile ? pow(1.0 - t * t * t * t, 0.25) : sqrt(1.0 - t * t);
}

float slope(float x) {
	float t = 1.0 - clamp(x, 1e-3, 1.0);
	return softProfile
		? t * t * t * pow(max(1e-6, 1.0 - t * t * t * t), -0.75)
		: t / sqrt(max(1e-6, 1.0 - t * t));
}

float bend(float x) {
	float tilt = atan(slope(x));
	float inside = tilt - asin(sin(tilt) / INDEX);
	float leaving = min(STEEPEST, asin(min(1.0, INDEX * sin(inside))));
	float glass = height(x) * rim.x + rim.y;
	return glass * tan(inside) + rim.z * tan(leaving);
}

float soften(float distance) {
	float knee = 0.6 * reach;
	if (distance <= knee) {
		return distance;
	}
	float room = reach - knee;
	return knee + room * (1.0 - exp(-(distance - knee) / room));
}

float clarity(float x) {
	if (rim.w <= 0.0) {
		return 1.0;
	}
	float t = clamp((x - (1.0 - rim.w)) / rim.w, 0.0, 1.0);
	return 1.0 - t * t * (3.0 - 2.0 * t);
}

// Inward distance from the outer edge (x) and the outward normal (yz).
vec3 edge(vec2 p) {
	if (bottomOnly) {
		return vec3(size.y - p.y, 0.0, 1.0);
	}
	float r = min(radius, min(size.x, size.y) * 0.5);
	vec2 d = p - size * 0.5;
	vec2 q = abs(d) - size * 0.5 + r;
	vec2 s = vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
	if (q.x > 0.0 && q.y > 0.0) {
		float l = length(q);
		return vec3(r - l, q / l * s);
	}
	return q.x > q.y ? vec3(r - q.x, s.x, 0.0) : vec3(r - q.y, 0.0, s.y);
}

float roundedBox(vec2 p, vec4 b, float r) {
	vec2 q = abs(p - b.xy - b.zw * 0.5) - b.zw * 0.5 + r;
	return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec3 sky(vec2 w) {
	float r = distance(w, vec2(origin));
	if (r <= stops.x) {
		return ground[0];
	}
	if (r <= stops.y) {
		return mix(ground[0], ground[1], (r - stops.x) / max(1e-3, stops.y - stops.x));
	}
	if (r <= stops.z) {
		return mix(ground[1], ground[2], (r - stops.y) / max(1e-3, stops.z - stops.y));
	}
	if (r <= stops.w) {
		return mix(ground[2], ground[3], (r - stops.z) / max(1e-3, stops.w - stops.z));
	}
	return ground[3];
}

vec3 sepia(vec3 c, float a) {
	float s = 1.0 - a;
	return clamp(vec3(
		dot(c, vec3(0.393 + 0.607 * s, 0.769 - 0.769 * s, 0.189 - 0.189 * s)),
		dot(c, vec3(0.349 - 0.349 * s, 0.686 + 0.314 * s, 0.168 - 0.168 * s)),
		dot(c, vec3(0.272 - 0.272 * s, 0.534 - 0.534 * s, 0.131 + 0.869 * s))
	), 0.0, 1.0);
}

vec4 premultiply(vec4 c) {
	return vec4(c.rgb * c.a, c.a);
}

// A light blur from the sharp texture's mip levels: a level averages a box about as wide as
// the Gaussian, and four rotated taps smooth the box away.
vec4 mipBlur(vec2 w, float sigma) {
	if (sigma < 0.4) {
		return premultiply(texture(wallpaper, w / world));
	}
	float lod = log2(max(1.0, 3.46 * sigma * texelScale));
	vec2 o = vec2(0.6, 0.25) * sigma;
	vec4 sum = vec4(0.0);
	for (int i = 0; i < 4; i++) {
		vec2 tap = i == 0 ? o : i == 1 ? vec2(-o.y, o.x) : i == 2 ? -o : vec2(o.y, -o.x);
		sum += premultiply(textureLod(wallpaper, (w + tap) / world, lod));
	}
	return sum * 0.25;
}

// The wallpaper's strands around a point, blurred by sigma CSS px (premultiplied). Deep blur
// comes from the Gaussian copies, so it matches the browser's own frost.
vec4 strandsAt(vec2 w, float sigma) {
	if (frostSigmas.y <= 0.0) {
		return mipBlur(w, sigma);
	}
	vec2 uv = w / world;
	vec4 a = premultiply(texture(frostA, uv));
	if (sigma <= frostSigmas.x) {
		return mix(mipBlur(w, sigma), a, smoothstep(0.0, frostSigmas.x, sigma));
	}
	vec4 b = premultiply(texture(frostB, uv));
	return mix(a, b, clamp((sigma - frostSigmas.x) / (frostSigmas.y - frostSigmas.x), 0.0, 1.0));
}

vec3 saturate(vec3 c, float s) {
	return clamp(vec3(
		dot(c, vec3(0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s)),
		dot(c, vec3(0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s)),
		dot(c, vec3(0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s))
	), 0.0, 1.0);
}

// The desktop at a point, blurred by sigma: the sky gradient and the wallpaper's strands.
vec3 desktop(vec2 w, float sigma) {
	vec4 strands = strandsAt(w, sigma);
	vec3 ink = strands.a > 0.0 ? strands.rgb / strands.a : vec3(0.0);
	ink = sepia(ink, wallpaperFx.x);
	ink = mix(ink, 1.0 - ink, wallpaperFx.y);
	return saturate(mix(sky(w), ink, strands.a * wallpaperFx.z), saturation);
}

// How much of a point is covered by windows lying beneath, softened by the blur there.
float beneath(vec2 w, float sigma) {
	float soft = max(0.5, sigma);
	float covered = 0.0;
	for (int i = 0; i < GHOSTS; i++) {
		if (i >= ghostCount) {
			break;
		}
		covered = max(covered, 1.0 - smoothstep(-soft, soft, roundedBox(w, ghosts[i], ghostRadii[i])));
	}
	return covered;
}

vec2 toDesktop(vec2 p) {
	return box.xy + p * box.zw / size;
}

float erf(float x) {
	float t = 1.0 / (1.0 + 0.3275911 * abs(x));
	float y = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
	return sign(x) * (1.0 - y * exp(-x * x));
}

// How much of an inset box-shadow covers a pixel at inward distance d with outward normal n.
float coverage(float d, vec2 n, vec4 shape) {
	float inside = d + dot(shape.xy, n) - shape.w;
	if (shape.z <= 0.0) {
		return clamp(0.5 - inside * density, 0.0, 1.0);
	}
	return 0.5 * (1.0 - erf(inside / (shape.z * 0.70710678)));
}

vec4 over(vec4 below, vec3 rgb, float alpha) {
	return vec4(rgb * alpha, alpha) + below * (1.0 - alpha);
}

void main() {
	vec2 p = vec2(gl_FragCoord.x, buffer.y * density - gl_FragCoord.y) / density;
	vec3 e = edge(p);
	if (e.x < 0.0 || e.x >= rim.x) {
		discard;
	}
	// The content pane keeps its own frost; leave its cut-out empty, with a soft pixel edge.
	float cut = hole.z > 0.0 ? clamp(roundedBox(p, hole, holeRadius) * density + 0.5, 0.0, 1.0) : 1.0;
	if (cut <= 0.0) {
		discard;
	}
	float x = e.x / rim.x;
	float offset = bend(x);
	float sigma = faceBlur * smoothstep(0.05, 1.0, x);
	vec2 n = e.yz;
	vec2 g = p - n * (soften(e.x + offset) - e.x);
	vec3 c;
	if (dispersion > 0.0) {
		vec2 r = p - n * (soften(e.x + offset * (1.0 - dispersion)) - e.x);
		vec2 b = p - n * (soften(e.x + offset * (1.0 + dispersion)) - e.x);
		c = vec3(
			desktop(toDesktop(r), sigma).r,
			desktop(toDesktop(g), sigma).g,
			desktop(toDesktop(b), sigma).b
		);
	} else {
		c = desktop(toDesktop(g), sigma);
	}
	// The rim's tint eases into the face's while the lens fades out, so the browser's face
	// (same blur, same tint) shows through and nothing doubles or steps. Over a window beneath,
	// the lens steps aside too and the real backdrop shows.
	bool night = distance(toDesktop(p), vec2(origin)) <= nightRadius;
	vec4 tint = mix(night ? tintNight : tintDay, night ? faceTintNight : faceTintDay, smoothstep(0.0, 1.0, x));
	float lens = clarity(x) * (1.0 - beneath(toDesktop(g), sigma)) * cut;
	vec4 rimColor = over(vec4(c, 1.0), tint.rgb, tint.a) * lens;
	for (int i = 3; i >= 0; i--) {
		float k = coverage(e.x, n, layerShapes[i]) * layerColors[i].a * cut;
		rimColor = over(rimColor, layerColors[i].rgb, k);
	}
	color = rimColor;
}`;
