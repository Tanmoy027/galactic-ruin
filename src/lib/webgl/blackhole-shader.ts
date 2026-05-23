export const blackHoleVertexShader = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const blackHoleFragmentShader = `
uniform float u_time;
varying vec2 vUv;

void main() {
    vec2 center = vec2(0.5, 0.5);
    vec2 uv = vUv;
    float dist = distance(uv, center);
    float angle = atan(uv.y - center.y, uv.x - center.x);

    float lens = smoothstep(0.75, 0.1, dist);
    float ringRadius = 0.28 + 0.01 * sin(u_time * 1.6 + angle * 2.0);
    float ringWidth = 0.055;
    float ring = smoothstep(ringRadius + ringWidth, ringRadius, dist) *
        smoothstep(ringRadius - ringWidth, ringRadius, dist);

    vec3 ringColor = mix(
        vec3(1.0, 0.45, 0.1),
        vec3(1.0, 0.85, 0.35),
        0.5 + 0.5 * sin(u_time + angle * 1.5)
    );

    float glow = smoothstep(0.65, 0.22, dist) * 0.4;
    float core = smoothstep(0.14, 0.06, dist);

    vec3 color = ring * ringColor + glow * vec3(0.65, 0.2, 0.05);
    color = mix(color, vec3(0.0), core);
    color += lens * vec3(0.12, 0.04, 0.02);

    float alpha = max(ring * 1.15, glow);
    alpha = max(alpha, core * 0.9);
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
}
`;
